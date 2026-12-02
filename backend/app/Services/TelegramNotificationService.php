<?php

namespace App\Services;

use App\Jobs\RetryTelegramNotification;
use App\Models\Employee;
use App\Models\SystemSetting;
use App\Models\TelegramDestination;
use App\Models\TelegramLog;
use App\Models\TelegramSetting;
use App\Models\User;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class TelegramNotificationService
{
    private function telegramHttp(int $timeout = 15): \Illuminate\Http\Client\PendingRequest
    {
        $options = ['proxy' => false];

        if (app()->isLocal() && filter_var(env('TELEGRAM_SSL_VERIFY', false), FILTER_VALIDATE_BOOLEAN) === false) {
            $options['verify'] = false;
        }

        return Http::withOptions($options)->timeout($timeout);
    }

    public static function decryptToken(?string $value): ?string
    {
        if (! $value || trim($value) === '') {
            return null;
        }

        try {
            return trim(Crypt::decryptString($value));
        } catch (DecryptException) {
            return trim($value);
        }
    }

    private function getToken(): ?string
    {
        $dbToken = TelegramSetting::query()->value('bot_token')
            ?: self::decryptToken(SystemSetting::where('key', 'telegram_bot_token')->value('value'));

        return ($dbToken && trim($dbToken) !== '') ? trim($dbToken) : config('services.telegram.bot_token');
    }

    public function alertEnabled(string $settingKey, bool $default = true): bool
    {
        $pref = SystemSetting::where('key', $settingKey)->value('value');

        if ($pref === null || $pref === '') {
            return $default;
        }

        return in_array($pref, ['1', 1, true], true);
    }

    public function send(string $message, string|array $eventKeys = 'daily_attendance'): void
    {
        $this->sendWithResults($message, $eventKeys);
    }

    public function sendWithResults(string $message, string|array $eventKeys = 'daily_attendance'): array
    {
        $token = $this->getToken();

        if (! $token || ! $this->alertEnabled('telegram_bot_enabled', true)) {
            return [];
        }

        $keys = is_array($eventKeys) ? $eventKeys : [$eventKeys];
        $destinations = collect();

        foreach (array_values(array_unique($keys)) as $eventKey) {
            $destinations = $destinations->merge($this->resolveDestinations($eventKey));
        }

        return $destinations
            ->unique(fn ($destination) => $destination->chat_id.'|'.($destination->message_thread_id ?? ''))
            ->map(function ($destination) use ($token, $message) {
                $result = $this->sendPayload($token, $destination->chat_id, $message, $destination->message_thread_id ?? null);

                return array_merge($result, [
                    'chat_id' => (string) $destination->chat_id,
                    'message_thread_id' => $destination->message_thread_id ?? null,
                ]);
            })
            ->values()
            ->all();
    }

    public function sendReply(string $chatId, string $message, ?int $threadId = null, ?int $replyToMessageId = null): array
    {
        $token = $this->getToken();

        if (! $token) {
            return ['ok' => false, 'description' => 'TELEGRAM_BOT_TOKEN is not set.'];
        }

        return $this->sendPayload($token, $chatId, $message, $threadId, true, null, $replyToMessageId);
    }

    private function resolveDestinations(string $eventKey)
    {
        $destinations = TelegramDestination::query()
            ->where('enabled', true)
            ->whereIn('event_key', [$eventKey, 'other'])
            ->get();

        if ($destinations->isNotEmpty()) {
            return $destinations;
        }

        if (in_array($eventKey, ['daily_attendance', 'login_security', 'system_alert'], true)) {
            $chatId = ($eventKey === 'login_security' ? config('services.telegram.security_chat_id') : null)
                ?: config('services.telegram.chat_id')
                ?: TelegramSetting::query()->value('chat_id')
                ?: SystemSetting::where('key', 'telegram_security_chat_id')->value('value')
                ?: SystemSetting::where('key', 'telegram_default_chat_id')->value('value');

            if ($chatId && trim((string) $chatId) !== '') {
                return collect([(object) [
                    'chat_id' => trim((string) $chatId),
                    'message_thread_id' => null,
                ]]);
            }
        }

        return collect();
    }

    /**
     * Send attendance notification as a text message with the selfie URL pinned as the
     * link preview. Telegram will render the photo as a large image above/below the text
     * if the URL is publicly accessible — no sendPhoto API call needed.
     */
    public function sendAttendancePhoto(?string $photoUrl, string $caption, string|array $eventKeys): void
    {
        $token = $this->getToken();

        if (! $token || ! $this->alertEnabled('telegram_bot_enabled', true)) {
            return;
        }

        $keys = is_array($eventKeys) ? $eventKeys : [$eventKeys];
        $destinations = collect();

        foreach (array_values(array_unique($keys)) as $eventKey) {
            $destinations = $destinations->merge($this->resolveDestinations($eventKey));
        }

        $destinations
            ->unique(fn ($d) => $d->chat_id.'|'.($d->message_thread_id ?? ''))
            ->each(function ($d) use ($token, $photoUrl, $caption) {
                $this->sendPayload($token, $d->chat_id, $caption, $d->message_thread_id ?? null, true, $photoUrl ?: null);
            });
    }

    /**
     * Reusable: send one sendPhoto message with caption. Falls back to text if photo fails.
     */
    public function sendAttendancePhotoTelegram(string $chatId, string $photoUrl, string $caption, ?int $threadId = null): array
    {
        $token = $this->getToken();

        if (! $token) {
            return ['ok' => false, 'description' => 'Bot token not configured.'];
        }

        try {
            $payload = [
                'chat_id'    => $chatId,
                'photo'      => $photoUrl,
                'caption'    => $caption,
                'parse_mode' => 'HTML',
            ];

            if ($threadId) {
                $payload['message_thread_id'] = $threadId;
            }

            $response = $this->telegramHttp(15)
                ->post("https://api.telegram.org/bot{$token}/sendPhoto", $payload);

            $body = $response->json();

            if (! ($body['ok'] ?? false)) {
                Log::warning('Telegram sendPhoto failed, falling back to text', [
                    'chat_id'     => $chatId,
                    'description' => $body['description'] ?? 'Unknown error',
                ]);

                // Fallback: text-only message
                return $this->sendPayload($token, $chatId, $caption, $threadId);
            }

            return ['ok' => true];
        } catch (\Throwable $e) {
            Log::warning('Telegram sendPhoto exception, falling back to text', ['message' => $e->getMessage()]);

            return $this->sendPayload($token, $chatId, $caption, $threadId);
        }
    }

    /**
     * Send to all enabled destinations for the event key.
     * Destinations with send_photo=true receive the photo; others receive text only.
     */
    public function sendWithPhoto(string $message, ?string $photoUrl, string|array $eventKeys, ?string $photoCaption = null): void
    {
        $token = $this->getToken();

        if (! $token || ! $this->alertEnabled('telegram_bot_enabled', true)) {
            return;
        }

        $keys = is_array($eventKeys) ? $eventKeys : [$eventKeys];
        $destinations = collect();

        foreach (array_values(array_unique($keys)) as $eventKey) {
            $destinations = $destinations->merge($this->resolveDestinationsWithMeta($eventKey));
        }

        $destinations
            ->unique(fn ($destination) => $destination->chat_id.'|'.($destination->message_thread_id ?? ''))
            ->each(function ($destination) use ($token, $message, $photoUrl, $photoCaption) {
                $threadId = $destination->message_thread_id ?? null;
                if ($photoUrl && ($destination->send_photo ?? false)) {
                    $this->sendAttendancePhotoTelegram($destination->chat_id, $photoUrl, $photoCaption ?? $message, $threadId);
                } else {
                    $this->sendPayload($token, $destination->chat_id, $message, $threadId);
                }
            });
    }

    private function sendPhotoOnly(string $chatId, string $photoUrl, ?int $threadId = null, ?string $caption = null): void
    {
        $token = $this->getToken();
        if (! $token) {
            return;
        }

        try {
            $payload = ['chat_id' => $chatId, 'photo' => $photoUrl];

            if ($caption) {
                $payload['caption']     = $caption;
                $payload['parse_mode'] = 'HTML';
            }

            if ($threadId) {
                $payload['message_thread_id'] = $threadId;
            }

            $response = $this->telegramHttp(15)->post("https://api.telegram.org/bot{$token}/sendPhoto", $payload);
            $body     = $response->json();

            if (! ($body['ok'] ?? false)) {
                Log::warning('Telegram sendPhotoOnly failed', ['chat_id' => $chatId, 'description' => $body['description'] ?? 'Unknown error']);
            }
        } catch (\Throwable $e) {
            Log::warning('Telegram sendPhotoOnly exception', ['message' => $e->getMessage()]);
        }
    }

    private function resolveDestinationsWithMeta(string $eventKey)
    {
        $destinations = TelegramDestination::query()
            ->where('enabled', true)
            ->whereIn('event_key', [$eventKey, 'other'])
            ->get();

        if ($destinations->isNotEmpty()) {
            return $destinations;
        }

        if ($eventKey !== 'daily_attendance') {
            return collect();
        }

        $chatId = TelegramSetting::query()->value('chat_id')
            ?: SystemSetting::where('key', 'telegram_default_chat_id')->value('value')
            ?: config('services.telegram.chat_id');

        if (! $chatId || trim($chatId) === '') {
            return collect();
        }

        return collect([(object) [
            'chat_id' => $chatId,
            'message_thread_id' => null,
            'send_photo' => false,
        ]]);
    }

    public function sendToDestination(TelegramDestination $destination, string $message): array
    {
        $token = $this->getToken();

        if (! $token) {
            return ['ok' => false, 'description' => 'TELEGRAM_BOT_TOKEN is not set in .env'];
        }

        return $this->sendPayload($token, $destination->chat_id, $message, $destination->message_thread_id);
    }

    /** Send a private DM to one employee (uses telegram_chat_id on their profile). */
    public function sendToEmployee(?Employee $employee, string $message, string $messageType = 'employee_private'): array
    {
        return $this->sendToEmployeeWithKeyboard($employee, $message, null, $messageType);
    }

    public function sendToEmployeeWithKeyboard(?Employee $employee, string $message, ?array $replyMarkup = null, string $messageType = 'employee_private'): array
    {
        if (! $employee) {
            return ['ok' => false, 'description' => 'No employee linked.'];
        }

        $chatId = trim((string) ($employee->telegram_chat_id ?? ''));

        if ($chatId === '') {
            return ['ok' => false, 'description' => 'Telegram Chat ID is not set on this employee profile.'];
        }

        $token = $this->getToken();

        if (! $token || ! $this->alertEnabled('telegram_bot_enabled', true)) {
            return ['ok' => false, 'description' => 'Telegram bot is not configured or disabled.'];
        }

        $result = $this->sendPayload($token, $chatId, $message, null, true, null, null, $replyMarkup);
        $sent = $result['ok'] ? now() : null;

        TelegramLog::create([
            'employee_id' => $employee->id,
            'message_type' => $messageType,
            'telegram_message' => $message,
            'status' => $result['ok'] ? 'sent' : 'failed',
            'sent_at' => $sent,
        ]);

        return $result;
    }

    public function answerCallbackQuery(string $callbackQueryId, string $text, bool $alert = false): array
    {
        $token = $this->getToken();

        if (! $token) {
            return ['ok' => false, 'description' => 'TELEGRAM_BOT_TOKEN is not set.'];
        }

        try {
            $response = $this->telegramHttp(10)->post("https://api.telegram.org/bot{$token}/answerCallbackQuery", [
                'callback_query_id' => $callbackQueryId,
                'text' => $text,
                'show_alert' => $alert,
            ]);

            return $response->json() ?: ['ok' => false, 'description' => 'Empty Telegram response'];
        } catch (\Throwable $e) {
            Log::warning('Telegram answerCallbackQuery exception', ['message' => $e->getMessage()]);
            return ['ok' => false, 'description' => 'Network error: '.$e->getMessage()];
        }
    }

    /**
     * Send selfie + store photo as a Telegram media album with caption on the first photo.
     * Falls back to single photo, then text-only on failure.
     */
    public function sendVisitAlbum(
        ?string $selfieUrl,
        ?string $storePhotoUrl,
        string  $caption,
        string|array $eventKeys,
    ): void {
        $token = $this->getToken();

        if (! $token || ! $this->alertEnabled('telegram_bot_enabled', true)) {
            return;
        }

        $keys         = is_array($eventKeys) ? $eventKeys : [$eventKeys];
        $destinations = collect();

        foreach (array_values(array_unique($keys)) as $eventKey) {
            $destinations = $destinations->merge($this->resolveDestinationsWithMeta($eventKey));
        }

        $destinations
            ->unique(fn ($d) => $d->chat_id.'|'.($d->message_thread_id ?? ''))
            ->each(function ($d) use ($selfieUrl, $storePhotoUrl, $caption) {
                $threadId = $d->message_thread_id ?? null;

                if (! ($d->send_photo ?? false)) {
                    $token = $this->getToken();
                    $this->sendPayload($token, $d->chat_id, $caption, $threadId);
                    return;
                }

                // Build media array — include both photos when available
                $media = [];

                if ($selfieUrl) {
                    $media[] = [
                        'type'       => 'photo',
                        'media'      => $selfieUrl,
                        'caption'    => $caption,
                        'parse_mode' => 'HTML',
                    ];
                }

                if ($storePhotoUrl) {
                    $media[] = ['type' => 'photo', 'media' => $storePhotoUrl];
                }

                if (count($media) >= 2) {
                    $result = $this->sendMediaGroupToChat($d->chat_id, $media, $threadId);
                    if ($result['ok'] ?? false) {
                        return;
                    }
                }

                // Fallback: single photo
                $photoUrl = $selfieUrl ?? $storePhotoUrl;
                if ($photoUrl) {
                    $this->sendAttendancePhotoTelegram($d->chat_id, $photoUrl, $caption, $threadId);
                } else {
                    $this->sendPayload($this->getToken(), $d->chat_id, $caption, $threadId);
                }
            });
    }

    private function sendMediaGroupToChat(string $chatId, array $media, ?int $threadId = null): array
    {
        $token = $this->getToken();

        if (! $token) {
            return ['ok' => false];
        }

        try {
            $payload = [
                'chat_id' => $chatId,
                'media'   => json_encode($media),
            ];

            if ($threadId) {
                $payload['message_thread_id'] = $threadId;
            }

            $response = $this->telegramHttp(20)
                ->post("https://api.telegram.org/bot{$token}/sendMediaGroup", $payload);

            $body = $response->json();

            if (! ($body['ok'] ?? false)) {
                Log::warning('Telegram sendMediaGroup failed', [
                    'chat_id'     => $chatId,
                    'description' => $body['description'] ?? 'Unknown error',
                ]);
            }

            return $body ?? ['ok' => false];
        } catch (\Throwable $e) {
            Log::warning('Telegram sendMediaGroup exception', ['message' => $e->getMessage()]);
            return ['ok' => false];
        }
    }

    // ── Customer Visit Text Notification ─────────────────────────────────────

    /**
     * Send a customer visit notification using sendMessage() only.
     * Image URLs are embedded as plain clickable links — no sendPhoto/sendMediaGroup.
     * Creates a TelegramLog entry and dispatches a retry job on failure.
     */
    public function sendVisitTextMessage(
        string      $message,
        ?string     $selfieUrl,
        ?string     $storePhotoUrl,
        int         $visitId,
        int         $employeeId,
        string|array $eventKeys = 'outdoor_visit',
    ): void {
        $token = $this->getToken();

        if (! $token || ! $this->alertEnabled('telegram_bot_enabled', true)) {
            return;
        }

        $keys         = is_array($eventKeys) ? $eventKeys : [$eventKeys];
        $destinations = collect();

        foreach (array_values(array_unique($keys)) as $key) {
            $destinations = $destinations->merge($this->resolveDestinations($key));
        }

        $destinations = $destinations
            ->unique(fn ($d) => $d->chat_id . '|' . ($d->message_thread_id ?? ''));

        // Log immediately so there is always an audit trail, even with no destinations.
        if ($destinations->isEmpty()) {
            TelegramLog::create([
                'employee_id'       => $employeeId,
                'customer_visit_id' => $visitId,
                'message_type'      => 'customer_visit',
                'event_key'         => implode(',', $keys),
                'telegram_message'  => $message,
                'selfie_url'        => $selfieUrl,
                'store_photo_url'   => $storePhotoUrl,
                'status'            => 'skipped',
                'attempts'          => 0,
                'error_message'     => 'No enabled destinations found for event key: ' . implode(',', $keys),
                'sent_at'           => null,
            ]);
            return;
        }

        $successCount = 0;
        $errors       = [];

        foreach ($destinations as $d) {
            $result = $this->sendPayload($token, $d->chat_id, $message, $d->message_thread_id ?? null);

            if ($result['ok']) {
                $successCount++;
            } else {
                $errors[] = "[{$d->chat_id}] " . ($result['description'] ?? 'Unknown error');
            }
        }

        $total  = $destinations->count();
        $status = match (true) {
            $successCount === $total             => 'sent',
            $successCount > 0 && $errors !== [] => 'partial',
            default                             => 'failed',
        };

        $log = TelegramLog::create([
            'employee_id'       => $employeeId,
            'customer_visit_id' => $visitId,
            'message_type'      => 'customer_visit',
            'event_key'         => implode(',', $keys),
            'telegram_message'  => $message,
            'selfie_url'        => $selfieUrl,
            'store_photo_url'   => $storePhotoUrl,
            'status'            => $status,
            'attempts'          => 1,
            'error_message'     => $errors ? implode('; ', $errors) : null,
            'sent_at'           => $successCount > 0 ? now() : null,
        ]);

        if ($status !== 'sent') {
            RetryTelegramNotification::dispatch($log->id)->delay(now()->addSeconds(60));
        }
    }

    /**
     * Send visit notification with the store photo as an actual Telegram image.
     * Caption contains all visit details + clickable selfie / map links.
     * Falls back to sendMessage if no photo URL or if sendPhoto fails.
     */
    public function sendVisitWithStorePhoto(
        string       $caption,
        ?string      $storePhotoUrl,
        ?string      $selfieUrl,
        int          $visitId,
        int          $employeeId,
        string|array $eventKeys = 'outdoor_visit',
    ): void {
        // visitId = 0 means a test call — skip DB log to avoid FK violation.
        $isTest = $visitId === 0;
        $token = $this->getToken();

        if (! $token || ! $this->alertEnabled('telegram_bot_enabled', true)) {
            return;
        }

        $keys         = is_array($eventKeys) ? $eventKeys : [$eventKeys];
        $destinations = collect();

        foreach (array_values(array_unique($keys)) as $key) {
            $destinations = $destinations->merge($this->resolveDestinations($key));
        }

        $destinations = $destinations
            ->unique(fn ($d) => $d->chat_id . '|' . ($d->message_thread_id ?? ''));

        if ($destinations->isEmpty()) {
            if (! $isTest) {
                TelegramLog::create([
                    'employee_id'       => $employeeId,
                    'customer_visit_id' => $visitId,
                    'message_type'      => 'customer_visit',
                    'event_key'         => implode(',', $keys),
                    'telegram_message'  => $caption,
                    'selfie_url'        => $selfieUrl,
                    'store_photo_url'   => $storePhotoUrl,
                    'status'            => 'skipped',
                    'attempts'          => 0,
                    'error_message'     => 'No enabled destinations for: ' . implode(',', $keys),
                    'sent_at'           => null,
                ]);
            }
            return;
        }

        $successCount = 0;
        $errors       = [];

        foreach ($destinations as $d) {
            $threadId = $d->message_thread_id ?? null;

            if ($storePhotoUrl) {
                $result = $this->sendPhotoPayload($token, $d->chat_id, $storePhotoUrl, $caption, $threadId);
            } else {
                $result = $this->sendPayload($token, $d->chat_id, $caption, $threadId);
            }

            if ($result['ok']) {
                $successCount++;
            } else {
                $errors[] = "[{$d->chat_id}] " . ($result['description'] ?? 'Unknown error');
            }
        }

        $total  = $destinations->count();
        $status = match (true) {
            $successCount === $total             => 'sent',
            $successCount > 0 && $errors !== [] => 'partial',
            default                             => 'failed',
        };

        if (! $isTest) {
            $log = TelegramLog::create([
                'employee_id'       => $employeeId,
                'customer_visit_id' => $visitId,
                'message_type'      => 'customer_visit',
                'event_key'         => implode(',', $keys),
                'telegram_message'  => $caption,
                'selfie_url'        => $selfieUrl,
                'store_photo_url'   => $storePhotoUrl,
                'status'            => $status,
                'attempts'          => 1,
                'error_message'     => $errors ? implode('; ', $errors) : null,
                'sent_at'           => $successCount > 0 ? now() : null,
            ]);

            if ($status !== 'sent') {
                RetryTelegramNotification::dispatch($log->id)->delay(now()->addSeconds(60));
            }
        }
    }

    /**
     * Re-send the message stored in a TelegramLog entry.
     * Called by RetryTelegramNotification job.
     */
    public function resendFromLog(TelegramLog $log): array
    {
        $token = $this->getToken();

        if (! $token) {
            return ['ok' => false, 'description' => 'Bot token not configured.'];
        }

        $keys         = array_filter(explode(',', $log->event_key ?? 'outdoor_visit'));
        $destinations = collect();

        foreach ($keys as $key) {
            $destinations = $destinations->merge($this->resolveDestinations(trim($key)));
        }

        $destinations = $destinations
            ->unique(fn ($d) => $d->chat_id . '|' . ($d->message_thread_id ?? ''));

        if ($destinations->isEmpty()) {
            return ['ok' => false, 'description' => 'No enabled destinations found.'];
        }

        $errors = [];

        foreach ($destinations as $d) {
            $result = $this->sendPayload($token, $d->chat_id, $log->telegram_message, $d->message_thread_id ?? null);

            if (! $result['ok']) {
                $errors[] = "[{$d->chat_id}] " . ($result['description'] ?? 'Unknown error');
            }
        }

        if ($errors) {
            return ['ok' => false, 'description' => implode('; ', $errors)];
        }

        return ['ok' => true];
    }

    public function sendRaw(string $chatId, string $message, ?int $threadId = null): array
    {
        $token = $this->getToken();

        if (! $token) {
            return ['ok' => false, 'description' => 'TELEGRAM_BOT_TOKEN is not set.'];
        }

        return $this->sendPayload($token, $chatId, $message, $threadId);
    }

    public function sendPhotoRaw(string $chatId, string $photoUrl, string $caption, ?int $threadId = null): array
    {
        $token = $this->getToken();

        if (! $token) {
            return ['ok' => false, 'description' => 'TELEGRAM_BOT_TOKEN is not set.'];
        }

        try {
            $payload = [
                'chat_id'    => $chatId,
                'photo'      => $photoUrl,
                'caption'    => $caption,
                'parse_mode' => 'HTML',
            ];

            if ($threadId) {
                $payload['message_thread_id'] = $threadId;
            }

            $response = $this->telegramHttp(15)->post("https://api.telegram.org/bot{$token}/sendPhoto", $payload);
            $body     = $response->json();

            if (! ($body['ok'] ?? false)) {
                $desc = $body['description'] ?? 'Unknown Telegram error';
                Log::warning('Telegram sendPhoto failed', ['chat_id' => $chatId, 'description' => $desc]);
                // Fall back to text-only message
                return $this->sendPayload($token, $chatId, $caption, $threadId);
            }

            return ['ok' => true];
        } catch (\Throwable $e) {
            Log::warning('Telegram sendPhoto exception', ['message' => $e->getMessage()]);
            return $this->sendPayload($token, $chatId, $caption, $threadId);
        }
    }

    public function sendTestMessage(string $message, string $messageType = 'test'): array
    {
        $token = $this->getToken();

        if (! $token) {
            return ['ok' => false, 'description' => 'TELEGRAM_BOT_TOKEN is not set in .env or Telegram settings'];
        }

        $setting = TelegramSetting::query()->firstOrCreate([]);
        $chatId = $setting->chat_id
            ?: SystemSetting::where('key', 'telegram_default_chat_id')->value('value')
            ?: config('services.telegram.chat_id');

        if (! $chatId || trim($chatId) === '') {
            return ['ok' => false, 'description' => 'Telegram Chat ID is not configured.'];
        }

        $result = $this->sendPayload($token, $chatId, $message);
        $sent = $result['ok'] ? now() : null;

        TelegramLog::create([
            'employee_id' => null,
            'message_type' => $messageType,
            'telegram_message' => $message,
            'status' => $result['ok'] ? 'sent' : 'failed',
            'sent_at' => $sent,
        ]);

        if ($result['ok']) {
            $setting->update([
                'status' => 'connected',
                'last_notification_sent_at' => $sent,
            ]);
        }

        return $result;
    }

    public function verifyBot(): array
    {
        $token = $this->getToken();

        if (! $token) {
            return ['ok' => false, 'description' => 'TELEGRAM_BOT_TOKEN is not set in .env'];
        }

        try {
            $response = $this->telegramHttp(10)->get("https://api.telegram.org/bot{$token}/getMe");
            $body     = $response->json();

            if (! ($body['ok'] ?? false)) {
                return ['ok' => false, 'description' => $body['description'] ?? 'Invalid bot token'];
            }

            return ['ok' => true, 'bot' => $body['result']];
        } catch (\Throwable $e) {
            return ['ok' => false, 'description' => 'Network error: '.$e->getMessage()];
        }
    }

    public function getBotUsername(): ?string
    {
        return Cache::remember('telegram.bot_username', now()->addHour(), function () {
            $res = $this->verifyBot();
            return $res['ok'] ? ($res['bot']['username'] ?? null) : null;
        });
    }

    public function pollConnectUpdate(string $connectToken): ?string
    {
        $token = $this->getToken();
        if (! $token) {
            return null;
        }

        try {
            $response = $this->telegramHttp(8)
                ->get("https://api.telegram.org/bot{$token}/getUpdates", ['limit' => 50]);

            $body = $response->json();
            if (! ($body['ok'] ?? false) || ! is_array($body['result'] ?? null)) {
                return null;
            }

            $needle = "/start connect_{$connectToken}";
            foreach (array_reverse($body['result']) as $update) {
                $text = trim((string) data_get($update, 'message.text', ''));
                if ($text === $needle) {
                    $chatId = (string) data_get($update, 'message.chat.id', '');
                    if ($chatId !== '') {
                        return $chatId;
                    }
                }
            }
        } catch (\Throwable) {
            // Webhook may be active or network unavailable; ignore silently.
        }

        return null;
    }

    /**
     * Send a photo with caption via sendPhoto. Falls back to sendMessage on failure.
     */
    private function sendPhotoPayload(string $token, string $chatId, string $photoUrl, string $caption, ?int $threadId = null): array
    {
        try {
            $payload = [
                'chat_id'    => $chatId,
                'photo'      => $photoUrl,
                'caption'    => $caption,
                'parse_mode' => 'HTML',
            ];

            if ($threadId) {
                $payload['message_thread_id'] = $threadId;
            }

            $response = $this->telegramHttp(20)
                ->post("https://api.telegram.org/bot{$token}/sendPhoto", $payload);

            $body = $response->json();

            if ($body['ok'] ?? false) {
                return ['ok' => true];
            }

            Log::warning('Telegram sendPhoto failed, falling back to text', [
                'chat_id'     => $chatId,
                'description' => $body['description'] ?? 'Unknown error',
            ]);

            return $this->sendPayload($token, $chatId, $caption, $threadId, false);
        } catch (\Throwable $e) {
            Log::warning('Telegram sendPhoto exception, falling back to text', ['message' => $e->getMessage()]);

            return $this->sendPayload($token, $chatId, $caption, $threadId, false);
        }
    }

    private function sendPayload(string $token, string $chatId, string $message, ?int $threadId = null, bool $preview = true, ?string $previewUrl = null, ?int $replyToMessageId = null, ?array $replyMarkup = null): array
    {
        try {
            $linkPreviewOptions = ['is_disabled' => ! $preview];
            if ($preview && $previewUrl) {
                $linkPreviewOptions['url']               = $previewUrl;
                $linkPreviewOptions['prefer_large_media'] = true;
            }

            $payload = [
                'chat_id'              => $chatId,
                'text'                 => $message,
                'parse_mode'           => 'HTML',
                'link_preview_options' => $linkPreviewOptions,
            ];

            if ($threadId) {
                $payload['message_thread_id'] = $threadId;
            }

            if ($replyToMessageId) {
                $payload['reply_parameters'] = [
                    'message_id' => $replyToMessageId,
                    'allow_sending_without_reply' => true,
                ];
            }

            if ($replyMarkup) {
                $payload['reply_markup'] = $replyMarkup;
            }

            $response = $this->telegramHttp(10)->post("https://api.telegram.org/bot{$token}/sendMessage", $payload);
            $body     = $response->json();

            if (! ($body['ok'] ?? false)) {
                $desc = $body['description'] ?? 'Unknown Telegram error';
                Log::warning('Telegram send failed', ['chat_id' => $chatId, 'description' => $desc]);
                return ['ok' => false, 'description' => $desc];
            }

            return [
                'ok' => true,
                'message_id' => $body['result']['message_id'] ?? null,
            ];
        } catch (\Throwable $e) {
            Log::warning('Telegram notification exception', ['message' => $e->getMessage()]);
            return ['ok' => false, 'description' => 'Network error: '.$e->getMessage()];
        }
    }

    /**
     * Send notification for a successful user login.
     */
    public function notifyLoginSuccess(User $user, Request $request): void
    {
        try {
            if (! $this->alertEnabled('telegram_alert_login_success', true)) {
                return;
            }

            // Throttle: Max 1 notification per user every 15 seconds to prevent multi-tab spam
            $throttleKey = 'telegram_login_success_' . $user->id;
            if (Cache::has($throttleKey)) {
                return;
            }
            Cache::put($throttleKey, true, now()->addSeconds(15));

            $ip = $request->ip() ?: 'Unknown IP';
            $detected = DeviceDetectorService::detect($request);
            $tz = config('app.timezone', 'Asia/Phnom_Penh');
            $time = now()->setTimezone($tz)->format('d M Y, h:i:s A') . " ({$tz})";
            $role = $user->role?->name ?? 'Standard User';
            $employee = $user->relationLoaded('employee') ? $user->employee : $user->employee()->first();
            $displayName = $employee ? trim("{$employee->first_name} {$employee->last_name}") : $user->name;

            $escapedName = htmlspecialchars($displayName ?: 'User', ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedUsername = htmlspecialchars($user->name ?: ($user->email ?? 'N/A'), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedRole = htmlspecialchars($role, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedIp = htmlspecialchars($ip, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedDevice = htmlspecialchars($detected['device'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedOs = htmlspecialchars($detected['os'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedBrowser = htmlspecialchars($detected['browser'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

            $message = "🔐 <b>Login Alert: Successful Sign-In</b>\n\n"
                . "👤 <b>Employee:</b> {$escapedName}\n"
                . "🏷 <b>Username:</b> {$escapedUsername}\n"
                . "🛡 <b>Role:</b> {$escapedRole}\n"
                . "🌐 <b>IP Address:</b> <code>{$escapedIp}</code>\n"
                . "📱 <b>Device:</b> {$escapedDevice}\n"
                . "💻 <b>OS:</b> {$escapedOs}\n"
                . "🌐 <b>Browser:</b> {$escapedBrowser}\n"
                . "⏰ <b>Time:</b> {$time}\n"
                . "✅ <b>Status:</b> Success";

            $this->send($message, 'login_security');
        } catch (\Throwable $e) {
            Log::warning('Telegram notifyLoginSuccess failed', ['error' => $e->getMessage()]);
        }
    }

    /**
     * Send notification for a failed login attempt with anti-bruteforce throttling.
     */
    public function notifyLoginFailed(string $username, string $reason, Request $request, ?User $user = null): void
    {
        try {
            if (! $this->alertEnabled('telegram_alert_login_failed', true)) {
                return;
            }

            $ip = $request->ip() ?: 'Unknown IP';
            $detected = DeviceDetectorService::detect($request);
            $tz = config('app.timezone', 'Asia/Phnom_Penh');
            $time = now()->setTimezone($tz)->format('d M Y, h:i:s A') . " ({$tz})";

            // Throttle protection: Max 5 failed login alerts per IP/username per 5 minutes
            $cacheKey = 'telegram_fail_throttle_' . md5($ip . '_' . strtolower($username));
            $attempts = (int) Cache::get($cacheKey, 0);

            if ($attempts >= 5) {
                if ($attempts === 5) {
                    Cache::put($cacheKey, 6, now()->addMinutes(5));
                    $throttleWarning = "🚨 <b>Security Warning: Multiple Failed Logins</b>\n\n"
                        . "⚠️ <b>Exceeded 5 failed login attempts</b> from IP <code>{$ip}</code> for identifier <code>" . htmlspecialchars($username, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</code>.\n"
                        . "Further Telegram alerts for this identifier are throttled for 5 minutes.";
                    $this->send($throttleWarning, 'login_security');
                }
                return;
            }

            Cache::put($cacheKey, $attempts + 1, now()->addMinutes(5));

            $employee = $user?->relationLoaded('employee') ? $user->employee : $user?->employee()->first();
            $displayName = $employee ? trim("{$employee->first_name} {$employee->last_name}") : ($user ? $user->name : 'N/A');

            $escapedName = htmlspecialchars($displayName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedUsername = htmlspecialchars($username, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedReason = htmlspecialchars($reason, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedIp = htmlspecialchars($ip, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedDevice = htmlspecialchars($detected['device'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedOs = htmlspecialchars($detected['os'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedBrowser = htmlspecialchars($detected['browser'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

            $message = "🚨 <b>Security Alert: Failed Login Attempt</b>\n\n"
                . "👤 <b>Employee:</b> {$escapedName}\n"
                . "🏷 <b>Username:</b> <code>{$escapedUsername}</code>\n"
                . "⚠️ <b>Failure Reason:</b> {$escapedReason}\n"
                . "🌐 <b>IP Address:</b> <code>{$escapedIp}</code>\n"
                . "📱 <b>Device:</b> {$escapedDevice}\n"
                . "💻 <b>OS:</b> {$escapedOs}\n"
                . "🌐 <b>Browser:</b> {$escapedBrowser}\n"
                . "⏰ <b>Time:</b> {$time}\n"
                . "❌ <b>Status:</b> Failed";

            $this->send($message, 'login_security');
        } catch (\Throwable $e) {
            Log::warning('Telegram notifyLoginFailed failed', ['error' => $e->getMessage()]);
        }
    }

    /**
     * Send notification when a user attempts to unlock Payroll History.
     */
    public function notifyPayrollUnlockAttempt(User $user, Request $request, bool $success): void
    {
        try {
            $ip = $request->ip() ?: 'Unknown IP';
            $detected = DeviceDetectorService::detect($request);
            $tz = config('app.timezone', 'Asia/Phnom_Penh');
            $time = now()->setTimezone($tz)->format('d M Y, h:i:s A') . " ({$tz})";
            $role = $user->role?->name ?? 'Standard User';
            $employee = $user->relationLoaded('employee') ? $user->employee : $user->employee()->first();
            $displayName = $employee ? trim("{$employee->first_name} {$employee->last_name}") : $user->name;

            $escapedName = htmlspecialchars($displayName ?: 'User', ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedUsername = htmlspecialchars($user->name ?: ($user->email ?? 'N/A'), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedRole = htmlspecialchars($role, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedIp = htmlspecialchars($ip, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedDevice = htmlspecialchars($detected['device'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedOs = htmlspecialchars($detected['os'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $escapedBrowser = htmlspecialchars($detected['browser'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

            $header = $success
                ? "🔓 <b>Payroll History Unlocked</b>"
                : "🚨 <b>Security Alert: Failed Payroll PIN Attempt</b>";
            $statusLine = $success
                ? "✅ <b>Status:</b> Unlocked"
                : "❌ <b>Status:</b> Incorrect PIN";

            $message = "{$header}\n\n"
                . "👤 <b>Employee:</b> {$escapedName}\n"
                . "🏷 <b>Username:</b> {$escapedUsername}\n"
                . "🛡 <b>Role:</b> {$escapedRole}\n"
                . "🌐 <b>IP Address:</b> <code>{$escapedIp}</code>\n"
                . "📱 <b>Device:</b> {$escapedDevice}\n"
                . "💻 <b>OS:</b> {$escapedOs}\n"
                . "🌐 <b>Browser:</b> {$escapedBrowser}\n"
                . "⏰ <b>Time:</b> {$time}\n"
                . $statusLine;

            $this->send($message, ['payroll_security', 'login_security']);
        } catch (\Throwable $e) {
            Log::warning('Telegram notifyPayrollUnlockAttempt failed', ['error' => $e->getMessage()]);
        }
    }

    /**
     * Send test payroll security alert for Super Admin verification.
     */
    public function sendPayrollAlertTest(): array
    {
        $token = $this->getToken();
        if (! $token) {
            return ['ok' => false, 'description' => 'TELEGRAM_BOT_TOKEN is not configured.'];
        }

        $tz = config('app.timezone', 'Asia/Phnom_Penh');
        $time = now()->setTimezone($tz)->format('d M Y, h:i:s A') . " ({$tz})";
        $message = "🧪 <b>Test: Payroll Security Alert</b>\n\n"
            . "👤 <b>Employee:</b> Test User\n"
            . "🌐 <b>IP Address:</b> <code>127.0.0.1</code>\n"
            . "⏰ <b>Time:</b> {$time}\n"
            . "✅ <b>Status:</b> Payroll Telegram alerts are configured.";

        $results = $this->sendWithResults($message, ['payroll_security', 'login_security']);
        if (empty($results)) {
            return ['ok' => false, 'description' => 'No active Telegram destination for Payroll Security or Login & Security Alerts.'];
        }

        $firstSuccess = collect($results)->firstWhere('ok', true);
        if ($firstSuccess) {
            return ['ok' => true, 'sent' => count(array_filter($results, fn ($r) => $r['ok']))];
        }

        return ['ok' => false, 'description' => $results[0]['description'] ?? 'Failed to send test message.'];
    }

    /**
     * Send test login alert for Super Admin verification.
     */
    public function sendLoginAlertTest(string $status = 'success'): array
    {
        $token = $this->getToken();
        if (! $token) {
            return ['ok' => false, 'description' => 'TELEGRAM_BOT_TOKEN is not configured.'];
        }

        $tz = config('app.timezone', 'Asia/Phnom_Penh');
        $time = now()->setTimezone($tz)->format('d M Y, h:i:s A') . " ({$tz})";
        if ($status === 'success') {
            $message = "🔐 <b>Login Alert: Successful Sign-In (Test)</b>\n\n"
                . "👤 <b>Employee:</b> Super Admin (Test)\n"
                . "🏷 <b>Username:</b> superadmin@shadow.com\n"
                . "🛡 <b>Role:</b> Super Admin\n"
                . "🌐 <b>IP Address:</b> <code>127.0.0.1</code>\n"
                . "📱 <b>Device:</b> iPhone (model unavailable)\n"
                . "💻 <b>OS:</b> iOS 17.5\n"
                . "🌐 <b>Browser:</b> Safari 17.5\n"
                . "⏰ <b>Time:</b> {$time}\n"
                . "✅ <b>Status:</b> Success (Test)";
        } else {
            $message = "🚨 <b>Security Alert: Failed Login Attempt (Test)</b>\n\n"
                . "👤 <b>Employee:</b> Unknown / Not Found\n"
                . "🏷 <b>Username:</b> <code>test_user</code>\n"
                . "⚠️ <b>Failure Reason:</b> Invalid username or password\n"
                . "🌐 <b>IP Address:</b> <code>127.0.0.1</code>\n"
                . "📱 <b>Device:</b> Windows PC\n"
                . "💻 <b>OS:</b> Windows 11\n"
                . "🌐 <b>Browser:</b> Chrome 125.0\n"
                . "⏰ <b>Time:</b> {$time}\n"
                . "❌ <b>Status:</b> Failed (Test)";
        }

        $results = $this->sendWithResults($message, 'login_security');
        $successful = collect($results)->filter(fn ($r) => ($r['ok'] ?? false))->isNotEmpty();

        if ($successful) {
            return ['ok' => true, 'description' => 'Test alert sent successfully.', 'results' => $results];
        }

        if (empty($results)) {
            return [
                'ok' => false,
                'description' => 'No active Telegram destination found for login_security. Please configure a destination or set TELEGRAM_SECURITY_CHAT_ID / TELEGRAM_CHAT_ID in .env.',
            ];
        }

        return ['ok' => false, 'description' => $results[0]['description'] ?? 'Telegram API call failed.', 'results' => $results];
    }

    /**
     * Parse User-Agent string to human-readable device and browser.
     */
    public static function parseUserAgent(?string $ua): string
    {
        $detected = DeviceDetectorService::detectFromUserAgent($ua);
        return $detected['summary'];
    }
}
