<?php

use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AttendanceReportController;
use App\Http\Controllers\Api\AttendanceRuleController;
use App\Http\Controllers\Api\WorkScheduleController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\FaceVerificationController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\CustomerVisitController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\HotelStayController;
use App\Http\Controllers\Api\MealRecordController;
use App\Http\Controllers\Api\PlaceVisitController;
use App\Http\Controllers\Api\BranchController;
use App\Http\Controllers\Api\BootstrapController;
use App\Http\Controllers\Api\CertificateController;
use App\Http\Controllers\Api\DepartmentController;
use App\Http\Controllers\Api\EmployeeController;
use App\Http\Controllers\Api\IpRestrictionController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PermissionController;
use App\Http\Controllers\Api\PermissionRequestController;
use App\Http\Controllers\Api\EmployeeMonthlyReportController;
use App\Http\Controllers\Api\PayrollSecurityController;
use App\Http\Controllers\Api\PermissionTypeController;
use App\Http\Controllers\Api\PositionController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\RoleController;
use App\Http\Controllers\Api\TrackingController;
use App\Http\Controllers\Api\TelegramDestinationController;
use App\Http\Controllers\Api\TelegramNotificationController;
use App\Http\Controllers\Api\TelegramWebhookController;
use App\Http\Controllers\Api\UserActivityController;
use Illuminate\Support\Facades\Route;

Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::post('/auth/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:5,1');
Route::get('/settings/branding', [SettingsController::class, 'branding']);
Route::get('/certificates/verify/{token}', [CertificateController::class, 'verify']);
Route::post('/telegram/webhook', TelegramWebhookController::class);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/bootstrap', BootstrapController::class);

    Route::post('/profile', [ProfileController::class, 'update'])
        ->middleware('permission:profile.update_own,profile.update_all');
    Route::post('/profile/telegram-connect', [ProfileController::class, 'telegramConnect']);
    Route::get('/profile/telegram-connect-status', [ProfileController::class, 'telegramConnectStatus']);

    // Face Verification
    Route::get('/face/profile', [FaceVerificationController::class, 'profile']);
    Route::post('/face/register', [FaceVerificationController::class, 'register'])->middleware('throttle:10,1');
    Route::post('/face/verify', [FaceVerificationController::class, 'verify'])->middleware('throttle:20,1');
    Route::delete('/face/profile', [FaceVerificationController::class, 'destroy']);

    Route::get('/dashboard', DashboardController::class)
        ->middleware('permission:dashboard.admin,dashboard.employee');

    // Attendance
    Route::get('/attendance', [AttendanceController::class, 'index'])
        ->middleware('permission:attendance.view_all,attendance.view_own');
    Route::get('/attendance/reports/admin', [AttendanceReportController::class, 'admin'])
        ->middleware('permission:reports.attendance.view_all,attendance.view_all');
    Route::get('/attendance/reports/employee', [AttendanceReportController::class, 'employee'])
        ->middleware('permission:reports.attendance.view_own,attendance.view_own,reports.attendance.view_all,attendance.view_all');
    Route::get('/attendance/reports/export', [AttendanceReportController::class, 'export'])
        ->middleware('permission:reports.attendance.export,reports.attendance.view_all,reports.attendance.view_own,attendance.view_all,attendance.view_own');
    Route::get('/attendance/reports/{attendance}', [AttendanceReportController::class, 'show'])
        ->middleware('permission:reports.attendance.view_all,reports.attendance.view_own,attendance.view_all,attendance.view_own');
    Route::get('/attendance/report', [AttendanceReportController::class, 'employee'])
        ->middleware('permission:reports.attendance.view_own,attendance.view_own,reports.attendance.view_all,attendance.view_all');
    Route::get('/attendance/export', [AttendanceReportController::class, 'export'])
        ->middleware('permission:reports.attendance.export,reports.attendance.view_all,reports.attendance.view_own,attendance.view_all,attendance.view_own');
    Route::get('/attendance/today', [AttendanceController::class, 'today'])
        ->middleware('permission:attendance.view_own,attendance.view_all');
    Route::post('/attendance/check-in', [AttendanceController::class, 'checkIn'])
        ->middleware('permission:attendance.check_in');
    Route::post('/attendance/check-out', [AttendanceController::class, 'checkOut'])
        ->middleware('permission:attendance.check_out');
    Route::post('/attendance/manual-edit', [AttendanceController::class, 'createFromEdit'])
        ->middleware('permission:attendance.edit');
    Route::match(['put', 'patch'], '/attendance/{attendance}', [AttendanceController::class, 'edit'])
        ->middleware('permission:attendance.edit');
    Route::patch('/attendance/{attendance}/edit', [AttendanceController::class, 'edit'])
        ->middleware('permission:attendance.edit');

    // Employees
    Route::get('/employee-options', [EmployeeController::class, 'options'])
        ->middleware('permission:employees.view,employees.create,employees.update');
    Route::get('/employees', [EmployeeController::class, 'index'])
        ->middleware('permission:employees.view');
    Route::post('/employees', [EmployeeController::class, 'store'])
        ->middleware('permission:employees.create');
    Route::get('/employees/{employee}', [EmployeeController::class, 'show'])
        ->middleware('permission:employees.view');
    Route::match(['put', 'patch'], '/employees/{employee}', [EmployeeController::class, 'update'])
        ->middleware('permission:employees.update,profile.update_all');
    Route::delete('/employees/{employee}', [EmployeeController::class, 'destroy'])
        ->middleware('permission:employees.delete');

    // Branches
    Route::apiResource('/branches', BranchController::class)
        ->except(['show'])->middleware('permission:departments.manage');

    // Departments & Positions
    Route::apiResource('/departments', DepartmentController::class)
        ->except(['show'])->middleware('permission:departments.manage');
    Route::apiResource('/positions', PositionController::class)
        ->except(['show'])->middleware('permission:positions.manage');

    // Roles & Permissions
    Route::get('/roles/permissions', [RoleController::class, 'permissions'])
        ->middleware('permission:roles.manage,permissions.manage');
    Route::apiResource('/roles', RoleController::class)
        ->except(['show'])->middleware('permission:roles.manage');
    Route::apiResource('/permissions', PermissionController::class)
        ->except(['show'])->middleware('permission:permissions.manage');

    // Customer Visits
    Route::get('/customer-visits/provinces', [CustomerVisitController::class, 'provinces'])
        ->middleware('permission:visits.view,visits.manage,visits.create');
    Route::get('/customer-visits/summary', [CustomerVisitController::class, 'summary'])
        ->middleware('permission:visits.view,visits.manage,visits.create');
    Route::get('/customer-visits', [CustomerVisitController::class, 'index'])
        ->middleware('permission:visits.view,visits.manage,visits.create');
    Route::post('/customer-visits', [CustomerVisitController::class, 'store'])
        ->middleware('permission:visits.create,visits.manage');
    Route::patch('/customer-visits/{customerVisit}', [CustomerVisitController::class, 'update'])
        ->middleware('permission:visits.update,visits.manage,visits.create');
    Route::patch('/customer-visits/{customerVisit}/checkout', [CustomerVisitController::class, 'checkout'])
        ->middleware('permission:visits.update,visits.manage');

    // Live Employee GPS Tracking
    Route::post('/tracking/start', [TrackingController::class, 'start'])->middleware('throttle:60,1');
    Route::post('/tracking/location', [TrackingController::class, 'location'])->middleware('throttle:120,1');
    Route::post('/tracking/stop', [TrackingController::class, 'stop'])->middleware('throttle:60,1');
    Route::get('/tracking/active', [TrackingController::class, 'active'])
        ->middleware('permission:gps.view,gps.live,gps.history,sales.view,sales.manage,attendance.view_all');
    Route::get('/tracking/employees', [TrackingController::class, 'employees'])
        ->middleware('permission:gps.view,gps.live,gps.history,sales.view,sales.manage,attendance.view_all');
    Route::get('/tracking/employees/{employee}/history', [TrackingController::class, 'history'])
        ->middleware('permission:gps.view,gps.live,gps.history,sales.view,sales.manage,attendance.view_all');

    // Place Visits
    Route::get('/place-visits', [PlaceVisitController::class, 'index'])
        ->middleware('permission:visits.view,visits.manage,visits.create');
    Route::post('/place-visits/start', [PlaceVisitController::class, 'start'])
        ->middleware('permission:visits.create,visits.manage');
    Route::match(['post', 'patch'], '/place-visits/{placeVisit}/end', [PlaceVisitController::class, 'end'])
        ->middleware('permission:visits.update,visits.manage,visits.create');
    Route::post('/customer-visits/place/start', [PlaceVisitController::class, 'start'])
        ->middleware('permission:visits.create,visits.manage');
    Route::match(['post', 'patch'], '/customer-visits/{placeVisit}/place/end', [PlaceVisitController::class, 'end'])
        ->middleware('permission:visits.update,visits.manage,visits.create');

    // Meals
    Route::get('/meal-records', [MealRecordController::class, 'index'])
        ->middleware('permission:visits.view,visits.manage,visits.create,reports.view_all,reports.view_own');
    Route::post('/meal-records', [MealRecordController::class, 'store'])
        ->middleware('permission:visits.create,visits.manage');

    // Hotel Stays
    Route::get('/hotel-stays', [HotelStayController::class, 'index'])
        ->middleware('permission:visits.view,visits.manage,visits.create,reports.view_all,reports.view_own');
    Route::post('/hotel-stays/check-in', [HotelStayController::class, 'checkIn'])
        ->middleware('permission:visits.create,visits.manage');
    Route::match(['post', 'patch'], '/hotel-stays/{hotelStay}/check-out', [HotelStayController::class, 'checkOut'])
        ->middleware('permission:visits.update,visits.manage,visits.create');

    // Reports
    Route::get('/reports', [ReportController::class, 'index'])
        ->middleware('permission:reports.view_all,reports.view_own');
    Route::post('/reports', [ReportController::class, 'store'])
        ->middleware('permission:reports.create');
    Route::get('/reports/export', [ReportController::class, 'export'])
        ->middleware('permission:reports.export');

    // Permission Types
    Route::get('/permission-types', [PermissionTypeController::class, 'index'])
        ->middleware('permission:settings.manage,requests.create,requests.view_own,requests.view_all');
    Route::get('/permission-types/options', [PermissionTypeController::class, 'options'])
        ->middleware('permission:settings.manage');
    Route::apiResource('/permission-types', PermissionTypeController::class)
        ->except(['index', 'show'])
        ->middleware('permission:settings.manage');

    // Employee Monthly Report
    Route::get('/employee-monthly-report', [EmployeeMonthlyReportController::class, 'index'])
        ->middleware('permission:employee_report.view_all,employee_report.view_own');
    Route::get('/employee-monthly-report/export', [EmployeeMonthlyReportController::class, 'export'])
        ->middleware('permission:employee_report.view_all,employee_report.view_own,employee_report.export');
    Route::get('/employee-monthly-report/export-excel', [EmployeeMonthlyReportController::class, 'exportExcel'])
        ->middleware('permission:employee_report.view_all,employee_report.view_own,employee_report.export');
    Route::get('/employee-monthly-report/payroll-security', [PayrollSecurityController::class, 'status'])
        ->middleware('permission:payroll.view_all,payroll.view_own,payroll.create,payroll.update,employee_report.view_all,employee_report.view_own,settings.manage,settings.security');
    Route::post('/employee-monthly-report/payroll-security/unlock', [PayrollSecurityController::class, 'unlock'])
        ->middleware('permission:payroll.view_all,payroll.view_own,payroll.create,payroll.update,employee_report.view_all,employee_report.view_own');
    Route::put('/employee-monthly-report/payroll-security', [PayrollSecurityController::class, 'update'])
        ->middleware('permission:settings.manage,settings.security');
    Route::post('/employee-monthly-report/payroll-security/test-telegram', [PayrollSecurityController::class, 'testTelegram'])
        ->middleware('permission:settings.manage,settings.security');
    Route::get('/employee-monthly-report/payroll-history', [EmployeeMonthlyReportController::class, 'payrollHistory'])
        ->middleware('permission:payroll.view_all,payroll.view_own,payroll.create,payroll.update,employee_report.view_all,employee_report.view_own');
    Route::post('/employee-monthly-report/payroll-history', [EmployeeMonthlyReportController::class, 'savePayrollHistory'])
        ->middleware('permission:payroll.create,payroll.update');

    // Permission Requests
    Route::get('/permission-requests/replacements', [PermissionRequestController::class, 'replacements'])
        ->middleware('permission:requests.create,requests.view_all');
    Route::get('/permission-requests', [PermissionRequestController::class, 'index'])
        ->middleware('permission:requests.view_all,requests.view_own');
    Route::post('/permission-requests', [PermissionRequestController::class, 'store'])
        ->middleware('permission:requests.create');
    Route::match(['put', 'patch'], '/permission-requests/{permissionRequest}', [PermissionRequestController::class, 'update'])
        ->middleware('permission:requests.create,requests.view_all');
    Route::patch('/permission-requests/{permissionRequest}/status', [PermissionRequestController::class, 'updateStatus'])
        ->middleware('permission:requests.approve');
    Route::post('/permission-requests/{permissionRequest}/cancel', [PermissionRequestController::class, 'cancel'])
        ->middleware('permission:requests.create,requests.view_all');
    Route::delete('/permission-requests/{permissionRequest}', [PermissionRequestController::class, 'destroy'])
        ->middleware('permission:requests.create,requests.view_all');

    // Notifications
    Route::get('/notifications', [NotificationController::class, 'index'])
        ->middleware('permission:notifications.view,notifications.manage');
    Route::post('/notifications', [NotificationController::class, 'store'])
        ->middleware('permission:notifications.manage');
    Route::patch('/notifications/{notification}/read', [NotificationController::class, 'markRead'])
        ->middleware('permission:notifications.view,notifications.manage');

    // Attendance Rules
    Route::get('/attendance-rules', [AttendanceRuleController::class, 'index'])
        ->middleware('permission:settings.manage,settings.view');
    Route::put('/attendance-rules', [AttendanceRuleController::class, 'update'])
        ->middleware('permission:settings.manage');

    // Late Rules
    Route::get('/late-rules', [\App\Http\Controllers\Api\LateRuleController::class, 'index'])
        ->middleware('permission:settings.manage,settings.view');
    Route::put('/late-rules', [\App\Http\Controllers\Api\LateRuleController::class, 'update'])
        ->middleware('permission:settings.manage');
    Route::apiResource('/late-deduction-rules', \App\Http\Controllers\Api\LateDeductionRuleController::class)
        ->except(['show'])
        ->middleware('permission:settings.manage');

    // Bonus Rules
    Route::get('/bonus-rules', [\App\Http\Controllers\Api\BonusRuleController::class, 'index'])
        ->middleware('permission:settings.manage,settings.view');
    Route::put('/bonus-rules/settings', [\App\Http\Controllers\Api\BonusRuleController::class, 'updateSettings'])
        ->middleware('permission:settings.manage');
    Route::post('/bonus-rules/rules', [\App\Http\Controllers\Api\BonusRuleController::class, 'storeRule'])
        ->middleware('permission:settings.manage');
    Route::put('/bonus-rules/rules/{bonusRule}', [\App\Http\Controllers\Api\BonusRuleController::class, 'updateRule'])
        ->middleware('permission:settings.manage');
    Route::delete('/bonus-rules/rules/{bonusRule}', [\App\Http\Controllers\Api\BonusRuleController::class, 'destroyRule'])
        ->middleware('permission:settings.manage');
    Route::post('/employee-bonuses/calculate', [\App\Http\Controllers\Api\EmployeeBonusController::class, 'calculate'])
        ->middleware('permission:settings.manage');
    Route::patch('/employee-bonuses/{employeeBonus}/status', [\App\Http\Controllers\Api\EmployeeBonusController::class, 'updateStatus'])
        ->middleware('permission:settings.manage,requests.approve');

    // Payroll
    Route::get('/payroll', [\App\Http\Controllers\Api\PayrollController::class, 'index'])
        ->middleware('permission:payroll.view_all,payroll.view_own');
    Route::post('/payroll/generate', [\App\Http\Controllers\Api\PayrollController::class, 'generate'])
        ->middleware('permission:payroll.create');
    Route::patch('/payroll/{payroll}/status', [\App\Http\Controllers\Api\PayrollController::class, 'updateStatus'])
        ->middleware('permission:payroll.update,payroll.approve,payroll.pay');
    Route::get('/payroll-items/{payrollItem}', [\App\Http\Controllers\Api\PayrollController::class, 'showItem'])
        ->middleware('permission:payroll.view_all,payroll.view_own');
    Route::get('/payroll-items/{payrollItem}/payslip', [\App\Http\Controllers\Api\PayrollController::class, 'payslip'])
        ->middleware('permission:payroll.view_all,payroll.view_own,payroll.export');
    Route::post('/salary-setups', [\App\Http\Controllers\Api\PayrollController::class, 'storeSalarySetup'])
        ->middleware('permission:payroll.create,payroll.update');
    Route::delete('/salary-setups/{salarySetup}', [\App\Http\Controllers\Api\PayrollController::class, 'destroySalarySetup'])
        ->middleware('permission:payroll.update');
    Route::post('/deduction-rules', [\App\Http\Controllers\Api\PayrollController::class, 'storeDeductionRule'])
        ->middleware('permission:payroll.create,payroll.update');
    Route::put('/deduction-rules/{deductionRule}', [\App\Http\Controllers\Api\PayrollController::class, 'updateDeductionRule'])
        ->middleware('permission:payroll.update');
    Route::delete('/deduction-rules/{deductionRule}', [\App\Http\Controllers\Api\PayrollController::class, 'destroyDeductionRule'])
        ->middleware('permission:payroll.update');
    Route::post('/salary-advances', [\App\Http\Controllers\Api\PayrollController::class, 'storeAdvance'])
        ->middleware('permission:payroll.view_all,payroll.view_own,payroll.create');
    Route::patch('/salary-advances/{salaryAdvance}/status', [\App\Http\Controllers\Api\PayrollController::class, 'updateAdvanceStatus'])
        ->middleware('permission:payroll.approve');

    // Work Schedules
    Route::get('/work-schedules', [WorkScheduleController::class, 'index'])
        ->middleware('permission:settings.manage,settings.view,settings.schedules');
    Route::post('/work-schedules', [WorkScheduleController::class, 'store'])
        ->middleware('permission:settings.manage,settings.schedules');
    Route::put('/work-schedules/{workSchedule}', [WorkScheduleController::class, 'update'])
        ->middleware('permission:settings.manage,settings.schedules');
    Route::delete('/work-schedules/{workSchedule}', [WorkScheduleController::class, 'destroy'])
        ->middleware('permission:settings.manage,settings.schedules');
    Route::post('/work-schedules/assign', [WorkScheduleController::class, 'assign'])
        ->middleware('permission:settings.manage,settings.schedules');
    Route::post('/work-schedules/assign-bulk', [WorkScheduleController::class, 'bulkAssign'])
        ->middleware('permission:settings.manage,settings.schedules');
    Route::put('/work-schedules/assignments/{employeeSchedule}', [WorkScheduleController::class, 'updateAssignment'])
        ->middleware('permission:settings.manage,settings.schedules');
    Route::delete('/work-schedules/assignments/{employeeSchedule}', [WorkScheduleController::class, 'destroyAssignment'])
        ->middleware('permission:settings.manage,settings.schedules');
    Route::get('/work-schedules/assignments', [WorkScheduleController::class, 'assignments'])
        ->middleware('permission:settings.manage,settings.schedules,settings.view');

    // Settings
    Route::get('/settings', [SettingsController::class, 'index'])
        ->middleware('permission:settings.view,settings.security,settings.api,settings.manage,settings.schedules,roles.manage,dashboard.admin,dashboard.employee');
    Route::put('/settings', [SettingsController::class, 'update'])
        ->middleware('permission:settings.security,settings.manage');
    Route::post('/settings/logo', [SettingsController::class, 'uploadLogo'])
        ->middleware('permission:settings.security,settings.manage');
    Route::post('/settings/icon', [SettingsController::class, 'uploadIcon'])
        ->middleware('permission:settings.security,settings.manage');

    // IP Restrictions
    Route::get('/ip-restrictions', [IpRestrictionController::class, 'index'])
        ->middleware('permission:roles.manage');
    Route::post('/ip-restrictions', [IpRestrictionController::class, 'store'])
        ->middleware('permission:roles.manage');
    Route::delete('/ip-restrictions/{ipRestriction}', [IpRestrictionController::class, 'destroy'])
        ->middleware('permission:roles.manage');

    // Telegram
    Route::get('/telegram-notifications', [TelegramNotificationController::class, 'index'])
        ->middleware('permission:notifications.manage,settings.security,settings.manage');
    Route::put('/telegram-notifications/settings', [TelegramNotificationController::class, 'updateSettings'])
        ->middleware('permission:notifications.manage,settings.security,settings.manage');
    Route::put('/telegram-notifications/toggles', [TelegramNotificationController::class, 'updateToggles'])
        ->middleware('permission:notifications.manage,settings.security,settings.manage');
    Route::put('/telegram-notifications/templates/{telegramTemplate}', [TelegramNotificationController::class, 'updateTemplate'])
        ->middleware('permission:notifications.manage,settings.security,settings.manage');
    Route::post('/telegram-notifications/test-connection', [TelegramNotificationController::class, 'testConnection'])
        ->middleware('permission:notifications.manage,settings.security,settings.manage');
    Route::post('/telegram-notifications/test', [TelegramNotificationController::class, 'test'])
        ->middleware('permission:notifications.manage,settings.security,settings.manage');
    Route::post('/telegram-notifications/test-chat', [TelegramNotificationController::class, 'testChat'])
        ->middleware('permission:notifications.manage,settings.security,settings.manage');
    Route::post('/telegram-notifications/test-login-alert', [TelegramNotificationController::class, 'testLoginAlert'])
        ->middleware('permission:notifications.manage,settings.security,settings.manage');

    Route::apiResource('/telegram-destinations', TelegramDestinationController::class)
        ->except(['show'])->middleware('permission:notifications.manage,settings.security');
    Route::get('/telegram-destinations/events', [TelegramDestinationController::class, 'events'])
        ->middleware('permission:notifications.manage,settings.security');
    Route::post('/telegram-destinations/{telegramDestination}/test', [TelegramDestinationController::class, 'test'])
        ->middleware('permission:notifications.manage,settings.security');
    Route::get('/telegram-destinations/verify-bot', [TelegramDestinationController::class, 'verifyBot'])
        ->middleware('permission:notifications.manage,settings.security');
    Route::get('/telegram-destinations/token-status', [TelegramDestinationController::class, 'getTokenStatus'])
        ->middleware('permission:notifications.manage,settings.security');
    Route::post('/telegram-destinations/save-token', [TelegramDestinationController::class, 'saveToken'])
        ->middleware('permission:notifications.manage,settings.security');

    // Super Admin Exclusive - User Activity Audit Logs
    Route::middleware('role:super_admin')->group(function () {
        Route::get('/user-activities/summary', [UserActivityController::class, 'summary']);
        Route::get('/user-activities/export', [UserActivityController::class, 'export']);
        Route::get('/user-activities', [UserActivityController::class, 'index']);
        Route::get('/user-activities/{id}', [UserActivityController::class, 'show']);
    });

    // Employee Certificates & Recognition
    Route::get('/certificates/templates', [CertificateController::class, 'templates'])
        ->middleware('permission:certificates.view_all,certificates.manage,certificates.approve');
    Route::post('/certificates/templates', [CertificateController::class, 'storeTemplate'])
        ->middleware('permission:certificates.manage');
    Route::put('/certificates/templates/{template}', [CertificateController::class, 'updateTemplate'])
        ->middleware('permission:certificates.manage');
    Route::post('/certificates/templates/{template}/duplicate', [CertificateController::class, 'duplicateTemplate'])
        ->middleware('permission:certificates.manage');
    Route::delete('/certificates/templates/{template}', [CertificateController::class, 'destroyTemplate'])
        ->middleware('permission:certificates.manage');
    Route::post('/certificates/assets', [CertificateController::class, 'uploadAsset'])
        ->middleware('permission:certificates.manage');

    Route::get('/certificates/my', [CertificateController::class, 'myCertificates'])
        ->middleware('permission:certificates.view_own,certificates.view_all,certificates.manage');
    Route::get('/certificates', [CertificateController::class, 'index'])
        ->middleware('permission:certificates.view_all,certificates.manage,certificates.approve');
    Route::post('/certificates/issue', [CertificateController::class, 'issue'])
        ->middleware('permission:certificates.manage');
    Route::get('/certificates/{certificate}', [CertificateController::class, 'show'])
        ->middleware('permission:certificates.view_own,certificates.view_all,certificates.manage,certificates.approve');
    Route::post('/certificates/{certificate}/approve', [CertificateController::class, 'approve'])
        ->middleware('permission:certificates.approve');
    Route::post('/certificates/{certificate}/reject', [CertificateController::class, 'reject'])
        ->middleware('permission:certificates.approve');
    Route::post('/certificates/{certificate}/reissue', [CertificateController::class, 'reissue'])
        ->middleware('permission:certificates.manage');
    Route::post('/certificates/{certificate}/revoke', [CertificateController::class, 'revoke'])
        ->middleware('permission:certificates.revoke');
    Route::post('/certificates/{certificate}/pdf', [CertificateController::class, 'storePdf'])
        ->middleware('permission:certificates.manage,certificates.view_own,certificates.view_all');
});
