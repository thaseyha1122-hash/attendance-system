<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class IssuedCertificate extends Model
{
    protected $fillable = [
        'certificate_code',
        'verification_token',
        'template_id',
        'employee_id',
        'status',
        'title',
        'award_period',
        'issue_date',
        'description',
        'achievement_details',
        'approved_by_name',
        'approved_by_position',
        'snapshot',
        'pdf_path',
        'requires_approval',
        'issued_by',
        'approved_by_user_id',
        'approved_at',
        'revoked_by',
        'revoked_at',
        'revoke_reason',
    ];

    protected $casts = [
        'snapshot' => 'array',
        'issue_date' => 'date',
        'requires_approval' => 'boolean',
        'approved_at' => 'datetime',
        'revoked_at' => 'datetime',
    ];

    public function template(): BelongsTo
    {
        return $this->belongsTo(CertificateTemplate::class, 'template_id');
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'employee_id');
    }

    public function issuer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'issued_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by_user_id');
    }

    public function revoker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'revoked_by');
    }

    public function approvals(): HasMany
    {
        return $this->hasMany(CertificateApproval::class, 'issued_certificate_id')->latest();
    }

    public function auditLogs(): HasMany
    {
        return $this->hasMany(CertificateAuditLog::class, 'issued_certificate_id')->latest();
    }
}
