<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CertificateApproval;
use App\Models\CertificateTemplate;
use App\Models\Employee;
use App\Models\IssuedCertificate;
use App\Services\CertificateService;
use App\Services\ImageUploadService;
use Database\Seeders\CertificateTemplateSeeder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class CertificateController extends Controller
{
    public function __construct(
        private readonly CertificateService $service,
        private readonly ImageUploadService $uploads,
    ) {}

    public function templates()
    {
        if (CertificateTemplate::query()->count() === 0) {
            (new CertificateTemplateSeeder())->run();
        }

        return CertificateTemplate::query()
            ->where('is_active', true)
            ->orderByDesc('is_system')
            ->orderBy('name')
            ->get();
    }

    public function storeTemplate(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'category' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:1000'],
            'orientation' => ['required', 'in:landscape,portrait'],
            'paper_size' => ['nullable', 'in:A4'],
            'config' => ['required', 'array'],
        ]);

        $slug = Str::slug($data['name']).'-'.Str::lower(Str::random(5));

        $template = CertificateTemplate::create([
            'name' => $data['name'],
            'slug' => $slug,
            'category' => $data['category'],
            'description' => $data['description'] ?? null,
            'orientation' => $data['orientation'],
            'paper_size' => $data['paper_size'] ?? 'A4',
            'config' => $data['config'],
            'is_system' => false,
            'is_active' => true,
            'created_by' => $request->user()->id,
        ]);

        $this->service->log(null, $template->id, $request->user()->id, 'template_created', ['name' => $template->name]);

        return response()->json($template, 201);
    }

    public function updateTemplate(Request $request, CertificateTemplate $template)
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:160'],
            'category' => ['sometimes', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:1000'],
            'orientation' => ['sometimes', 'in:landscape,portrait'],
            'config' => ['sometimes', 'array'],
        ]);

        $template->update($data);
        $this->service->log(null, $template->id, $request->user()->id, 'template_updated', ['name' => $template->name]);

        return $template->fresh();
    }

    public function duplicateTemplate(Request $request, CertificateTemplate $template)
    {
        $copy = CertificateTemplate::create([
            'name' => $template->name.' (Copy)',
            'slug' => Str::slug($template->name).'-copy-'.Str::lower(Str::random(5)),
            'category' => $template->category,
            'description' => $template->description,
            'orientation' => $template->orientation,
            'paper_size' => $template->paper_size,
            'config' => $template->config,
            'is_system' => false,
            'is_active' => true,
            'created_by' => $request->user()->id,
        ]);

        $this->service->log(null, $copy->id, $request->user()->id, 'template_duplicated', ['source_id' => $template->id]);

        return response()->json($copy, 201);
    }

    public function destroyTemplate(Request $request, CertificateTemplate $template)
    {
        if ($template->is_system) {
            return response()->json(['message' => 'System templates cannot be deleted. Duplicate it to customize.'], 422);
        }

        $template->update(['is_active' => false]);
        $this->service->log(null, $template->id, $request->user()->id, 'template_deleted', ['name' => $template->name]);

        return response()->json(['message' => 'Template removed.']);
    }

    public function uploadAsset(Request $request)
    {
        $request->validate([
            'file' => ['required', 'image', 'max:5120'],
            'kind' => ['nullable', 'in:logo,signature,background'],
        ]);

        $kind = $request->input('kind', 'assets');
        $path = $this->uploads->store($request->file('file'), "certificates/{$kind}");

        return response()->json([
            'path' => $path,
            'url' => $this->uploads->url($path),
        ]);
    }

    public function index(Request $request)
    {
        $query = IssuedCertificate::query()
            ->with(['employee.department', 'employee.position', 'template:id,name,category,orientation', 'issuer:id,name', 'approver:id,name'])
            ->latest('id');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('certificate_code', 'like', "%{$search}%")
                    ->orWhere('title', 'like', "%{$search}%")
                    ->orWhereHas('employee', function ($eq) use ($search) {
                        $eq->where('first_name', 'like', "%{$search}%")
                            ->orWhere('last_name', 'like', "%{$search}%")
                            ->orWhere('employee_code', 'like', "%{$search}%");
                    });
            });
        }

        if ($templateId = $request->query('template_id')) {
            $query->where('template_id', $templateId);
        }

        if ($departmentId = $request->query('department_id')) {
            $query->whereHas('employee', fn ($eq) => $eq->where('department_id', $departmentId));
        }

        if ($issueDate = $request->query('issue_date')) {
            $query->whereDate('issue_date', $issueDate);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        return $query->limit(200)->get()->map(fn (IssuedCertificate $cert) => $this->appendPdfUrl($cert));
    }

    public function myCertificates(Request $request)
    {
        $employee = $request->user()->employee;
        if (! $employee) {
            return [];
        }

        return IssuedCertificate::query()
            ->with(['template:id,name,category,orientation', 'employee.department', 'employee.position'])
            ->where('employee_id', $employee->id)
            ->where('status', 'issued')
            ->latest('issue_date')
            ->latest('id')
            ->get()
            ->map(fn (IssuedCertificate $cert) => $this->appendPdfUrl($cert));
    }

    public function show(Request $request, IssuedCertificate $certificate)
    {
        $user = $request->user();
        $canViewAll = $user->hasPermission('certificates.view_all') || $user->hasPermission('certificates.manage');
        $isOwn = $user->employee && (int) $user->employee->id === (int) $certificate->employee_id;

        if (! $canViewAll && ! ($isOwn && $certificate->status === 'issued')) {
            abort(403, 'You do not have permission to view this certificate.');
        }

        $certificate->load([
            'employee.department',
            'employee.position',
            'template',
            'issuer:id,name',
            'approver:id,name',
            'revoker:id,name',
            'approvals.actor:id,name',
            'auditLogs.actor:id,name',
        ]);

        return $this->appendPdfUrl($certificate);
    }

    public function issue(Request $request)
    {
        $data = $request->validate([
            'template_id' => ['required', 'integer', 'exists:certificate_templates,id'],
            'employee_ids' => ['required', 'array', 'min:1'],
            'employee_ids.*' => ['integer', 'exists:employees,id'],
            'title' => ['required', 'string', 'max:200'],
            'award_period' => ['nullable', 'string', 'max:120'],
            'issue_date' => ['required', 'date'],
            'description' => ['nullable', 'string', 'max:2000'],
            'achievement_details' => ['nullable', 'string', 'max:1000'],
            'approved_by_name' => ['nullable', 'string', 'max:160'],
            'approved_by_position' => ['nullable', 'string', 'max:160'],
            'status' => ['nullable', 'in:draft,pending_approval,issued'],
            'requires_approval' => ['nullable', 'boolean'],
            'config_override' => ['nullable', 'array'],
        ]);

        $template = CertificateTemplate::query()->findOrFail($data['template_id']);
        $baseConfig = array_merge($template->config ?? [], $data['config_override'] ?? []);
        $baseConfig['orientation'] = $data['config_override']['orientation'] ?? $template->orientation;

        $requiresApproval = (bool) ($data['requires_approval'] ?? false);
        $status = $data['status'] ?? ($requiresApproval ? 'pending_approval' : 'issued');
        if ($status === 'issued' && $requiresApproval && ! $request->user()->hasPermission('certificates.approve')) {
            $status = 'pending_approval';
        }

        $employees = Employee::query()->with(['department', 'position'])->whereIn('id', $data['employee_ids'])->get();
        $created = [];

        foreach ($employees as $employee) {
            $code = $this->service->nextCertificateCode();
            $token = $this->service->newVerificationToken();
            $snapshot = $this->service->buildSnapshot($baseConfig, $employee, $data, $code, $token);

            $cert = IssuedCertificate::create([
                'certificate_code' => $code,
                'verification_token' => $token,
                'template_id' => $template->id,
                'employee_id' => $employee->id,
                'status' => $status,
                'title' => $data['title'],
                'award_period' => $data['award_period'] ?? null,
                'issue_date' => $data['issue_date'],
                'description' => $snapshot['config']['award_description'] ?? ($data['description'] ?? null),
                'achievement_details' => $snapshot['config']['achievement_details'] ?? ($data['achievement_details'] ?? null),
                'approved_by_name' => $snapshot['config']['approved_by_name'] ?? null,
                'approved_by_position' => $snapshot['config']['approved_by_position'] ?? null,
                'snapshot' => $snapshot,
                'requires_approval' => $requiresApproval,
                'issued_by' => $request->user()->id,
                'approved_by_user_id' => $status === 'issued' ? $request->user()->id : null,
                'approved_at' => $status === 'issued' ? now() : null,
            ]);

            if ($status === 'pending_approval') {
                CertificateApproval::create([
                    'issued_certificate_id' => $cert->id,
                    'action' => 'submitted',
                    'actor_id' => $request->user()->id,
                    'notes' => 'Submitted for approval.',
                ]);
            }

            $this->service->log($cert->id, $template->id, $request->user()->id, "certificate_{$status}", [
                'employee_id' => $employee->id,
                'certificate_code' => $code,
            ]);

            $created[] = $this->appendPdfUrl($cert->load(['employee.department', 'employee.position', 'template:id,name,category,orientation']));
        }

        return response()->json($created, 201);
    }

    public function approve(Request $request, IssuedCertificate $certificate)
    {
        if ($certificate->status === 'revoked') {
            return response()->json(['message' => 'Revoked certificates cannot be approved.'], 422);
        }

        $data = $request->validate([
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $certificate->update([
            'status' => 'issued',
            'approved_by_user_id' => $request->user()->id,
            'approved_at' => now(),
        ]);

        CertificateApproval::create([
            'issued_certificate_id' => $certificate->id,
            'action' => 'approved',
            'actor_id' => $request->user()->id,
            'notes' => $data['notes'] ?? 'Approved and issued.',
        ]);

        $this->service->log($certificate->id, $certificate->template_id, $request->user()->id, 'certificate_approved');

        return $this->appendPdfUrl($certificate->fresh(['employee.department', 'employee.position', 'template']));
    }

    public function reject(Request $request, IssuedCertificate $certificate)
    {
        $data = $request->validate([
            'notes' => ['required', 'string', 'max:500'],
        ]);

        $certificate->update([
            'status' => 'draft',
        ]);

        CertificateApproval::create([
            'issued_certificate_id' => $certificate->id,
            'action' => 'rejected',
            'actor_id' => $request->user()->id,
            'notes' => $data['notes'],
        ]);

        $this->service->log($certificate->id, $certificate->template_id, $request->user()->id, 'certificate_rejected', ['notes' => $data['notes']]);

        return $this->appendPdfUrl($certificate->fresh(['employee.department', 'employee.position', 'template']));
    }

    public function reissue(Request $request, IssuedCertificate $certificate)
    {
        $certificate->update([
            'status' => 'issued',
            'revoked_by' => null,
            'revoked_at' => null,
            'revoke_reason' => null,
            'approved_by_user_id' => $request->user()->id,
            'approved_at' => now(),
        ]);

        $this->service->log($certificate->id, $certificate->template_id, $request->user()->id, 'certificate_reissued');

        return $this->appendPdfUrl($certificate->fresh(['employee.department', 'employee.position', 'template']));
    }

    public function revoke(Request $request, IssuedCertificate $certificate)
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ]);

        $certificate->update([
            'status' => 'revoked',
            'revoked_by' => $request->user()->id,
            'revoked_at' => now(),
            'revoke_reason' => $data['reason'],
        ]);

        $this->service->log($certificate->id, $certificate->template_id, $request->user()->id, 'certificate_revoked', ['reason' => $data['reason']]);

        return $this->appendPdfUrl($certificate->fresh(['employee.department', 'employee.position', 'template']));
    }

    public function storePdf(Request $request, IssuedCertificate $certificate)
    {
        $request->validate([
            'pdf' => ['required', 'file', 'mimes:pdf', 'max:10240'],
        ]);

        $path = $this->uploads->store($request->file('pdf'), 'certificates/pdfs');
        $certificate->update(['pdf_path' => $path]);
        $this->service->log($certificate->id, $certificate->template_id, $request->user()->id, 'certificate_pdf_stored', ['path' => $path]);

        return $this->appendPdfUrl($certificate->fresh());
    }

    public function verify(string $token)
    {
        $certificate = IssuedCertificate::query()
            ->with(['employee:id,first_name,last_name'])
            ->where('verification_token', $token)
            ->orWhere('certificate_code', $token)
            ->first();

        if (! $certificate || $certificate->status === 'draft' || $certificate->status === 'pending_approval') {
            return response()->json([
                'verified' => false,
                'status' => 'not_found',
                'message' => 'Certificate not found or not yet issued.',
            ], 404);
        }

        $snapshot = $certificate->snapshot ?? [];
        $company = $this->service->companySettings();

        return response()->json([
            'verified' => $certificate->status === 'issued',
            'status' => $certificate->status,
            'certificate_code' => $certificate->certificate_code,
            'employee_name' => $snapshot['employee']['name'] ?? trim(($certificate->employee?->first_name ?? '').' '.($certificate->employee?->last_name ?? '')),
            'title' => $certificate->title,
            'award_period' => $certificate->award_period,
            'issue_date' => $certificate->issue_date?->toDateString(),
            'issuing_organization' => $snapshot['company_name'] ?? $company['company_name'],
            'revoked_at' => $certificate->revoked_at?->toIso8601String(),
        ]);
    }

    private function appendPdfUrl(IssuedCertificate $certificate): IssuedCertificate
    {
        $certificate->setAttribute('pdf_url', $this->uploads->url($certificate->pdf_path));

        return $certificate;
    }
}
