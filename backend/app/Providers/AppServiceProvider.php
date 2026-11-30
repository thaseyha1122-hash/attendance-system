<?php

namespace App\Providers;

use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        ResetPassword::createUrlUsing(function (object $notifiable, string $token) {
            $baseUrl = rtrim((string) (env('FRONTEND_URL') ?: config('app.url')), '/');

            return $baseUrl.'/?reset_token='.urlencode($token).'&email='.urlencode($notifiable->getEmailForPasswordReset());
        });
    }
}
