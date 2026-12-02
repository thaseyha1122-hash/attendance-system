<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EmployeeFaceTemplate extends Model
{
    protected $fillable = [
        'employee_face_profile_id',
        'sample_label',
        'template_data',
        'model_version',
    ];

    protected $hidden = [
        'template_data',
    ];

    public function profile()
    {
        return $this->belongsTo(EmployeeFaceProfile::class, 'employee_face_profile_id');
    }
}
