<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Department;
use App\Models\Employee;
use App\Models\Position;
use App\Models\Role;
use App\Models\User;
use App\Repositories\EmployeeRepository;
use App\Services\ImageUploadService;
use App\Services\UserActivityService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class EmployeeController extends Controller
{
    public function __construct(private EmployeeRepository $employees, private ImageUploadService $images) {}

    public function index(Request $request)
    {
        $filters = $request->only(['search', 'status', 'per_page']);

        $canViewAll = $request->user()->hasPermission('employees.view');

        if (!$canViewAll) {
            $filters['employee_id'] = $request->user()->employee_id;
        }

        return $this->employees->paginate($filters);
    }

    public function options()
    {
        return [
            'departments' => Department::query()->orderBy('name')->get(['id', 'name', 'code']),
            'positions'   => Position::query()->orderBy('name')->get(['id', 'department_id', 'name', 'code']),
            'branches'    => Branch::query()->orderBy('name')->get(['id', 'name', 'code']),
            'roles'       => Role::query()->orderBy('name')->get(['id', 'name', 'slug']),
            'managers'    => Employee::query()->where('status', 'active')->orderBy('first_name')->get(['id', 'employee_code', 'first_name', 'last_name']),
        ];
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'department_id' => ['nullable', 'exists:departments,id'],
            'position_id' => ['nullable', 'exists:positions,id'],
            'branch_id' => ['nullable', 'exists:branches,id'],
            'manager_id' => ['nullable', 'exists:employees,id'],
            'employee_code' => ['required', 'string', 'max:50', 'unique:employees,employee_code'],
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['nullable', 'string', 'max:100'],
            'phone' => ['nullable', 'string', 'max:40'],
            'telegram_chat_id' => ['nullable', 'string', 'max:32', 'regex:/^-?\d+$/'],
            'address' => ['nullable', 'string', 'max:1000'],
            'photo' => ['nullable', 'image', 'max:4096'],
            'hire_date' => ['nullable', 'date'],
            'employment_type' => ['required', 'in:full_time,outdoor_sales'],
            'status' => ['required', 'in:active,inactive,suspended'],
            'require_face_verification' => ['nullable', 'boolean'],
            'require_selfie' => ['nullable', 'boolean'],
            'require_gps' => ['nullable', 'boolean'],
            'require_ip_restriction' => ['nullable', 'boolean'],
            'create_login' => ['nullable', 'boolean'],
            'login_username' => ['required_if:create_login,1', 'nullable', 'string', 'max:100', Rule::unique('users', 'name')],
            'login_email' => ['nullable', 'email', 'max:255', Rule::unique('users', 'email')],
            'login_password' => ['required_if:create_login,1', 'nullable', 'string', 'min:8', 'max:255'],
            'role_id' => ['required_if:create_login,1', 'nullable', 'exists:roles,id'],
        ]);

        $createLogin = $request->boolean('create_login');
        $hasLoginEmail = array_key_exists('login_email', $data);
        $loginUsername = $data['login_username'] ?? null;
        $loginEmail = $data['login_email'] ?? null;
        $loginPassword = $data['login_password'] ?? null;
        $roleId = $data['role_id'] ?? null;
        unset($data['photo'], $data['create_login'], $data['login_username'], $data['login_email'], $data['login_password'], $data['role_id']);
        $this->dropMissingTelegramChatId($data);
        $data['last_name'] = $data['last_name'] ?? null;

        $rules = \App\Models\AttendanceRule::firstOrCreate([]);
        $isOutdoor = ($data['employment_type'] ?? 'full_time') === 'outdoor_sales';
        $data['require_face_verification'] = array_key_exists('require_face_verification', $data)
            ? (bool) $data['require_face_verification']
            : (bool) ($isOutdoor ? $rules->face_verification : $rules->office_face_verification);
        $data['require_selfie'] = array_key_exists('require_selfie', $data)
            ? (bool) $data['require_selfie']
            : (bool) ($isOutdoor ? $rules->require_selfie : $rules->office_require_selfie);
        $data['require_gps'] = array_key_exists('require_gps', $data)
            ? (bool) $data['require_gps']
            : (bool) ($isOutdoor ? $rules->require_gps : $rules->gps_verification);

        return DB::transaction(function () use ($data, $request, $createLogin, $loginUsername, $loginEmail, $loginPassword, $roleId) {
            $data['photo_path'] = $this->images->store($request->file('photo'), 'employees/photos');
            $employee = Employee::create($data);

            if ($createLogin) {
                $role = $roleId
                    ? Role::findOrFail($roleId)
                    : Role::firstOrCreate(
                        ['slug' => 'office_staff'],
                        ['name' => 'Office Staff', 'description' => 'Office employee']
                    );

                User::create([
                    'name' => $loginUsername ?? trim($employee->first_name.' '.$employee->last_name),
                    'email' => $loginEmail ?: null,
                    'password' => Hash::make($loginPassword),
                    'role_id' => $role->id,
                    'employee_id' => $employee->id,
                    'status' => 'active',
                ]);
            }

            return $employee->fresh(['department', 'position', 'branch', 'user.role']);
        });

        UserActivityService::log(
            action: 'employee_created',
            module: 'employee',
            description: "Created employee {$employee->first_name} {$employee->last_name} ({$employee->employee_code})",
            recordType: 'employees',
            recordId: $employee->id,
            newValues: $employee->toArray(),
            status: 'success'
        );

        return $employee;
    }

    public function show(Employee $employee)
    {
        return $employee->load(['department', 'position', 'branch', 'user.role', 'attendances' => fn ($q) => $q->latest()->limit(10)]);
    }

    public function update(Request $request, Employee $employee)
    {
        $data = $request->validate([
            'department_id' => ['nullable', 'exists:departments,id'],
            'position_id' => ['nullable', 'exists:positions,id'],
            'branch_id' => ['nullable', 'exists:branches,id'],
            'manager_id' => ['nullable', 'exists:employees,id', Rule::notIn([$employee->id])],
            'employee_code' => ['required', 'string', 'max:50', 'unique:employees,employee_code,'.$employee->id],
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['nullable', 'string', 'max:100'],
            'phone' => ['nullable', 'string', 'max:40'],
            'telegram_chat_id' => ['nullable', 'string', 'max:32', 'regex:/^-?\d+$/'],
            'address' => ['nullable', 'string', 'max:1000'],
            'photo' => ['nullable', 'image', 'max:4096'],
            'hire_date' => ['nullable', 'date'],
            'employment_type' => ['required', 'in:full_time,outdoor_sales'],
            'status' => ['required', 'in:active,inactive,suspended'],
            'require_face_verification' => ['nullable', 'boolean'],
            'require_selfie' => ['nullable', 'boolean'],
            'require_gps' => ['nullable', 'boolean'],
            'require_ip_restriction' => ['nullable', 'boolean'],
            'login_username' => ['nullable', 'string', 'max:100', Rule::unique('users', 'name')->ignore($employee->user?->id)],
            'login_email' => ['nullable', 'email', 'max:255', Rule::unique('users', 'email')->ignore($employee->user?->id)],
            'login_password' => ['nullable', 'string', 'min:8', 'max:255'],
            'role_id' => ['nullable', 'exists:roles,id'],
        ]);

        $hasLoginEmail = array_key_exists('login_email', $data);
        $loginUsername = $data['login_username'] ?? null;
        $loginEmail = $data['login_email'] ?? null;
        $loginPassword = $data['login_password'] ?? null;
        $roleId = $data['role_id'] ?? null;
        unset($data['login_username'], $data['login_email'], $data['login_password'], $data['role_id']);
        $this->dropMissingTelegramChatId($data);
        $data['last_name'] = $data['last_name'] ?? null;

        if ($request->hasFile('photo')) {
            $data['photo_path'] = $this->images->store($request->file('photo'), 'employees/photos');
        }
        unset($data['photo']);

        $oldValues = $employee->toArray();

        DB::transaction(function () use ($employee, $data, $loginUsername, $loginEmail, $hasLoginEmail, $loginPassword, $roleId) {
            $employee->update($data);

            if ($employee->user) {
                $userData = [];
                if ($loginUsername) {
                    $userData['name'] = $loginUsername;
                }

                if ($hasLoginEmail) {
                    $userData['email'] = $loginEmail ?: null;
                }

                if ($roleId) {
                    $userData['role_id'] = $roleId;
                }

                if ($loginPassword) {
                    $userData['password'] = Hash::make($loginPassword);
                }

                if (isset($data['status'])) {
                    $userData['status'] = $data['status'] === 'active' ? 'active' : 'inactive';
                }

                $employee->user->update($userData);
            } elseif ($loginPassword) {
                $role = $roleId
                    ? Role::findOrFail($roleId)
                    : Role::firstOrCreate(
                        ['slug' => 'office_staff'],
                        ['name' => 'Office Staff', 'description' => 'Office employee']
                    );

                User::create([
                    'name' => $loginUsername ?? trim($employee->first_name.' '.$employee->last_name),
                    'email' => $loginEmail ?: null,
                    'password' => Hash::make($loginPassword),
                    'role_id' => $role->id,
                    'employee_id' => $employee->id,
                    'status' => 'active',
                ]);
            }
        });

        UserActivityService::log(
            action: 'employee_updated',
            module: 'employee',
            description: "Updated employee {$employee->first_name} {$employee->last_name} ({$employee->employee_code})",
            recordType: 'employees',
            recordId: $employee->id,
            oldValues: $oldValues,
            newValues: $employee->fresh()->toArray(),
            status: 'success'
        );

        return $employee->fresh(['department', 'position', 'branch', 'user.role']);
    }

    public function destroy(Employee $employee)
    {
        $employee->loadMissing('user.role');

        if (in_array($employee->user?->role?->slug, ['super_admin', 'admin'], true)) {
            abort(422, 'Super Admin and Admin employees cannot be deleted.');
        }

        $oldValues = $employee->toArray();

        DB::transaction(function () use ($employee) {
            $employee->user()?->delete();
            $employee->delete();
        });

        UserActivityService::log(
            action: 'employee_deactivated',
            module: 'employee',
            description: "Deleted employee {$employee->first_name} {$employee->last_name} ({$employee->employee_code})",
            recordType: 'employees',
            recordId: $employee->id,
            oldValues: $oldValues,
            status: 'success'
        );

        return response()->noContent();
    }

    private function dropMissingTelegramChatId(array &$data): void
    {
        if (! Schema::hasColumn('employees', 'telegram_chat_id')) {
            unset($data['telegram_chat_id']);
        }
    }
}
