<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private array $permissions = [
        ['slug' => 'certificates.view_own', 'name' => 'View Own Certificates', 'group' => 'certificates'],
        ['slug' => 'certificates.view_all', 'name' => 'View All Issued Certificates', 'group' => 'certificates'],
        ['slug' => 'certificates.manage', 'name' => 'Manage Certificate Templates & Issue', 'group' => 'certificates'],
        ['slug' => 'certificates.approve', 'name' => 'Approve or Reject Certificates', 'group' => 'certificates'],
        ['slug' => 'certificates.revoke', 'name' => 'Revoke Issued Certificates', 'group' => 'certificates'],
    ];

    private array $assignToRoles = [
        'admin'           => ['certificates.view_own', 'certificates.view_all', 'certificates.manage', 'certificates.approve', 'certificates.revoke'],
        'hr_manager'      => ['certificates.view_own', 'certificates.view_all', 'certificates.manage', 'certificates.approve'],
        'sales_manager'   => ['certificates.view_own', 'certificates.view_all', 'certificates.approve'],
        'accountant'      => ['certificates.view_own', 'certificates.view_all'],
        'outdoor_sales'   => ['certificates.view_own'],
        'office_staff'    => ['certificates.view_own'],
        'warehouse_staff' => ['certificates.view_own'],
        'driver'          => ['certificates.view_own'],
    ];

    public function up(): void
    {
        $now = now();

        foreach ($this->permissions as $perm) {
            DB::table('permissions')->updateOrInsert(
                ['slug' => $perm['slug']],
                [
                    'name'       => $perm['name'],
                    'group'      => $perm['group'],
                    'updated_at' => $now,
                    'created_at' => $now,
                ],
            );
        }

        foreach ($this->assignToRoles as $roleSlug => $slugs) {
            $roleId = DB::table('roles')->where('slug', $roleSlug)->value('id');
            if (! $roleId) {
                continue;
            }

            $permIds = DB::table('permissions')->whereIn('slug', $slugs)->pluck('id');

            foreach ($permIds as $permId) {
                DB::table('permission_role')->updateOrInsert(
                    ['role_id' => $roleId, 'permission_id' => $permId],
                    [],
                );
            }
        }
    }

    public function down(): void
    {
        $slugs = array_column($this->permissions, 'slug');
        $permIds = DB::table('permissions')->whereIn('slug', $slugs)->pluck('id');

        DB::table('permission_role')->whereIn('permission_id', $permIds)->delete();
        DB::table('permissions')->whereIn('id', $permIds)->delete();
    }
};
