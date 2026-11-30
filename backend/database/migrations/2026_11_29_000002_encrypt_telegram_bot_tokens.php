<?php

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('telegram_settings')
            ->whereNotNull('bot_token')
            ->where('bot_token', '!=', '')
            ->get(['id', 'bot_token'])
            ->each(function ($row) {
                try {
                    Crypt::decryptString($row->bot_token);
                } catch (DecryptException) {
                    DB::table('telegram_settings')
                        ->where('id', $row->id)
                        ->update(['bot_token' => Crypt::encryptString($row->bot_token)]);
                }
            });

        DB::table('system_settings')
            ->where('key', 'telegram_bot_token')
            ->whereNotNull('value')
            ->where('value', '!=', '')
            ->get(['id', 'value'])
            ->each(function ($row) {
                try {
                    Crypt::decryptString($row->value);
                } catch (DecryptException) {
                    DB::table('system_settings')
                        ->where('id', $row->id)
                        ->update(['value' => Crypt::encryptString($row->value)]);
                }
            });
    }

    public function down(): void
    {
        // Keep encrypted tokens intact on rollback.
    }
};
