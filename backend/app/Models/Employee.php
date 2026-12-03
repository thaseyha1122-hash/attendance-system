<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Services\ImageUploadService;

class Employee extends Model
{
    protected $appends = ['photo_url', 'full_name'];

    protected $fillable = [
        'department_id', 'position_id', 'branch_id', 'manager_id', 'employee_code', 'first_name', 'last_name',
        'phone', 'telegram_chat_id', 'address', 'photo_path', 'hire_date', 'employment_type', 'status', 'face_template_status',
        'require_face_verification', 'require_selfie', 'require_gps', 'require_ip_restriction',
    ];

    protected $casts = [
        'require_face_verification' => 'boolean',
        'require_selfie' => 'boolean',
        'require_gps' => 'boolean',
        'require_ip_restriction' => 'boolean',
    ];

    public function getPhotoUrlAttribute(): ?string
    {
        if (! $this->photo_path) {
            return null;
        }

        return app(ImageUploadService::class)->url($this->photo_path);
    }

    public function getFullNameAttribute(): string
    {
        return trim("{$this->first_name} {$this->last_name}") ?: (string) $this->employee_code;
    }

    public function department() { return $this->belongsTo(Department::class); }
    public function position() { return $this->belongsTo(Position::class); }
    public function branch() { return $this->belongsTo(Branch::class); }
    public function manager() { return $this->belongsTo(Employee::class, 'manager_id'); }
    public function teamMembers() { return $this->hasMany(Employee::class, 'manager_id'); }
    public function user() { return $this->hasOne(User::class); }
    public function attendances() { return $this->hasMany(Attendance::class); }
    public function visits() { return $this->hasMany(CustomerVisit::class); }
    public function salarySetup() { return $this->hasOne(SalarySetup::class); }
    public function payrollItems() { return $this->hasMany(PayrollItem::class); }
    public function salaryAdvances() { return $this->hasMany(SalaryAdvance::class); }
    public function locationLogs() { return $this->hasMany(EmployeeLocationLog::class); }
}
