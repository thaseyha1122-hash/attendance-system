<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CertificateTemplate extends Model
{
    protected $fillable = [
        'name',
        'slug',
        'category',
        'description',
        'orientation',
        'paper_size',
        'config',
        'is_system',
        'is_active',
        'created_by',
    ];

    protected $casts = [
        'config' => 'array',
        'is_system' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function issuedCertificates(): HasMany
    {
        return $this->hasMany(IssuedCertificate::class, 'template_id');
    }
}
