<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\AttendanceLog;
use App\Models\Employee;
use App\Models\User;
use App\Repositories\AttendanceRepository;
use App\Services\AttendanceRuleService;
use App\Services\AttendanceService;
use App\Services\FaceVerificationService;
use App\Services\UserActivityService;
use App\Services\WorkScheduleService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class AttendanceController extends Controller
{
    public function __construct(
        private AttendanceRepository $attendance,
        private AttendanceService $service,
        private AttendanceRuleService $attendanceRules,
        private FaceVerificationService $faces,
    ) {}

    public function index(Request $request)
    {
        $filters = $request->only(['date', 'from', 'to', 'status', 'employee_id', 'per_page']);

        if (! $request->user()->hasPermission('attendance.view_all')) {
            $filters['employee_id'] = $request->user()->employee_id;
        }

        return $this->attendance->filtered($filters);
    }

    public function report(Request $request)
    {
        $data = $request->validate([
            'employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'date' => ['nullable', 'date'],
            'status' => ['nullable', 'string', 'max:40'],
        ]);

        $filters = $this->reportFilters($request, $data);
        $records = $this->attendance->listForReport($filters);
        $employee = Employee::with(['department', 'position', 'branch'])->find($filters['employee_id']);

        return response()->json([
            'employee' => $employee ? [
                'id' => $employee->id,
                'employee_code' => $employee->employee_code,
                'first_name' => $employee->first_name,
                'last_name' => $employee->last_name,
                'full_name' => trim("{$employee->first_name} {$employee->last_name}"),
                'department' => $employee->department?->name,
                'position' => $employee->position?->name,
                'branch' => $employee->branch?->name,
            ] : null,
            'period' => [
                'from' => $filters['from'] ?? $filters['date'] ?? null,
                'to' => $filters['to'] ?? $filters['date'] ?? null,
            ],
            'summary' => $this->attendance->summaryForCollection($records),
            'records' => $records,
        ]);
    }

    public function export(Request $request)
    {
        $data = $request->validate([
            'employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'date' => ['nullable', 'date'],
            'status' => ['nullable', 'string', 'max:40'],
        ]);

        $filters = $this->reportFilters($request, $data);
        $records = $this->attendance->listForReport($filters);
        $escape = fn ($value) => '"'.str_replace('"', '""', (string) $value).'"';

        $csv = implode(',', [
            'date', 'employee_code', 'employee', 'department', 'check_in', 'check_out',
            'work_minutes', 'status', 'type', 'late_minutes', 'deduction', 'check_in_location', 'check_out_location',
        ])."\n";

        $csv .= $records->map(fn ($row) => implode(',', [
            $escape($row->attendance_date?->toDateString()),
            $escape($row->employee?->employee_code),
            $escape(trim(($row->employee?->first_name ?? '').' '.($row->employee?->last_name ?? ''))),
            $escape($row->employee?->department?->name),
            $escape($row->check_in_at?->format('Y-m-d H:i:s')),
            $escape($row->check_out_at?->format('Y-m-d H:i:s')),
            $escape($row->work_minutes),
            $escape($row->status),
            $escape($row->type),
            $escape($row->late_minutes),
            $escape($row->deduction_amount),
            $escape($row->check_in_address),
            $escape($row->check_out_address),
        ]))->implode("\n");

        $from = $filters['from'] ?? $filters['date'] ?? 'all';
        $to = $filters['to'] ?? $filters['date'] ?? 'all';
        $filename = "attendance-report-{$from}-to-{$to}.csv";

        return response($csv, 200, [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ]);
    }

    private function reportFilters(Request $request, array $data): array
    {
        $filters = array_filter([
            'employee_id' => $data['employee_id'] ?? null,
            'from' => $data['from'] ?? null,
            'to' => $data['to'] ?? null,
            'date' => $data['date'] ?? null,
            'status' => $data['status'] ?? null,
        ], fn ($value) => $value !== null && $value !== '');

        if (! $request->user()->hasPermission('attendance.view_all')) {
            $filters['employee_id'] = $request->user()->employee_id;
        } elseif (empty($filters['employee_id'])) {
            $filters['employee_id'] = $request->user()->employee_id;
        }

        if (empty($filters['from']) && empty($filters['to']) && empty($filters['date'])) {
            $filters['from'] = now()->startOfMonth()->toDateString();
            $filters['to'] = now()->toDateString();
        }

        return $filters;
    }

    public function today(Request $request, WorkScheduleService $workSchedules)
    {
        $user = $request->user();
        $attendance = $this->attendance->todayForEmployee($user->employee_id);

        $payload = $attendance ? $attendance->toArray() : [];

        if ($user->employee_id) {
            $scheduleToday = $workSchedules->todayInfoForEmployee($user->employee_id);
            $scheduleToday['can_check_in'] = $scheduleToday['is_working_day']
                || $workSchedules->canOverrideSchedule($user)
                || ! empty($payload['check_in_at']);
            $payload['schedule_today'] = $scheduleToday;
        }

        $payload['requirements'] = $this->attendanceRules->requirementsFor($user->loadMissing('employee'));

        return $payload;
    }

    public function checkIn(Request $request)
    {
        $user = $request->user()->loadMissing('employee');
        $type = $request->input('type') ?: $this->attendanceRules->attendanceTypeFor($user->employee);

        $photoRules = $this->attendanceRules->photoValidationRules($user, $type);
        $data = $request->validate(array_merge([
            'type' => ['required', 'in:office,outdoor'],
            'accuracy' => ['nullable', 'numeric'],
            'speed' => ['nullable', 'numeric'],
            'qr_code' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'address' => ['nullable', 'string', 'max:2000'],
            'offline_sync_uuid' => ['nullable', 'uuid'],
            'face_verification_token' => ['nullable', 'string', 'max:128'],
        ], $this->attendanceRules->locationValidationRules($user, $type), $photoRules));

        $photoRequired = in_array('required', (array) ($photoRules['photo'] ?? []), true);
        $this->enforceFaceVerification($user, $data, $type, 'check_in', $photoRequired);

        $data['photo'] = $request->file('photo');

        $result = $this->service->checkIn($user, $data);

        UserActivityService::log(
            action: 'clock_in',
            module: 'attendance',
            description: "Employee {$user->name} clocked in ({$type})",
            userId: $user->id,
            recordType: 'attendances',
            recordId: is_object($result) && isset($result->id) ? $result->id : null,
            status: 'success',
            request: $request
        );

        return $result;
    }

    public function checkOut(Request $request)
    {
        $user = $request->user()->loadMissing('employee');
        $attendance = $this->attendance->todayForEmployee($user->employee_id);
        $type = $attendance?->type ?? $this->attendanceRules->attendanceTypeFor($user->employee);

        $photoRules = $this->attendanceRules->photoValidationRules($user, $type);
        $data = $request->validate(array_merge([
            'accuracy' => ['nullable', 'numeric'],
            'speed' => ['nullable', 'numeric'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'address' => ['nullable', 'string', 'max:2000'],
            'face_verification_token' => ['nullable', 'string', 'max:128'],
        ], $this->attendanceRules->locationValidationRules($user, $type), $photoRules));

        $photoRequired = in_array('required', (array) ($photoRules['photo'] ?? []), true);
        $this->enforceFaceVerification($user, $data, $type, 'check_out', $photoRequired);

        $data['photo'] = $request->file('photo');

        $result = $this->service->checkOut($user, $data);

        UserActivityService::log(
            action: 'clock_out',
            module: 'attendance',
            description: "Employee {$user->name} clocked out ({$type})",
            userId: $user->id,
            recordType: 'attendances',
            recordId: is_object($result) && isset($result->id) ? $result->id : null,
            status: 'success',
            request: $request
        );

        return $result;
    }

    private function enforceFaceVerification(User $user, array $data, string $type, string $action, bool $photoRequired): void
    {
        if (! $user->employee) {
            return;
        }

        $requirements = $this->attendanceRules->requirementsFor($user, $type);
        $mustVerifyFace = (bool) ($requirements['require_face_verification'] ?? false);
        $hasToken = ! empty($data['face_verification_token']);

        if (! $mustVerifyFace && ! ($user->employee->face_template_status === 'registered' && $photoRequired) && ! $hasToken) {
            return;
        }

        if ($user->employee->face_template_status !== 'registered') {
            throw ValidationException::withMessages([
                'face_verification_token' => 'Face verification is required before check-in/check-out. Please register your face first.',
            ]);
        }

        $this->faces->consumeToken($user->employee, (string) ($data['face_verification_token'] ?? ''), $action);
    }

    public function edit(Request $request, Attendance $attendance)
    {
        $data = $request->validate([
            'changes' => ['sometimes', 'array'],
            'changes.attendance_date' => ['sometimes', 'date'],
            'changes.check_in_at' => ['nullable', 'date'],
            'changes.check_out_at' => ['nullable', 'date'],
            'changes.status' => ['sometimes', 'string', 'max:40'],
            'changes.type' => ['sometimes', 'in:office,outdoor'],
            'changes.notes' => ['nullable', 'string', 'max:2000'],
            'changes.deduction_amount' => ['nullable', 'numeric', 'min:0'],
            'changes.deduction_reason' => ['nullable', 'string', 'max:200'],
            'date' => ['sometimes', 'date'],
            'check_in_time' => ['nullable', 'date_format:H:i'],
            'check_out_time' => ['nullable', 'date_format:H:i'],
            'status' => ['sometimes', 'string', 'max:40'],
            'type' => ['sometimes', 'in:office,outdoor'],
            'deduction_amount' => ['nullable', 'numeric', 'min:0'],
            'deduction_reason' => ['nullable', 'string', 'max:200'],
            'reason' => ['required', 'string', 'min:1', 'max:2000'],
        ]);

        return DB::transaction(function () use ($attendance, $data, $request) {
            $changes = $data['changes'] ?? [];
            $oldValues = $attendance->toArray();

            if (! $changes) {
                if (array_key_exists('date', $data)) {
                    $changes['attendance_date'] = $data['date'];
                }

                $attendanceDate = $data['date'] ?? $attendance->attendance_date?->format('Y-m-d') ?? now()->toDateString();

                if (array_key_exists('check_in_time', $data)) {
                    $changes['check_in_at'] = $data['check_in_time']
                        ? "{$attendanceDate} {$data['check_in_time']}:00"
                        : null;
                }

                if (array_key_exists('check_out_time', $data)) {
                    $changes['check_out_at'] = $data['check_out_time']
                        ? "{$attendanceDate} {$data['check_out_time']}:00"
                        : null;
                }

                foreach (['status', 'type', 'deduction_amount', 'deduction_reason'] as $field) {
                    if (array_key_exists($field, $data)) {
                        $changes[$field] = $data[$field];
                    }
                }
            }

            foreach ($changes as $field => $value) {
                if (! in_array($field, ['attendance_date', 'type', 'status', 'check_in_at', 'check_out_at', 'notes', 'deduction_amount', 'deduction_reason'], true)) {
                    continue;
                }

                if (in_array($field, ['check_in_at', 'check_out_at'], true) && $value) {
                    $value = Carbon::parse($value);
                }

                if ($field === 'deduction_amount') {
                    $value = $value === null || $value === '' ? null : round((float) $value, 2);
                }

                AttendanceLog::create([
                    'attendance_id' => $attendance->id,
                    'edited_by' => $request->user()->id,
                    'field_name' => $field,
                    'previous_value' => (string) ($attendance->{$field} ?? ''),
                    'new_value' => (string) $value,
                    'reason' => $data['reason'],
                    'ip_address' => $request->ip(),
                ]);

                $attendance->{$field} = $value;
            }

            if ($attendance->check_in_at && $attendance->check_out_at) {
                $attendance->work_minutes = max(0, (int) $attendance->check_in_at->diffInMinutes($attendance->check_out_at));
            } else {
                $attendance->work_minutes = 0;
            }

            $attendance->late_minutes = (int) ($attendance->late_minutes ?? 0);
            $attendance->save();

            UserActivityService::log(
                action: 'attendance_edited',
                module: 'attendance',
                description: "Attendance record #{$attendance->id} updated by {$request->user()->name}",
                userId: $request->user()->id,
                recordType: 'attendances',
                recordId: $attendance->id,
                oldValues: $oldValues,
                newValues: $attendance->toArray(),
                status: 'success',
                request: $request
            );

            return $attendance->fresh(['employee', 'logs.editor']);
        });
    }

    public function createFromEdit(Request $request)
    {
        $data = $request->validate([
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'changes' => ['required', 'array'],
            'changes.attendance_date' => ['required', 'date'],
            'changes.check_in_at' => ['nullable', 'date'],
            'changes.check_out_at' => ['nullable', 'date'],
            'changes.status' => ['sometimes', 'string', 'max:40'],
            'changes.type' => ['sometimes', 'in:office,outdoor'],
            'changes.notes' => ['nullable', 'string', 'max:2000'],
            'changes.deduction_amount' => ['nullable', 'numeric', 'min:0'],
            'changes.deduction_reason' => ['nullable', 'string', 'max:200'],
            'reason' => ['required', 'string', 'min:1', 'max:2000'],
        ]);

        return DB::transaction(function () use ($data, $request) {
            $employee = Employee::findOrFail((int) $data['employee_id']);
            $attendanceDate = Carbon::parse($data['changes']['attendance_date'])->toDateString();
            $attendance = Attendance::firstOrNew([
                'employee_id' => $employee->id,
                'attendance_date' => $attendanceDate,
            ]);

            $isNew = ! $attendance->exists;
            $oldValues = $attendance->exists ? $attendance->toArray() : [];

            if ($isNew) {
                $attendance->branch_id = $employee->branch_id;
                $attendance->late_minutes = 0;
                $attendance->work_minutes = 0;
            }

            foreach ($data['changes'] as $field => $value) {
                if (! in_array($field, ['attendance_date', 'type', 'status', 'check_in_at', 'check_out_at', 'notes', 'deduction_amount', 'deduction_reason'], true)) {
                    continue;
                }

                if (in_array($field, ['check_in_at', 'check_out_at'], true) && $value) {
                    $value = Carbon::parse($value);
                }

                if ($field === 'attendance_date') {
                    $value = Carbon::parse($value)->toDateString();
                }

                if ($field === 'deduction_amount') {
                    $value = $value === null || $value === '' ? null : round((float) $value, 2);
                }

                $attendance->{$field} = $value;
            }

            if (! $attendance->type) {
                $attendance->type = 'office';
            }

            if (! $attendance->status) {
                $attendance->status = 'present';
            }

            if ($attendance->check_in_at && $attendance->check_out_at) {
                $attendance->work_minutes = max(0, (int) $attendance->check_in_at->diffInMinutes($attendance->check_out_at));
            } else {
                $attendance->work_minutes = 0;
            }

            $attendance->late_minutes = (int) ($attendance->late_minutes ?? 0);
            $attendance->save();

            AttendanceLog::create([
                'attendance_id' => $attendance->id,
                'edited_by' => $request->user()->id,
                'field_name' => 'record',
                'previous_value' => $isNew ? '' : json_encode($oldValues),
                'new_value' => $isNew ? 'Created from Attendance Records edit' : 'Updated from Attendance Records edit',
                'reason' => $data['reason'],
                'ip_address' => $request->ip(),
            ]);

            UserActivityService::log(
                action: $isNew ? 'attendance_created' : 'attendance_edited',
                module: 'attendance',
                description: "Manual attendance record for employee #{$attendance->employee_id} on {$attendanceDate} saved by {$request->user()->name}",
                userId: $request->user()->id,
                recordType: 'attendances',
                recordId: $attendance->id,
                oldValues: $oldValues,
                newValues: $attendance->toArray(),
                status: 'success',
                request: $request
            );

            return $attendance->fresh(['employee', 'logs.editor']);
        });
    }
}
