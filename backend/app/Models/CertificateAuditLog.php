<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CertificateAuditLog extends Model
{
    protected $fillable = [
        'issued_certificate_id',
        'template_id',
        'actor_id',
        'action',
        'details',
    ];

    protected $casts = [
        'details' => 'array',
    ];

    public function certificate(): BelongsTo
    {
        return $this->belongsTo(IssuedCertificate::class, 'issued_certificate_id');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}
