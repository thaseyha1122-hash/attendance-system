<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EmployeeFaceProfile extends Model
{
    protected $fillable = [
        'employee_id',
        'status',
        'registered_at',
        'updated_by',
    ];

    protected $casts = [
        'registered_at' => 'datetime',
    ];

    public function employee()
    {
        return $this->belongsTo(Employee::class);
    }

    public function templates()
    {
        return $this->hasMany(EmployeeFaceTemplate::class);
    }
}
