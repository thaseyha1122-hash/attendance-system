<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PayrollSecurityService;
use App\Services\TelegramNotificationService;
use Illuminate\Http\Request;

class PayrollSecurityController extends Controller
{
    public function status(Request $request, PayrollSecurityService $security)
    {
        return response()->json($security->status($request));
    }

    public function unlock(Request $request, PayrollSecurityService $security)
    {
        $data = $request->validate([
            'pin' => ['required', 'string', 'max:100'],
        ]);

        return response()->json($security->unlock($request, $data['pin']));
    }

    public function update(Request $request, PayrollSecurityService $security)
    {
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'unlock_minutes' => ['required', 'integer', 'min:1', 'max:480'],
            'pin' => ['nullable', 'string', 'min:4', 'max:100'],
            'telegram_notify' => ['nullable', 'boolean'],
        ]);

        return response()->json($security->updateSettings(
            $request,
            (bool) $data['enabled'],
            (int) $data['unlock_minutes'],
            $data['pin'] ?? null,
            array_key_exists('telegram_notify', $data) ? (bool) $data['telegram_notify'] : null,
        ));
    }

    public function testTelegram(Request $request, TelegramNotificationService $telegram)
    {
        abort_unless($request->user()?->hasRole('super_admin'), 403, 'Only Super Admin can test payroll Telegram alerts.');

        $result = $telegram->sendPayrollAlertTest();
        if (! ($result['ok'] ?? false)) {
            return response()->json(['message' => $result['description'] ?? 'Failed to send test alert.'], 422);
        }

        return response()->json(['message' => 'Test payroll alert sent to Telegram.', 'sent' => $result['sent'] ?? 1]);
    }
}
