<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $columns = [
        'total_base_salary',
        'total_bonus',
        'total_deductions',
        'total_commission',
        'total_net_salary',
    ];

    public function up(): void
    {
        if (! Schema::hasTable('payrolls')) {
            return;
        }

        $rows = DB::table('payrolls')
            ->select(array_merge(['id'], $this->columns))
            ->get();

        Schema::table('payrolls', function (Blueprint $table) {
            foreach ($this->columns as $column) {
                $table->text($column)->nullable()->change();
            }
        });

        foreach ($rows as $row) {
            $values = [];

            foreach ($this->columns as $column) {
                $values[$column] = Crypt::encryptString((string) ((float) ($row->{$column} ?? 0)));
            }

            DB::table('payrolls')
                ->where('id', $row->id)
                ->update($values);
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('payrolls')) {
            return;
        }

        $rows = DB::table('payrolls')
            ->select(array_merge(['id'], $this->columns))
            ->get();

        foreach ($rows as $row) {
            $values = [];

            foreach ($this->columns as $column) {
                $value = $row->{$column};

                try {
                    $value = $value === null ? 0 : Crypt::decryptString($value);
                } catch (Throwable) {
                    $value = $value ?? 0;
                }

                $values[$column] = round((float) $value, 2);
            }

            DB::table('payrolls')
                ->where('id', $row->id)
                ->update($values);
        }

        Schema::table('payrolls', function (Blueprint $table) {
            foreach ($this->columns as $column) {
                $table->decimal($column, 12, 2)->default(0)->change();
            }
        });
    }
};
