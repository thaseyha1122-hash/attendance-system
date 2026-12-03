<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employee_location_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->foreignId('attendance_id')->constrained('attendance')->cascadeOnDelete();
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->decimal('accuracy', 8, 2)->nullable();
            $table->timestamp('recorded_at');
            $table->timestamps();

            $table->index('employee_id');
            $table->index('attendance_id');
            $table->index('recorded_at');
            $table->index(['attendance_id', 'recorded_at']);
        });

        Schema::table('attendance', function (Blueprint $table) {
            $table->timestamp('tracking_started_at')->nullable()->after('synced_at');
            $table->timestamp('tracking_stopped_at')->nullable()->after('tracking_started_at');
        });
    }

    public function down(): void
    {
        Schema::table('attendance', function (Blueprint $table) {
            $table->dropColumn(['tracking_started_at', 'tracking_stopped_at']);
        });

        Schema::dropIfExists('employee_location_logs');
    }
};
