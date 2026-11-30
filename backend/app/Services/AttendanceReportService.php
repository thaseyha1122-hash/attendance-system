<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\Employee;
use App\Models\PermissionRequest;
use App\Services\ImageUploadService;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class AttendanceReportService
{
    /** @var array<int, Collection<int, PermissionRequest>> */
    private array $approvedRequestsByEmployee = [];

    public function gpsStatus(Attendance $row): string
    {
        $in = $row->check_in_latitude !== null && $row->check_in_longitude !== null;
        $out = $row->check_out_latitude !== null && $row->check_out_longitude !== null;

        if ($in && $out) {
            return 'verified';
        }
        if ($in || $out) {
            return 'partial';
        }

        return 'unverified';
    }

    public function displayStatus(Attendance $row): string
    {
        if ($row->check_in_at && ! $row->check_out_at && $row->status !== 'absent') {
            return 'missing_checkout';
        }

        if (($row->status ?? null) === 'late' || (int) ($row->late_minutes ?? 0) > 0) {
            return 'late';
        }

        $requestStatus = $this->approvedRequestStatus($row);
        if ($requestStatus) {
            return $requestStatus;
        }

        return $row->status ?? 'present';
    }

    private function approvedRequestStatus(Attendance $row): ?string
    {
        if (! $row->employee_id || ! $row->attendance_date) {
            return null;
        }

        $employeeId = (int) $row->employee_id;
        if (! array_key_exists($employeeId, $this->approvedRequestsByEmployee)) {
            $this->approvedRequestsByEmployee[$employeeId] = PermissionRequest::query()
                ->where('employee_id', $employeeId)
                ->where('status', 'approved')
                ->whereIn('type', ['Early Check Out', 'Day Off', 'Missing Check In', 'Missing Check Out', 'Missing Attendance', 'Personal Leave'])
                ->orderByRaw("FIELD(type, 'Early Check Out', 'Day Off', 'Missing Check In', 'Missing Check Out', 'Missing Attendance', 'Personal Leave')")
                ->get();
        }

        $date = $row->attendance_date->toDateString();
        $request = $this->approvedRequestsByEmployee[$employeeId]->first(function (PermissionRequest $req) use ($date) {
            $start = $req->request_date?->toDateString();
            $end = $req->request_date_end?->toDateString() ?: $start;

            return $start && $date >= $start && $date <= $end;
        });

        if ($request && in_array($request->type, ['Day Off', 'Personal Leave'], true) && $request->day_part === 'Half Day') {
            return 'half_day';
        }

        return match ($request?->type) {
            'Early Check Out' => 'early_checkout',
            'Day Off' => 'day_off',
            'Missing Check In' => 'missing_checkin',
            'Missing Check Out' => 'missing_checkout',
            'Missing Attendance' => 'missing_checkin',
            'Personal Leave' => 'personal_request',
            default => null,
        };
    }

    public function locationLabel(Attendance $row): string
    {
        return $row->check_in_address
            ?: $row->check_out_address
            ?: ($row->check_in_latitude !== null
                ? round((float) $row->check_in_latitude, 5).', '.round((float) $row->check_in_longitude, 5)
                : '—');
    }

    public function buildTimeline(Attendance $row): array
    {
        $events = [];

        if ($row->check_in_at) {
            $lateNote = $row->late_minutes > 0
                ? 'Late by '.$row->late_minutes.' min'
                : null;
            $events[] = [
                'key' => 'check_in',
                'label' => $row->type === 'outdoor' ? 'Outdoor Check In' : 'Morning Check In',
                'time' => $row->check_in_at->format('h:i A'),
                'iso' => $row->check_in_at->toIso8601String(),
                'tone' => $row->late_minutes > 0 ? 'orange' : 'green',
                'note' => $lateNote,
            ];
        }

        if ($row->check_out_at) {
            $events[] = [
                'key' => 'check_out',
                'label' => $row->type === 'outdoor' ? 'Outdoor Check Out' : 'Work Check Out',
                'time' => $row->check_out_at->format('h:i A'),
                'iso' => $row->check_out_at->toIso8601String(),
                'tone' => 'green',
                'note' => null,
            ];
        } elseif ($row->check_in_at && $row->status !== 'absent') {
            $events[] = [
                'key' => 'missing_out',
                'label' => 'Check Out',
                'time' => '—',
                'iso' => null,
                'tone' => 'red',
                'note' => 'Missing check out',
            ];
        }

        return $events;
    }

    public function formatRecord(Attendance $row): array
    {
        $employee = $row->employee;
        $displayStatus = $this->displayStatus($row);
        $imageService = app(ImageUploadService::class);
        $checkInPhotoUrl = $row->check_in_photo_path ? $imageService->url($row->check_in_photo_path) : null;
        $checkOutPhotoUrl = $row->check_out_photo_path ? $imageService->url($row->check_out_photo_path) : null;

        return [
            'id' => $row->id,
            'employee_id' => $row->employee_id,
            'employee_code' => $employee?->employee_code,
            'employee_name' => $employee ? trim("{$employee->first_name} {$employee->last_name}") : '—',
            'department' => $employee?->department?->name,
            'department_id' => $employee?->department_id,
            'branch' => $employee?->branch?->name ?? $row->branch?->name,
            'branch_id' => $employee?->branch_id ?? $row->branch_id,
            'position' => $employee?->position?->name,
            'attendance_date' => $row->attendance_date?->toDateString(),
            'check_in' => $row->check_in_at?->format('H:i'),
            'check_out' => $row->check_out_at?->format('H:i'),
            'check_in_at' => $row->check_in_at?->toIso8601String(),
            'check_out_at' => $row->check_out_at?->toIso8601String(),
            'work_minutes' => $row->work_minutes,
            'late_minutes' => $row->late_minutes,
            'deduction_amount' => $row->deduction_amount,
            'deduction_reason' => $row->deduction_reason,
            'status' => $row->status,
            'display_status' => $displayStatus,
            'type' => $row->type,
            'gps_status' => $this->gpsStatus($row),
            'location' => $this->locationLabel($row),
            'check_in_address' => $row->check_in_address,
            'check_out_address' => $row->check_out_address,
            'photo_url' => $checkInPhotoUrl,
            'check_in_photo_url' => $checkInPhotoUrl,
            'check_out_photo_url' => $checkOutPhotoUrl,
            'check_in_latitude' => $row->check_in_latitude,
            'check_in_longitude' => $row->check_in_longitude,
            'check_out_latitude' => $row->check_out_latitude,
            'check_out_longitude' => $row->check_out_longitude,
            'notes' => $row->notes,
            'timeline' => $this->buildTimeline($row),
            'employee' => $employee,
            'branch' => $row->branch,
        ];
    }

    public function summaryForCollection(Collection $records): array
    {
        $displayStatuses = $records->map(fn ($row) => $this->displayStatus($row));
        $present = $displayStatuses->filter(fn ($status) => $status === 'present')->count();
        $late = $displayStatuses->filter(fn ($status) => $status === 'late')->count();
        $absent = $displayStatuses->filter(fn ($status) => $status === 'absent')->count();
        $earlyCheckout = $displayStatuses->filter(fn ($status) => $status === 'early_checkout')->count();
        $dayOff = $displayStatuses->filter(fn ($status) => $status === 'day_off')->count();
        $personalRequest = $displayStatuses
            ->filter(fn ($status) => in_array($status, ['personal_request', 'on_leave', 'leave'], true))
            ->count();
        $halfDay = $displayStatuses->filter(fn ($status) => $status === 'half_day')->count();
        $missingCheckin = $displayStatuses
            ->filter(fn ($status) => in_array($status, ['missing_checkin', 'missing_attendance'], true))
            ->count();
        $missingCheckout = $displayStatuses
            ->filter(fn ($status) => $status === 'missing_checkout')
            ->count();
        $outdoor = $records->where('type', 'outdoor')->count();
        $totalWork = (int) $records->sum('work_minutes');
        $overtimeMinutes = max(0, $totalWork - ($records->count() * 8 * 60));

        return [
            'total_records' => $records->count(),
            'present' => $present,
            'late' => $late,
            'absent' => $absent,
            'early_checkout' => $earlyCheckout,
            'day_off' => $dayOff,
            'personal_request' => $personalRequest,
            'on_leave' => $personalRequest,
            'half_day' => $halfDay,
            'missing_checkin' => $missingCheckin,
            'missing_checkout' => $missingCheckout,
            'missing_attendance' => $missingCheckin,
            'outdoor' => $outdoor,
            'total_work_minutes' => $totalWork,
            'total_late_minutes' => (int) $records->sum('late_minutes'),
            'total_deduction' => round((float) $records->sum('deduction_amount'), 2),
            'overtime_minutes' => $overtimeMinutes,
            'bonus_eligible' => $absent === 0 && $late === 0 && $present > 0,
        ];
    }

    /**
     * Build employee report records and summary including scheduled/approved day-off and absent days.
     */
    public function employeeReportWithDayOffAndAbsent(
        Collection $records,
        ?Employee $employee,
        array $filters,
        WorkScheduleService $workSchedules,
    ): array {
        $summary = $this->summaryForCollection($records);
        $formattedByDate = [];
        foreach ($records as $row) {
            $dateKey = $row->attendance_date?->toDateString();
            if ($dateKey) {
                $formattedByDate[$dateKey] = $this->formatRecord($row);
            }
        }

        $statusFilter = $filters['status'] ?? null;
        $canSynthesize = $employee
            && empty($filters['type'])
            && empty($filters['gps_status'])
            && (empty($statusFilter) || in_array($statusFilter, ['day_off', 'absent', 'personal_request'], true));

        if (! $canSynthesize) {
            return [
                'summary' => $summary,
                'records' => array_values($formattedByDate),
            ];
        }

        $fromRaw = $filters['from'] ?? $filters['date'] ?? now()->startOfMonth()->toDateString();
        $toRaw = $filters['to'] ?? $filters['date'] ?? now()->toDateString();

        $from = Carbon::parse($fromRaw)->startOfDay();
        $to = Carbon::parse($toRaw)->startOfDay();
        $today = Carbon::today();
        if ($to->gt($today)) {
            $to = $today;
        }
        if ($employee->hire_date && Carbon::parse($employee->hire_date)->startOfDay()->gt($from)) {
            $from = Carbon::parse($employee->hire_date)->startOfDay();
        }
        if ($from->diffInDays($to) > 366) {
            $from = $to->copy()->subDays(365);
        }

        if ($from->gt($to)) {
            return [
                'summary' => $summary,
                'records' => array_values($formattedByDate),
            ];
        }

        $approvedRequests = PermissionRequest::query()
            ->where('employee_id', $employee->id)
            ->where('status', 'approved')
            ->whereIn('type', ['Day Off', 'Personal Leave'])
            ->whereDate('request_date', '<=', $to->toDateString())
            ->where(function ($q) use ($from) {
                $q->whereDate('request_date_end', '>=', $from->toDateString())
                    ->orWhereNull('request_date_end');
            })
            ->get();

        $schedule = $workSchedules->scheduleForEmployee($employee->id);
        $allDates = [];
        $extraDayOff = 0;
        $extraAbsent = 0;
        $extraLeave = 0;

        for ($cursor = $to->copy(); $cursor->gte($from); $cursor->subDay()) {
            $dateStr = $cursor->toDateString();
            if (isset($formattedByDate[$dateStr])) {
                $allDates[] = $formattedByDate[$dateStr];
                continue;
            }

            $matchedRequest = $approvedRequests->first(function (PermissionRequest $req) use ($dateStr) {
                $start = $req->request_date?->toDateString();
                $end = $req->request_date_end?->toDateString() ?: $start;

                return $start && $dateStr >= $start && $dateStr <= $end;
            });

            if ($matchedRequest?->type === 'Day Off') {
                $dayStatus = 'day_off';
                $extraDayOff++;
            } elseif ($matchedRequest?->type === 'Personal Leave') {
                $dayStatus = 'personal_request';
                $extraLeave++;
            } else {
                $dayInfo = $workSchedules->dayInfoForDate($schedule, $cursor);
                if (! ($dayInfo['is_working_day'] ?? true)) {
                    $dayStatus = 'day_off';
                    $extraDayOff++;
                } else {
                    $dayStatus = 'absent';
                    $extraAbsent++;
                }
            }

            if ($statusFilter && $statusFilter !== $dayStatus) {
                continue;
            }

            $allDates[] = [
                'id' => "virtual-{$dayStatus}-{$dateStr}",
                'employee_id' => $employee->id,
                'employee_code' => $employee->employee_code,
                'employee_name' => trim("{$employee->first_name} {$employee->last_name}"),
                'department' => $employee->department?->name,
                'department_id' => $employee->department_id,
                'branch' => $employee->branch?->name,
                'branch_id' => $employee->branch_id,
                'position' => $employee->position?->name,
                'attendance_date' => $dateStr,
                'check_in' => null,
                'check_out' => null,
                'check_in_at' => null,
                'check_out_at' => null,
                'work_minutes' => 0,
                'late_minutes' => 0,
                'deduction_amount' => 0,
                'deduction_reason' => null,
                'status' => $dayStatus,
                'display_status' => $dayStatus,
                'type' => null,
                'gps_status' => 'unverified',
                'location' => null,
                'check_in_address' => null,
                'check_out_address' => null,
                'photo_url' => null,
                'check_in_photo_url' => null,
                'check_out_photo_url' => null,
                'check_in_latitude' => null,
                'check_in_longitude' => null,
                'check_out_latitude' => null,
                'check_out_longitude' => null,
                'notes' => $dayStatus === 'day_off' ? 'Scheduled day off' : ($dayStatus === 'personal_request' ? 'Approved leave' : 'No attendance recorded'),
                'timeline' => [],
                'employee' => $employee,
            ];
        }

        $summary['day_off'] = ($summary['day_off'] ?? 0) + $extraDayOff;
        $summary['absent'] = ($summary['absent'] ?? 0) + $extraAbsent;
        $summary['personal_request'] = ($summary['personal_request'] ?? 0) + $extraLeave;
        $summary['on_leave'] = $summary['personal_request'];
        $summary['total_records'] = count($allDates);
        $summary['bonus_eligible'] = $summary['absent'] === 0 && ($summary['late'] ?? 0) === 0 && ($summary['present'] ?? 0) > 0;

        return [
            'summary' => $summary,
            'records' => $allDates,
        ];
    }

    public function todayStats(): array
    {
        $today = Carbon::today()->toDateString();
        $rows = Attendance::with(['employee'])
            ->whereDate('attendance_date', $today)
            ->get();

        $total = max(1, $rows->count());
        $summary = $this->summaryForCollection($rows);

        return [
            'present_today' => $summary['present'] + $summary['late'],
            'late_today' => $summary['late'],
            'absent_today' => $summary['absent'],
            'missing_checkout' => $summary['missing_checkout'],
            'outdoor_today' => $summary['outdoor'],
            'total_working_hours' => $this->formatMinutes($summary['total_work_minutes']),
            'present_pct' => round((($summary['present'] + $summary['late']) / $total) * 100, 1),
            'late_pct' => round(($summary['late'] / $total) * 100, 1),
            'absent_pct' => round(($summary['absent'] / $total) * 100, 1),
        ];
    }

    public function formatMinutes(int $minutes): string
    {
        $h = intdiv($minutes, 60);
        $m = $minutes % 60;

        return sprintf('%dh %02dm', $h, $m);
    }
}
