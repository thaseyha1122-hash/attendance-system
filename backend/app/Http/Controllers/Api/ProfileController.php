<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ImageUploadService;
use App\Services\TelegramNotificationService;
use App\Services\UserActivityService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class ProfileController extends Controller
{
    public function __construct(private ImageUploadService $images) {}

    public function update(Request $request)
    {
        if (! $request->user()->hasAnyPermission('profile.update_own', 'profile.update_all')) {
            abort(403, 'You do not have permission to update your profile.');
        }

        $user     = $request->user();
        $employee = $user->employee;

        if (! $employee) {
            abort(422, 'No employee profile is linked to this account.');
        }

        $data = $request->validate([
            'full_name'                 => ['nullable', 'string', 'max:200'],
            'first_name'                => ['nullable', 'string', 'max:100'],
            'last_name'                 => ['nullable', 'string', 'max:100'],
            'phone'                     => ['nullable', 'string', 'max:40'],
            'telegram_chat_id'          => ['nullable', 'string', 'max:32', 'regex:/^-?\d+$/'],
            'address'                   => ['nullable', 'string', 'max:1000'],
            'photo'                     => ['nullable', 'image', 'max:4096'],
            'new_password'              => ['nullable', 'string', 'min:8', 'max:255', 'confirmed'],
            'new_password_confirmation' => ['nullable', 'string'],
        ]);

        if (! empty($data['full_name'])) {
            $parts = preg_split('/\s+/', trim($data['full_name']), 2) ?: [];
            $data['first_name'] = $parts[0] ?? '';
            $data['last_name']  = $parts[1] ?? null;
        }

        $profileFields = ['first_name', 'last_name', 'phone', 'address'];
        if (Schema::hasColumn('employees', 'telegram_chat_id')) {
            $profileFields[] = 'telegram_chat_id';
        }

        $emp = [];
        foreach ($profileFields as $field) {
            if (array_key_exists($field, $data)) {
                $emp[$field] = $data[$field];
            }
        }

        if ($request->hasFile('photo')) {
            try {
                $emp['photo_path'] = $this->images->store($request->file('photo'), 'employees/photos');
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('Profile photo upload failed', ['error' => $e->getMessage()]);
            }
        }

        if ($emp !== []) {
            $employee->update($emp);
        }

        if (! empty($data['new_password'])) {
            $user->update(['password' => Hash::make($data['new_password'])]);

            UserActivityService::log(
                action: 'password_changed',
                module: 'auth',
                description: "User {$user->name} changed their password",
                userId: $user->id,
                recordType: 'users',
                recordId: $user->id,
                status: 'success'
            );
        }

        return $user->fresh(['employee.department', 'employee.position', 'employee.branch', 'role.permissions']);
    }

    public function telegramConnect(Request $request, TelegramNotificationService $telegram)
    {
        $employee = $request->user()->employee;
        if (! $employee) {
            abort(422, 'No employee profile is linked to this account.');
        }

        $username = $telegram->getBotUsername();
        if (! $username) {
            return response()->json([
                'message' => 'Telegram bot is not configured. Ask your administrator to set the bot token.',
            ], 422);
        }

        $token = Str::random(24);
        Cache::put("telegram_connect:{$token}", $employee->id, now()->addMinutes(15));

        return response()->json([
            'url' => "https://t.me/{$username}?start=connect_{$token}",
            'bot_username' => $username,
            'token' => $token,
        ]);
    }

    public function telegramConnectStatus(Request $request, TelegramNotificationService $telegram)
    {
        $employee = $request->user()->fresh('employee')?->employee;
        if (! $employee) {
            abort(422, 'No employee profile is linked to this account.');
        }

        $connectToken = (string) $request->query('token', '');
        if (! $employee->telegram_chat_id && $connectToken !== '' && (int) Cache::get("telegram_connect:{$connectToken}") === (int) $employee->id) {
            $chatId = $telegram->pollConnectUpdate($connectToken);
            if ($chatId) {
                $employee->update(['telegram_chat_id' => $chatId]);
                Cache::forget("telegram_connect:{$connectToken}");
                $telegram->sendReply($chatId, '✅ Telegram connected to your Attendance account! You will now receive personal alerts here.');
                $employee->refresh();
            }
        }

        return response()->json([
            'connected' => filled($employee->telegram_chat_id),
            'telegram_chat_id' => $employee->telegram_chat_id,
        ]);
    }
}
