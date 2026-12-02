<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class FaceVerificationToken extends Model
{
    protected $fillable = [
        'employee_id',
        'action',
        'token_hash',
        'similarity_score',
        'liveness_score',
        'expires_at',
        'used_at',
    ];

    protected $casts = [
        'similarity_score' => 'float',
        'liveness_score' => 'float',
        'expires_at' => 'datetime',
        'used_at' => 'datetime',
    ];

    public function employee()
    {
        return $this->belongsTo(Employee::class);
    }
}
