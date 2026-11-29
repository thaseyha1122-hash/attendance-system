<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('permission_types', function (Blueprint $table) {
            $table->string('over_limit_action', 20)->default('block')->after('deduction_amount');
        });

        Schema::table('permission_type_rules', function (Blueprint $table) {
            $table->foreignId('department_id')
                ->nullable()
                ->after('work_schedule_id')
                ->constrained('departments')
                ->cascadeOnDelete();
            $table->string('over_limit_action', 20)->default('block')->after('deduction_amount');
        });

        DB::table('permission_types')
            ->where('deduction_amount', '>', 0)
            ->update(['over_limit_action' => 'deduct']);

        DB::table('permission_type_rules')
            ->where('deduction_amount', '>', 0)
            ->update(['over_limit_action' => 'deduct']);
    }

    public function down(): void
    {
        Schema::table('permission_type_rules', function (Blueprint $table) {
            $table->dropConstrainedForeignId('department_id');
            $table->dropColumn('over_limit_action');
        });

        Schema::table('permission_types', function (Blueprint $table) {
            $table->dropColumn('over_limit_action');
        });
    }
};
