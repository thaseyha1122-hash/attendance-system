<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class FaceVerificationLog extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'employee_id',
        'verification_type',
        'liveness_status',
        'face_match_status',
        'similarity_score',
        'verification_status',
        'failure_reason',
        'verified_at',
        'created_at',
    ];

    protected $casts = [
        'similarity_score' => 'float',
        'verified_at' => 'datetime',
        'created_at' => 'datetime',
    ];

    public function employee()
    {
        return $this->belongsTo(Employee::class);
    }
}
