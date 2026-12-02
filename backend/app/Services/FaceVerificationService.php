<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\EmployeeFaceProfile;
use App\Models\FaceVerificationLog;
use App\Models\FaceVerificationToken;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class FaceVerificationService
{
    public const MIN_MATCH_SIMILARITY = 0.66;
    public const MIN_LIVENESS_SCORE = 0.38;
    public const MIN_ANTISPOOF_SCORE = 0.38;

    public function profileSummary(Employee $employee): array
    {
        $profile = EmployeeFaceProfile::query()
            ->withCount('templates')
            ->where('employee_id', $employee->id)
            ->first();

        return [
            'employee_id' => $employee->id,
            'status' => $profile?->status ?? 'not_registered',
            'registered_at' => $profile?->registered_at?->toIso8601String(),
            'template_count' => $profile?->templates_count ?? 0,
        ];
    }

    public function register(Employee $employee, array $samples, int $actorUserId): array
    {
        if (count($samples) < 2) {
            throw ValidationException::withMessages([
                'samples' => 'At least 2 face samples are required for registration.',
            ]);
        }

        return DB::transaction(function () use ($employee, $samples, $actorUserId) {
            $profile = EmployeeFaceProfile::query()->updateOrCreate(
                ['employee_id' => $employee->id],
                [
                    'status' => 'registered',
                    'registered_at' => now(),
                    'updated_by' => $actorUserId,
                ]
            );

            $profile->templates()->delete();

            foreach ($samples as $sample) {
                $embedding = $this->normalizeEmbedding($sample['embedding'] ?? []);
                $profile->templates()->create([
                    'sample_label' => (string) ($sample['label'] ?? 'center'),
                    'template_data' => Crypt::encryptString(json_encode($embedding)),
                    'model_version' => (string) ($sample['model_version'] ?? 'human-faceres-1'),
                ]);
            }

            $employee->forceFill(['face_template_status' => 'registered'])->save();

            FaceVerificationLog::create([
                'employee_id' => $employee->id,
                'verification_type' => 'register',
                'liveness_status' => 'passed',
                'face_match_status' => 'skipped',
                'similarity_score' => null,
                'verification_status' => 'passed',
                'verified_at' => now(),
                'created_at' => now(),
            ]);

            return $this->profileSummary($employee);
        });
    }

    public function verify(
        Employee $employee,
        array $liveEmbedding,
        float $livenessScore,
        float $antispoofScore,
        string $action,
    ): array {
        $profile = EmployeeFaceProfile::query()
            ->with('templates')
            ->where('employee_id', $employee->id)
            ->first();

        if (! $profile || $profile->status !== 'registered' || $profile->templates->isEmpty()) {
            $this->logFailure($employee->id, $action, 'failed', 'skipped', null, 'Face profile is not registered.');
            throw ValidationException::withMessages([
                'face' => 'Please register your face in Profile before using face verification.',
            ]);
        }

        $minLive = (float) env('FACE_MIN_LIVENESS', self::MIN_LIVENESS_SCORE);
        $minSpoof = (float) env('FACE_MIN_ANTISPOOF', self::MIN_ANTISPOOF_SCORE);
        if ($livenessScore < $minLive || $antispoofScore < $minSpoof) {
            $this->logFailure($employee->id, $action, 'failed', 'skipped', null, 'Liveness or anti-spoof check failed.');
            throw ValidationException::withMessages([
                'liveness' => 'Live person check failed. Use your real face in good lighting without a screen or photo.',
            ]);
        }

        $normalizedLive = $this->normalizeEmbedding($liveEmbedding);
        $bestSimilarity = -1.0;
        $scores = [];

        foreach ($profile->templates as $template) {
            $decoded = json_decode(Crypt::decryptString($template->template_data), true);
            if (! is_array($decoded) || count($decoded) !== count($normalizedLive)) {
                continue;
            }
            $score = $this->cosineSimilarity($normalizedLive, $decoded);
            $scores[] = $score;
            if ($score > $bestSimilarity) {
                $bestSimilarity = $score;
            }
        }

        $avgSimilarity = count($scores) > 0 ? array_sum($scores) / count($scores) : -1.0;
        $threshold = (float) env('FACE_MATCH_THRESHOLD', self::MIN_MATCH_SIMILARITY);
        $avgThreshold = max(0.50, $threshold - 0.08);
        if ($bestSimilarity < $threshold || $avgSimilarity < $avgThreshold) {
            $this->logFailure($employee->id, $action, 'passed', 'unmatched', max(0, $bestSimilarity), 'Face did not match registered profile.');
            throw ValidationException::withMessages([
                'face' => 'Face does not match the registered employee profile.',
            ]);
        }

        $plainToken = Str::random(64);
        FaceVerificationToken::create([
            'employee_id' => $employee->id,
            'action' => $action,
            'token_hash' => hash('sha256', $plainToken),
            'similarity_score' => round($bestSimilarity, 4),
            'liveness_score' => round(min($livenessScore, $antispoofScore), 4),
            'expires_at' => now()->addMinutes(3),
        ]);

        FaceVerificationLog::create([
            'employee_id' => $employee->id,
            'verification_type' => $action,
            'liveness_status' => 'passed',
            'face_match_status' => 'matched',
            'similarity_score' => round($bestSimilarity, 4),
            'verification_status' => 'passed',
            'verified_at' => now(),
            'created_at' => now(),
        ]);

        return [
            'verified' => true,
            'verification_token' => $plainToken,
            'similarity_score' => round($bestSimilarity, 4),
        ];
    }

    public function consumeToken(Employee $employee, string $plainToken, string $action): FaceVerificationToken
    {
        return DB::transaction(function () use ($employee, $plainToken, $action) {
            $token = FaceVerificationToken::query()
                ->where('token_hash', hash('sha256', $plainToken))
                ->where('employee_id', $employee->id)
                ->where('action', $action)
                ->lockForUpdate()
                ->first();

            if (! $token || $token->used_at !== null || $token->expires_at->isPast()) {
                throw ValidationException::withMessages([
                    'face_verification_token' => 'Face verification expired or already used. Please verify your face again.',
                ]);
            }

            $token->forceFill(['used_at' => now()])->save();

            return $token;
        });
    }

    public function resetProfile(Employee $employee, int $actorUserId): array
    {
        return DB::transaction(function () use ($employee, $actorUserId) {
            $profile = EmployeeFaceProfile::query()->where('employee_id', $employee->id)->first();
            if ($profile) {
                $profile->templates()->delete();
                $profile->update([
                    'status' => 'not_registered',
                    'registered_at' => null,
                    'updated_by' => $actorUserId,
                ]);
            }

            $employee->forceFill(['face_template_status' => 'not_registered'])->save();

            return $this->profileSummary($employee);
        });
    }

    private function normalizeEmbedding(array $values): array
    {
        if (count($values) < 64) {
            throw ValidationException::withMessages([
                'embedding' => 'Invalid face embedding vector.',
            ]);
        }

        $floats = array_map(fn ($v) => (float) $v, $values);
        $norm = sqrt(array_reduce($floats, fn ($sum, $v) => $sum + ($v * $v), 0.0));
        if ($norm <= 0.0) {
            throw ValidationException::withMessages([
                'embedding' => 'Face embedding vector has zero magnitude.',
            ]);
        }

        return array_map(fn ($v) => $v / $norm, $floats);
    }

    private function cosineSimilarity(array $a, array $b): float
    {
        $dot = 0.0;
        $len = count($a);
        for ($i = 0; $i < $len; $i++) {
            $dot += $a[$i] * (float) $b[$i];
        }

        return $dot;
    }

    private function logFailure(
        int $employeeId,
        string $action,
        string $livenessStatus,
        string $matchStatus,
        ?float $similarity,
        string $reason,
    ): void {
        FaceVerificationLog::create([
            'employee_id' => $employeeId,
            'verification_type' => $action,
            'liveness_status' => $livenessStatus,
            'face_match_status' => $matchStatus,
            'similarity_score' => $similarity !== null ? round($similarity, 4) : null,
            'verification_status' => 'failed',
            'failure_reason' => $reason,
            'created_at' => now(),
        ]);
    }
}
