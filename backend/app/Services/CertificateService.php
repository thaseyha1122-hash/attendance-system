<?php

namespace App\Services;

use App\Models\CertificateAuditLog;
use App\Models\Employee;
use App\Models\IssuedCertificate;
use App\Models\SystemSetting;
use Endroid\QrCode\Color\Color;
use Endroid\QrCode\ErrorCorrectionLevel;
use Endroid\QrCode\QrCode;
use Endroid\QrCode\Writer\SvgWriter;
use Illuminate\Support\Str;

class CertificateService
{
    public function companySettings(): array
    {
        $rows = SystemSetting::query()
            ->whereIn('key', ['company_name', 'company_logo_url'])
            ->pluck('value', 'key');

        return [
            'company_name' => $rows['company_name'] ?? 'Attendance System',
            'company_logo_url' => $rows['company_logo_url'] ?? '',
        ];
    }

    public function nextCertificateCode(): string
    {
        $prefix = 'CERT-'.now()->format('Y').'-';
        $latest = IssuedCertificate::query()
            ->where('certificate_code', 'like', $prefix.'%')
            ->orderByDesc('id')
            ->value('certificate_code');

        $seq = 1;
        if ($latest && preg_match('/(\d+)$/', $latest, $matches)) {
            $seq = ((int) $matches[1]) + 1;
        }

        do {
            $code = $prefix.str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
            $seq++;
        } while (IssuedCertificate::query()->where('certificate_code', $code)->exists());

        return $code;
    }

    public function newVerificationToken(): string
    {
        do {
            $token = Str::random(32);
        } while (IssuedCertificate::query()->where('verification_token', $token)->exists());

        return $token;
    }

    public function resolvePlaceholders(string $text, array $vars): string
    {
        $replacements = [
            '{{company_name}}' => $vars['company_name'] ?? '',
            '{{employee_name}}' => $vars['employee_name'] ?? '',
            '{{employee_id}}' => $vars['employee_id'] ?? '',
            '{{department}}' => $vars['department'] ?? '',
            '{{position}}' => $vars['position'] ?? '',
            '{{certificate_title}}' => $vars['certificate_title'] ?? '',
            '{{award_description}}' => $vars['award_description'] ?? '',
            '{{award_period}}' => $vars['award_period'] ?? '',
            '{{issue_date}}' => $vars['issue_date'] ?? '',
            '{{approved_by}}' => $vars['approved_by'] ?? '',
            '{{certificate_id}}' => $vars['certificate_id'] ?? '',
        ];

        return strtr($text, $replacements);
    }

    public function buildSnapshot(array $templateConfig, Employee $employee, array $payload, string $code, string $token): array
    {
        $company = $this->companySettings();
        $employee->loadMissing(['department', 'position']);
        $employeeName = trim(($employee->first_name ?? '').' '.($employee->last_name ?? ''));

        $vars = [
            'company_name' => $company['company_name'],
            'employee_name' => $employeeName !== '' ? $employeeName : ($employee->employee_code ?? 'Employee'),
            'employee_id' => $employee->employee_code ?? (string) $employee->id,
            'department' => $employee->department?->name ?? '-',
            'position' => $employee->position?->name ?? '-',
            'certificate_title' => $payload['title'] ?? ($templateConfig['certificate_title'] ?? 'Certificate'),
            'award_description' => $payload['description'] ?? ($templateConfig['award_description'] ?? ''),
            'award_period' => $payload['award_period'] ?? '',
            'issue_date' => $payload['issue_date'] ?? now()->toDateString(),
            'approved_by' => $payload['approved_by_name'] ?? ($templateConfig['approved_by_name'] ?? 'Management'),
            'certificate_id' => $code,
        ];

        $resolvedDescription = $this->resolvePlaceholders($vars['award_description'], $vars);
        $vars['award_description'] = $resolvedDescription;

        $resolvedConfig = $templateConfig;
        foreach (['header_subtitle', 'certificate_title', 'recipient_prefix', 'recipient_text', 'award_description', 'achievement_details', 'footer_note', 'approved_by_name'] as $field) {
            if ($field === 'certificate_title') {
                $resolvedConfig[$field] = $vars['certificate_title'];
            } elseif ($field === 'award_description') {
                $resolvedConfig[$field] = $resolvedDescription;
            } elseif ($field === 'achievement_details' && ! empty($payload['achievement_details'])) {
                $resolvedConfig[$field] = $this->resolvePlaceholders((string) $payload['achievement_details'], $vars);
            } elseif ($field === 'approved_by_name') {
                $resolvedConfig[$field] = $vars['approved_by'];
            } else {
                $resolvedConfig[$field] = $this->resolvePlaceholders((string) ($templateConfig[$field] ?? ''), $vars);
            }
        }

        if (! empty($payload['approved_by_position'])) {
            $resolvedConfig['approved_by_position'] = $payload['approved_by_position'];
        }
        if (empty($resolvedConfig['logo_url']) && ! empty($company['company_logo_url'])) {
            $resolvedConfig['logo_url'] = $company['company_logo_url'];
        }

        return [
            'orientation' => $payload['orientation'] ?? ($templateConfig['orientation'] ?? 'landscape'),
            'company_name' => $company['company_name'],
            'employee' => [
                'id' => $employee->id,
                'name' => $vars['employee_name'],
                'employee_code' => $vars['employee_id'],
                'department' => $vars['department'],
                'position' => $vars['position'],
            ],
            'certificate_code' => $code,
            'verification_url' => url('/?verify_certificate='.urlencode($token)),
            'qr_svg' => $this->qrSvgDataUri(url('/?verify_certificate='.urlencode($token))),
            'config' => $resolvedConfig,
        ];
    }

    public function qrSvgDataUri(string $url): string
    {
        $qrCode = new QrCode(
            data: $url,
            errorCorrectionLevel: ErrorCorrectionLevel::Medium,
            size: 180,
            margin: 6,
            foregroundColor: new Color(15, 23, 42),
        );
        $writer = new SvgWriter();
        $result = $writer->write($qrCode);

        return 'data:image/svg+xml;base64,'.base64_encode($result->getString());
    }

    public function log(?int $certificateId, ?int $templateId, ?int $actorId, string $action, array $details = []): void
    {
        CertificateAuditLog::create([
            'issued_certificate_id' => $certificateId,
            'template_id' => $templateId,
            'actor_id' => $actorId,
            'action' => $action,
            'details' => $details,
        ]);
    }
}
