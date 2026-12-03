<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeLocationLog;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class TrackingController extends Controller
{
    public function start(Request $request)
    {
        $employee = $request->user()?->employee;
        abort_unless($employee, 403, 'Employee profile is required for GPS tracking.');

        $data = $request->validate([
            'attendance_id' => ['nullable', 'integer'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0', 'max:50000'],
            'recorded_at' => ['nullable', 'date'],
        ]);

        $attendance = $this->resolveOwnedAttendance($employee, $data['attendance_id'] ?? null, true);
        if (! $attendance) {
            return response()->json(['message' => 'No active check-in session found.'], 422);
        }

        return DB::transaction(function () use ($attendance, $employee, $data) {
            if (! $attendance->tracking_started_at) {
                $attendance->tracking_started_at = now();
            }
            $attendance->tracking_stopped_at = null;
            $attendance->save();

            $saved = null;
            if (isset($data['latitude'], $data['longitude'])) {
                $saved = $this->storePointIfNotDuplicate(
                    $employee->id,
                    $attendance->id,
                    (float) $data['latitude'],
                    (float) $data['longitude'],
                    isset($data['accuracy']) ? (float) $data['accuracy'] : null,
                    isset($data['recorded_at']) ? Carbon::parse($data['recorded_at']) : now(),
                );
            }

            return response()->json([
                'attendance_id' => $attendance->id,
                'tracking_started_at' => $attendance->tracking_started_at?->toIso8601String(),
                'saved' => $saved ? 1 : 0,
            ]);
        });
    }

    public function location(Request $request)
    {
        $employee = $request->user()?->employee;
        abort_unless($employee, 403, 'Employee profile is required for GPS tracking.');

        $data = $request->validate([
            'attendance_id' => ['nullable', 'integer'],
            'latitude' => ['required_without:locations', 'numeric', 'between:-90,90'],
            'longitude' => ['required_without:locations', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0', 'max:50000'],
            'recorded_at' => ['nullable', 'date'],
            'locations' => ['nullable', 'array', 'max:100'],
            'locations.*.latitude' => ['required_with:locations', 'numeric', 'between:-90,90'],
            'locations.*.longitude' => ['required_with:locations', 'numeric', 'between:-180,180'],
            'locations.*.accuracy' => ['nullable', 'numeric', 'min:0', 'max:50000'],
            'locations.*.recorded_at' => ['required_with:locations', 'date'],
        ]);

        $attendance = $this->resolveOwnedAttendance($employee, $data['attendance_id'] ?? null, true);
        if (! $attendance) {
            return response()->json(['message' => 'Active attendance session not found or already checked out.'], 422);
        }

        if ($attendance->tracking_stopped_at) {
            return response()->json(['message' => 'Tracking session is already stopped.'], 422);
        }

        $points = ! empty($data['locations'])
            ? $data['locations']
            : [[
                'latitude' => $data['latitude'],
                'longitude' => $data['longitude'],
                'accuracy' => $data['accuracy'] ?? null,
                'recorded_at' => $data['recorded_at'] ?? now()->toIso8601String(),
            ]];

        $inserted = DB::transaction(function () use ($attendance, $employee, $points) {
            if (! $attendance->tracking_started_at) {
                $attendance->tracking_started_at = now();
                $attendance->save();
            }

            $count = 0;
            foreach ($points as $point) {
                $created = $this->storePointIfNotDuplicate(
                    $employee->id,
                    $attendance->id,
                    (float) $point['latitude'],
                    (float) $point['longitude'],
                    isset($point['accuracy']) ? (float) $point['accuracy'] : null,
                    Carbon::parse($point['recorded_at']),
                );
                if ($created) {
                    $count++;
                }
            }

            return $count;
        });

        return response()->json([
            'attendance_id' => $attendance->id,
            'saved' => $inserted,
        ]);
    }

    public function stop(Request $request)
    {
        $employee = $request->user()?->employee;
        abort_unless($employee, 403, 'Employee profile is required for GPS tracking.');

        $data = $request->validate([
            'attendance_id' => ['nullable', 'integer'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0', 'max:50000'],
            'recorded_at' => ['nullable', 'date'],
        ]);

        $attendance = $this->resolveOwnedAttendance($employee, $data['attendance_id'] ?? null, false);
        if (! $attendance) {
            return response()->json(['stopped' => true]);
        }

        DB::transaction(function () use ($attendance, $employee, $data) {
            if (! $attendance->tracking_stopped_at && isset($data['latitude'], $data['longitude'])) {
                $this->storePointIfNotDuplicate(
                    $employee->id,
                    $attendance->id,
                    (float) $data['latitude'],
                    (float) $data['longitude'],
                    isset($data['accuracy']) ? (float) $data['accuracy'] : null,
                    isset($data['recorded_at']) ? Carbon::parse($data['recorded_at']) : now(),
                );
            }

            $attendance->tracking_stopped_at = now();
            $attendance->save();
        });

        return response()->json([
            'attendance_id' => $attendance->id,
            'tracking_stopped_at' => $attendance->tracking_stopped_at?->toIso8601String(),
        ]);
    }

    public function active(Request $request)
    {
        $date = $request->query('date')
            ? Carbon::parse($request->query('date'))->toDateString()
            : now()->setTimezone(config('app.timezone', 'Asia/Phnom_Penh'))->toDateString();

        $includeRoutes = $request->boolean('include_routes', true);

        $attendancesByEmployee = Attendance::query()
            ->with(['employee.department', 'employee.position', 'employee.branch'])
            ->whereDate('attendance_date', $date)
            ->whereNotNull('check_in_at')
            ->orderByDesc('check_in_at')
            ->get()
            ->unique('employee_id')
            ->keyBy('employee_id');

        $attendanceIds = $attendancesByEmployee->pluck('id')->all();

        $logsByAttendance = EmployeeLocationLog::query()
            ->whereIn('attendance_id', $attendanceIds)
            ->orderBy('recorded_at')
            ->get()
            ->groupBy('attendance_id');

        $allEmployees = Employee::query()
            ->with(['department:id,name', 'position:id,name', 'branch:id,name'])
            ->where('status', 'active')
            ->orderBy('first_name')
            ->get();

        $now = now();
        $currentlyTracking = 0;
        $gpsOffline = 0;

        $employees = $allEmployees->map(function (Employee $emp) use ($attendancesByEmployee, $logsByAttendance, $now, $includeRoutes, &$currentlyTracking, &$gpsOffline) {
            /** @var Attendance|null $att */
            $att = $attendancesByEmployee->get($emp->id);
            if (! $att) {
                return [
                    'attendance_id' => null,
                    'employee_id' => $emp->id,
                    'employee_code' => $emp->employee_code,
                    'name' => $emp->full_name ?? 'Employee',
                    'photo_url' => $emp->photo_url,
                    'department_id' => $emp->department_id,
                    'department' => $emp->department?->name ?? 'General',
                    'position' => $emp->position?->name ?? 'Staff',
                    'branch' => $emp->branch?->name,
                    'employment_type' => $emp->employment_type,
                    'attendance_status' => 'not_checked_in',
                    'gps_status' => 'offline',
                    'check_in_at' => null,
                    'check_out_at' => null,
                    'check_in_address' => null,
                    'tracking_started_at' => null,
                    'tracking_stopped_at' => null,
                    'check_in_latitude' => null,
                    'check_in_longitude' => null,
                    'latitude' => null,
                    'longitude' => null,
                    'accuracy' => null,
                    'last_updated_at' => null,
                    'points_count' => 0,
                    'route' => [],
                ];
            }

            $logs = $logsByAttendance->get($att->id, collect());
            $latest = $logs->last();
            $isActiveShift = $att->check_out_at === null && $att->tracking_stopped_at === null;

            $secondsSinceLast = $latest?->recorded_at ? $now->diffInSeconds($latest->recorded_at, false) * -1 : null;
            $isRecent = $secondsSinceLast !== null && $secondsSinceLast <= 180;

            if ($isActiveShift && $isRecent) {
                $gpsStatus = 'tracking';
                $currentlyTracking++;
            } elseif ($isActiveShift) {
                $gpsStatus = 'offline';
                $gpsOffline++;
            } else {
                $gpsStatus = 'checked_out';
            }

            $lat = $latest?->latitude ?? ($att->check_in_latitude !== null ? (float) $att->check_in_latitude : null);
            $lng = $latest?->longitude ?? ($att->check_in_longitude !== null ? (float) $att->check_in_longitude : null);

            return [
                'attendance_id' => $att->id,
                'employee_id' => $emp->id,
                'employee_code' => $emp->employee_code,
                'name' => $emp->full_name ?? 'Employee',
                'photo_url' => $emp->photo_url,
                'department_id' => $emp->department_id,
                'department' => $emp->department?->name ?? 'General',
                'position' => $emp->position?->name ?? 'Staff',
                'branch' => $emp->branch?->name,
                'employment_type' => $emp->employment_type,
                'attendance_status' => $isActiveShift ? 'working' : 'checked_out',
                'gps_status' => $gpsStatus,
                'check_in_at' => $att->check_in_at?->toIso8601String(),
                'check_out_at' => $att->check_out_at?->toIso8601String(),
                'check_in_address' => $att->check_in_address,
                'tracking_started_at' => ($att->tracking_started_at ?? $att->check_in_at)?->toIso8601String(),
                'tracking_stopped_at' => $att->tracking_stopped_at?->toIso8601String(),
                'check_in_latitude' => $att->check_in_latitude !== null ? (float) $att->check_in_latitude : null,
                'check_in_longitude' => $att->check_in_longitude !== null ? (float) $att->check_in_longitude : null,
                'latitude' => $lat,
                'longitude' => $lng,
                'accuracy' => $latest?->accuracy,
                'last_updated_at' => ($latest?->recorded_at ?? $att->check_in_at)?->toIso8601String(),
                'points_count' => $logs->count(),
                'route' => $includeRoutes
                    ? $logs->map(fn ($p) => [
                        'id' => $p->id,
                        'latitude' => $p->latitude,
                        'longitude' => $p->longitude,
                        'accuracy' => $p->accuracy,
                        'recorded_at' => $p->recorded_at?->toIso8601String(),
                    ])->values()->all()
                    : [],
            ];
        })->values();

        return response()->json([
            'date' => $date,
            'summary' => [
                'total_working' => $attendancesByEmployee->whereNull('check_out_at')->count(),
                'currently_tracking' => $currentlyTracking,
                'gps_offline' => $gpsOffline,
                'total_today' => $attendancesByEmployee->count(),
            ],
            'employees' => $employees,
            'departments' => Department::query()->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function employees()
    {
        $employees = Employee::query()
            ->with('department:id,name')
            ->where('status', 'active')
            ->orderBy('first_name')
            ->get()
            ->map(fn (Employee $emp) => [
                'id' => $emp->id,
                'employee_code' => $emp->employee_code,
                'name' => $emp->full_name,
                'photo_url' => $emp->photo_url,
                'department_id' => $emp->department_id,
                'department' => $emp->department?->name ?? 'General',
            ]);

        return response()->json([
            'employees' => $employees,
            'departments' => Department::query()->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function history(Request $request, Employee $employee)
    {
        $date = $request->query('date')
            ? Carbon::parse($request->query('date'))->toDateString()
            : now()->setTimezone(config('app.timezone', 'Asia/Phnom_Penh'))->toDateString();

        $attendances = Attendance::query()
            ->where('employee_id', $employee->id)
            ->whereDate('attendance_date', $date)
            ->orderBy('check_in_at')
            ->get();

        $attendanceIds = $attendances->pluck('id')->all();

        $points = EmployeeLocationLog::query()
            ->where('employee_id', $employee->id)
            ->when(
                ! empty($attendanceIds),
                fn ($q) => $q->whereIn('attendance_id', $attendanceIds),
                fn ($q) => $q->whereDate('recorded_at', $date)
            )
            ->orderBy('recorded_at')
            ->get();

        $employee->loadMissing(['department:id,name', 'position:id,name']);

        return response()->json([
            'date' => $date,
            'employee' => [
                'id' => $employee->id,
                'employee_code' => $employee->employee_code,
                'name' => $employee->full_name,
                'photo_url' => $employee->photo_url,
                'department' => $employee->department?->name ?? 'General',
                'position' => $employee->position?->name ?? 'Staff',
            ],
            'attendances' => $attendances->map(fn (Attendance $att) => [
                'id' => $att->id,
                'check_in_at' => $att->check_in_at?->toIso8601String(),
                'check_out_at' => $att->check_out_at?->toIso8601String(),
                'check_in_latitude' => $att->check_in_latitude !== null ? (float) $att->check_in_latitude : null,
                'check_in_longitude' => $att->check_in_longitude !== null ? (float) $att->check_in_longitude : null,
                'check_out_latitude' => $att->check_out_latitude !== null ? (float) $att->check_out_latitude : null,
                'check_out_longitude' => $att->check_out_longitude !== null ? (float) $att->check_out_longitude : null,
            ])->values(),
            'first_location' => $points->first() ? [
                'latitude' => $points->first()->latitude,
                'longitude' => $points->first()->longitude,
                'recorded_at' => $points->first()->recorded_at?->toIso8601String(),
            ] : null,
            'last_location' => $points->last() ? [
                'latitude' => $points->last()->latitude,
                'longitude' => $points->last()->longitude,
                'recorded_at' => $points->last()->recorded_at?->toIso8601String(),
            ] : null,
            'points' => $points->map(fn (EmployeeLocationLog $point) => [
                'id' => $point->id,
                'attendance_id' => $point->attendance_id,
                'latitude' => $point->latitude,
                'longitude' => $point->longitude,
                'accuracy' => $point->accuracy,
                'recorded_at' => $point->recorded_at?->toIso8601String(),
            ])->values(),
        ]);
    }

    private function resolveOwnedAttendance(Employee $employee, ?int $attendanceId, bool $requireOpen): ?Attendance
    {
        $query = Attendance::query()->where('employee_id', $employee->id);

        if ($attendanceId) {
            $query->where('id', $attendanceId);
        } else {
            $query->whereNotNull('check_in_at')->orderByDesc('check_in_at');
        }

        if ($requireOpen) {
            $query->whereNull('check_out_at');
        }

        return $query->first();
    }

    private function storePointIfNotDuplicate(
        int $employeeId,
        int $attendanceId,
        float $latitude,
        float $longitude,
        ?float $accuracy,
        Carbon $recordedAt,
    ): ?EmployeeLocationLog {
        $latest = EmployeeLocationLog::query()
            ->where('attendance_id', $attendanceId)
            ->latest('recorded_at')
            ->first();

        if ($latest) {
            $sameTimestamp = $latest->recorded_at && abs($latest->recorded_at->diffInSeconds($recordedAt, false)) < 10;
            $sameCoords = abs($latest->latitude - $latitude) < 0.00001 && abs($latest->longitude - $longitude) < 0.00001;
            if ($sameTimestamp && $sameCoords) {
                return null;
            }
        }

        return EmployeeLocationLog::create([
            'employee_id' => $employeeId,
            'attendance_id' => $attendanceId,
            'latitude' => $latitude,
            'longitude' => $longitude,
            'accuracy' => $accuracy,
            'recorded_at' => $recordedAt,
        ]);
    }
}
