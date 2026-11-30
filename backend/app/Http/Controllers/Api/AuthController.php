<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\TelegramNotificationService;
use App\Services\UserActivityService;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function login(Request $request, TelegramNotificationService $telegram)
    {
        // Support 'username' (primary frontend payload), 'login', or 'email'
        if (! $request->has('username')) {
            $identifier = $request->input('login') ?? $request->input('email');
            if ($identifier !== null) {
                $request->merge(['username' => $identifier]);
            }
        }

        $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ], [
            'username.required' => 'The username or email field is required.',
            'password.required' => 'The password field is required.',
        ]);

        $username = trim((string) $request->input('username'));

        $user = User::with([
                'role.permissions',
                'employee.department',
                'employee.position',
                'employee.branch',
            ])
            ->where('name', $username)
            ->orWhere('email', $username)
            ->first();

        if (! $user || ! Hash::check($request->input('password'), $user->password)) {
            UserActivityService::log(
                action: 'failed_login',
                module: 'auth',
                description: "Failed login attempt for username: {$username}",
                userId: $user?->id,
                recordType: 'users',
                recordId: $user?->id,
                newValues: ['username' => $username, 'reason' => 'invalid_credentials'],
                status: 'failed',
                request: $request
            );

            $telegram->notifyLoginFailed($username, 'Invalid username or password', $request, $user);

            throw ValidationException::withMessages([
                'username' => 'Invalid username or password.',
            ]);
        }

        if ($user->status !== 'active') {
            UserActivityService::log(
                action: 'failed_login',
                module: 'auth',
                description: "Login blocked for inactive account: {$username}",
                userId: $user->id,
                recordType: 'users',
                recordId: $user->id,
                newValues: ['username' => $username, 'reason' => 'account_inactive'],
                status: 'warning',
                request: $request
            );

            $telegram->notifyLoginFailed($username, 'Account is inactive', $request, $user);

            throw ValidationException::withMessages([
                'username' => 'Your account is inactive. Please contact your administrator.',
            ]);
        }

        $user->forceFill(['last_login_at' => now()])->save();

        UserActivityService::log(
            action: 'login',
            module: 'auth',
            description: "User {$user->name} logged in successfully",
            userId: $user->id,
            recordType: 'users',
            recordId: $user->id,
            status: 'success',
            request: $request
        );

        $telegram->notifyLoginSuccess($user, $request);

        return response()->json([
            'token' => $user->createToken('attendance-api')->plainTextToken,
            'user'  => $user,
        ]);
    }

    public function me(Request $request)
    {
        return $request->user()->load(['role.permissions', 'employee.department', 'employee.position', 'employee.branch']);
    }

    public function logout(Request $request)
    {
        $user = $request->user();
        if ($user) {
            UserActivityService::log(
                action: 'logout',
                module: 'auth',
                description: "User {$user->name} logged out",
                userId: $user->id,
                recordType: 'users',
                recordId: $user->id,
                status: 'success',
                request: $request
            );
        }

        $user?->currentAccessToken()?->delete();

        return response()->json(['message' => 'Logged out.']);
    }

    public function forgotPassword(Request $request)
    {
        $request->validate(['email' => ['required', 'email']]);

        $status = Password::sendResetLink($request->only('email'));

        return response()->json(['status' => __($status)]);
    }

    public function resetPassword(Request $request)
    {
        $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $status = Password::reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function (User $user, string $password) {
                $user->forceFill([
                    'password' => Hash::make($password),
                    'remember_token' => Str::random(60),
                ])->save();

                event(new PasswordReset($user));
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'email' => [__($status)],
            ]);
        }

        return response()->json(['message' => __($status)]);
    }
}
