<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $tables = [
        'salary_advances' => [
            'amount' => [12, 2, 0],
            'remaining_amount' => [12, 2, 0],
        ],
        'salary_setups' => [
            'base_salary' => [12, 2, 0],
            'overtime_rate' => [10, 2, 0],
            'commission_percent' => [5, 2, 0],
        ],
    ];

    public function up(): void
    {
        foreach ($this->tables as $tableName => $columns) {
            $this->encryptTableColumns($tableName, array_keys($columns));
        }
    }

    public function down(): void
    {
        foreach ($this->tables as $tableName => $columns) {
            $this->decryptTableColumns($tableName, $columns);
        }
    }

    private function encryptTableColumns(string $tableName, array $columns): void
    {
        if (! Schema::hasTable($tableName)) {
            return;
        }

        $rows = DB::table($tableName)
            ->select(array_merge(['id'], $columns))
            ->get();

        Schema::table($tableName, function (Blueprint $table) use ($columns) {
            foreach ($columns as $column) {
                $table->text($column)->nullable()->change();
            }
        });

        foreach ($rows as $row) {
            $values = [];
            foreach ($columns as $column) {
                $values[$column] = Crypt::encryptString((string) ((float) ($row->{$column} ?? 0)));
            }

            DB::table($tableName)
                ->where('id', $row->id)
                ->update($values);
        }
    }

    private function decryptTableColumns(string $tableName, array $columns): void
    {
        if (! Schema::hasTable($tableName)) {
            return;
        }

        $columnNames = array_keys($columns);
        $rows = DB::table($tableName)
            ->select(array_merge(['id'], $columnNames))
            ->get();

        foreach ($rows as $row) {
            $values = [];
            foreach ($columnNames as $column) {
                $value = $row->{$column};
                try {
                    $value = $value === null ? 0 : Crypt::decryptString($value);
                } catch (Throwable) {
                    $value = $value ?? 0;
                }
                $values[$column] = round((float) $value, 2);
            }

            DB::table($tableName)
                ->where('id', $row->id)
                ->update($values);
        }

        Schema::table($tableName, function (Blueprint $table) use ($columns) {
            foreach ($columns as $column => [$precision, $scale, $default]) {
                $table->decimal($column, $precision, $scale)->default($default)->change();
            }
        });
    }
};
