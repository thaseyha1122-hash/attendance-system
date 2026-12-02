<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('attendance_rules', function (Blueprint $table) {
            $table->boolean('office_require_selfie')->default(false)->after('gps_verification');
            $table->boolean('office_save_selfie')->default(true)->after('office_require_selfie');
            $table->boolean('office_face_verification')->default(false)->after('office_save_selfie');
        });

        // Preserve existing global selfie/face verification settings for office staff.
        DB::table('attendance_rules')->update([
            'office_require_selfie' => DB::raw('require_selfie'),
            'office_save_selfie' => DB::raw('save_selfie'),
            'office_face_verification' => DB::raw('face_verification'),
        ]);
    }

    public function down(): void
    {
        Schema::table('attendance_rules', function (Blueprint $table) {
            $table->dropColumn([
                'office_require_selfie',
                'office_save_selfie',
                'office_face_verification',
            ]);
        });
    }
};
