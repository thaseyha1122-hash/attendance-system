<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employee_face_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->unique()->constrained('employees')->cascadeOnDelete();
            $table->string('status', 30)->default('not_registered')->index();
            $table->timestamp('registered_at')->nullable();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('employee_face_templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_face_profile_id')->constrained('employee_face_profiles')->cascadeOnDelete();
            $table->string('sample_label', 40)->default('center');
            $table->longText('template_data');
            $table->string('model_version', 60)->default('human-faceres-1');
            $table->timestamps();

            $table->index('employee_face_profile_id');
        });

        Schema::create('face_verification_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->string('verification_type', 30);
            $table->string('liveness_status', 20);
            $table->string('face_match_status', 20);
            $table->decimal('similarity_score', 5, 4)->nullable();
            $table->string('verification_status', 20);
            $table->string('failure_reason', 255)->nullable();
            $table->timestamp('verified_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['employee_id', 'created_at']);
        });

        Schema::create('face_verification_tokens', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->string('action', 20);
            $table->string('token_hash', 64)->unique();
            $table->decimal('similarity_score', 5, 4)->nullable();
            $table->decimal('liveness_score', 5, 4)->nullable();
            $table->timestamp('expires_at');
            $table->timestamp('used_at')->nullable();
            $table->timestamps();

            $table->index(['employee_id', 'action', 'expires_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('face_verification_tokens');
        Schema::dropIfExists('face_verification_logs');
        Schema::dropIfExists('employee_face_templates');
        Schema::dropIfExists('employee_face_profiles');
    }
};
