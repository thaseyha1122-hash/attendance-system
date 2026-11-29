<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TelegramSetting extends Model
{
    protected $fillable = [
        'bot_token',
        'chat_id',
        'webhook_url',
        'status',
        'last_notification_sent_at',
    ];

    protected $hidden = [
        'bot_token',
    ];

    protected $casts = [
        'bot_token' => 'encrypted',
        'last_notification_sent_at' => 'datetime',
    ];
}
