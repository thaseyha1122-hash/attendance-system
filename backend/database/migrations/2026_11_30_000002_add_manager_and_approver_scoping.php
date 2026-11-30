<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            if (! Schema::hasColumn('employees', 'manager_id')) {
                $table->foreignId('manager_id')->nullable()->after('branch_id')->constrained('employees')->nullOnDelete();
            }
        });

        Schema::table('permission_requests', function (Blueprint $table) {
            if (! Schema::hasColumn('permission_requests', 'approver_id')) {
                $table->foreignId('approver_id')->nullable()->after('replacement_employee_id')->constrained('users')->nullOnDelete();
            }
        });
    }

    public function down(): void
    {
        Schema::table('permission_requests', function (Blueprint $table) {
            if (Schema::hasColumn('permission_requests', 'approver_id')) {
                $table->dropConstrainedForeignId('approver_id');
            }
        });

        Schema::table('employees', function (Blueprint $table) {
            if (Schema::hasColumn('employees', 'manager_id')) {
                $table->dropConstrainedForeignId('manager_id');
            }
        });
    }
};
