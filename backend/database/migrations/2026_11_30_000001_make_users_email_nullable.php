<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('email')->nullable()->change();
        });

        DB::table('users')
            ->where('email', 'like', '%@no-email.attendance.local')
            ->update(['email' => null]);
    }

    public function down(): void
    {
        // Keep existing nullable emails intact on rollback if any are null.
    }
};
