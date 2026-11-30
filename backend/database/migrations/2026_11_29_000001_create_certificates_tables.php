<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('certificate_templates', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('category', 80)->default('Performance');
            $table->text('description')->nullable();
            $table->string('orientation', 20)->default('landscape');
            $table->string('paper_size', 20)->default('A4');
            $table->json('config');
            $table->boolean('is_system')->default(false);
            $table->boolean('is_active')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['category', 'is_active']);
        });

        Schema::create('issued_certificates', function (Blueprint $table) {
            $table->id();
            $table->string('certificate_code', 60)->unique();
            $table->string('verification_token', 80)->unique();
            $table->foreignId('template_id')->nullable()->constrained('certificate_templates')->nullOnDelete();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->string('status', 30)->default('issued');
            $table->string('title');
            $table->string('award_period', 120)->nullable();
            $table->date('issue_date')->nullable();
            $table->text('description')->nullable();
            $table->text('achievement_details')->nullable();
            $table->string('approved_by_name')->nullable();
            $table->string('approved_by_position')->nullable();
            $table->json('snapshot');
            $table->string('pdf_path')->nullable();
            $table->boolean('requires_approval')->default(false);
            $table->foreignId('issued_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('approved_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('revoked_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('revoked_at')->nullable();
            $table->text('revoke_reason')->nullable();
            $table->timestamps();

            $table->index(['employee_id', 'status']);
            $table->index(['status', 'issue_date']);
        });

        Schema::create('certificate_approvals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('issued_certificate_id')->constrained('issued_certificates')->cascadeOnDelete();
            $table->string('action', 30);
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('certificate_audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('issued_certificate_id')->nullable()->constrained('issued_certificates')->nullOnDelete();
            $table->foreignId('template_id')->nullable()->constrained('certificate_templates')->nullOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 60);
            $table->json('details')->nullable();
            $table->timestamps();

            $table->index(['issued_certificate_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('certificate_audit_logs');
        Schema::dropIfExists('certificate_approvals');
        Schema::dropIfExists('issued_certificates');
        Schema::dropIfExists('certificate_templates');
    }
};
