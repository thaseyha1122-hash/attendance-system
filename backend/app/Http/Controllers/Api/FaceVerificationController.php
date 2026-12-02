<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Services\FaceVerificationService;
use Illuminate\Http\Request;

class FaceVerificationController extends Controller
{
    public function __construct(private FaceVerificationService $faces) {}

    public function profile(Request $request)
    {
        $employee = $this->resolveTargetEmployee($request);

        return response()->json($this->faces->profileSummary($employee));
    }

    public function register(Request $request)
    {
        $data = $request->validate([
            'employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'samples' => ['required', 'array', 'min:2', 'max:5'],
            'samples.*.label' => ['nullable', 'string', 'max:40'],
            'samples.*.model_version' => ['nullable', 'string', 'max:60'],
            'samples.*.embedding' => ['required', 'array', 'min:64', 'max:2048'],
            'samples.*.embedding.*' => ['required', 'numeric'],
        ]);

        $employee = $this->resolveTargetEmployee($request, $data['employee_id'] ?? null);

        return response()->json($this->faces->register($employee, $data['samples'], $request->user()->id));
    }

    public function verify(Request $request)
    {
        $data = $request->validate([
            'action' => ['required', 'in:check_in,check_out'],
            'embedding' => ['required', 'array', 'min:64', 'max:2048'],
            'embedding.*' => ['required', 'numeric'],
            'liveness_score' => ['required', 'numeric', 'min:0', 'max:1'],
            'antispoof_score' => ['required', 'numeric', 'min:0', 'max:1'],
        ]);

        $employee = $request->user()->employee;
        if (! $employee) {
            abort(422, 'Your user account is not linked to an employee profile.');
        }

        return response()->json(
            $this->faces->verify(
                $employee,
                $data['embedding'],
                (float) $data['liveness_score'],
                (float) $data['antispoof_score'],
                $data['action'],
            )
        );
    }

    public function destroy(Request $request)
    {
        $data = $request->validate([
            'employee_id' => ['nullable', 'integer', 'exists:employees,id'],
        ]);

        $employee = $this->resolveTargetEmployee($request, $data['employee_id'] ?? null);

        return response()->json($this->faces->resetProfile($employee, $request->user()->id));
    }

    private function resolveTargetEmployee(Request $request, ?int $requestedEmployeeId = null): Employee
    {
        $user = $request->user();
        $targetId = $requestedEmployeeId ?: (int) $request->query('employee_id', 0);

        if ($targetId && $targetId !== (int) $user->employee_id) {
            if (! $user->hasAnyPermission('employees.update', 'employees.view')) {
                abort(403, 'You are not authorized to access another employee face profile.');
            }

            return Employee::query()->findOrFail($targetId);
        }

        if (! $user->employee) {
            abort(422, 'Your user account is not linked to an employee profile.');
        }

        return $user->employee;
    }
}
