<?php

namespace Database\Seeders;

use App\Models\CertificateTemplate;
use Illuminate\Database\Seeder;

class CertificateTemplateSeeder extends Seeder
{
    public static function defaultTemplates(): array
    {
        return [
            [
                'name' => 'Employee of the Month',
                'slug' => 'employee-of-the-month',
                'category' => 'Performance',
                'description' => 'Classic gold & navy executive award for monthly top performers.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => self::buildConfig('#FFFFFF', '#1E3A8A', '#D97706', 'double', 'trophy', 'Employee of the Month', 'This certificate is proudly presented to {{employee_name}} ({{employee_id}}) from {{department}} for outstanding dedication and top performance during {{award_period}}.'),
            ],
            [
                'name' => 'Certificate of Excellence',
                'slug' => 'certificate-of-excellence',
                'category' => 'Excellence',
                'description' => 'Refined emerald & charcoal design for exceptional work quality.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => self::buildConfig('#F8FAFC', '#0F172A', '#059669', 'classic', 'award', 'Certificate of Excellence', 'Presented to {{employee_name}} in recognition of exceptional professionalism, consistency, and excellence at {{company_name}} during {{award_period}}.'),
            ],
            [
                'name' => 'Perfect Attendance',
                'slug' => 'perfect-attendance',
                'category' => 'Attendance',
                'description' => 'Clean royal-blue certificate honoring 100% attendance and reliability.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => self::buildConfig('#FFFFFF', '#1D4ED8', '#0284C7', 'framed', 'check', 'Perfect Attendance Award', 'Awarded to {{employee_name}} ({{position}}) for achieving 100% attendance without unexcused absences throughout {{award_period}}.'),
            ],
            [
                'name' => 'Outstanding Performance',
                'slug' => 'outstanding-performance',
                'category' => 'Performance',
                'description' => 'Bold slate & amber layout for exceeding quarterly or monthly KPIs.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => self::buildConfig('#FFFBEB', '#78350F', '#D97706', 'double', 'star', 'Outstanding Performance', 'In recognition of {{employee_name}} for exceeding performance targets and demonstrating exemplary commitment in {{department}} for {{award_period}}.'),
            ],
            [
                'name' => 'Most Punctual Employee',
                'slug' => 'most-punctual-employee',
                'category' => 'Attendance',
                'description' => 'Crisp teal & slate certificate celebrating consistent on-time arrivals.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => self::buildConfig('#FFFFFF', '#0F766E', '#14B8A6', 'minimal', 'clock', 'Most Punctual Employee', 'Presented to {{employee_name}} for exemplary punctuality, discipline, and zero late arrivals during {{award_period}}.'),
            ],
            [
                'name' => 'Productivity Award',
                'slug' => 'productivity-award',
                'category' => 'Performance',
                'description' => 'Modern indigo design for high output and operational efficiency.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => self::buildConfig('#FFFFFF', '#312E81', '#4F46E5', 'framed', 'trending', 'Productivity Award', 'Awarded to {{employee_name}} ({{department}}) for remarkable productivity and operational impact at {{company_name}} during {{award_period}}.'),
            ],
            [
                'name' => 'Team Player Award',
                'slug' => 'team-player-award',
                'category' => 'Culture',
                'description' => 'Warm slate & violet certificate for collaboration and team support.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => self::buildConfig('#FAF5FF', '#4C1D95', '#7C3AED', 'classic', 'users', 'Team Player Award', 'Presented to {{employee_name}} for outstanding teamwork, mutual support, and positive leadership within {{department}} during {{award_period}}.'),
            ],
            [
                'name' => 'Long Service Award',
                'slug' => 'long-service-award',
                'category' => 'Milestone',
                'description' => 'Distinguished dark-navy & gold portrait layout for loyalty milestones.',
                'orientation' => 'portrait',
                'paper_size' => 'A4',
                'config' => self::buildConfig('#FFFFFF', '#0F172A', '#B45309', 'double', 'shield', 'Long Service Award', 'With sincere gratitude to {{employee_name}} ({{employee_id}}) for loyal dedication and years of valued service to {{company_name}}.'),
            ],
            [
                'name' => 'Innovation Award',
                'slug' => 'innovation-award',
                'category' => 'Excellence',
                'description' => 'Clean cyan & slate design recognizing creative problem solving.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => self::buildConfig('#FFFFFF', '#0E7490', '#06B6D4', 'minimal', 'sparkles', 'Innovation Award', 'Presented to {{employee_name}} for creative initiative, process improvement, and innovative contributions during {{award_period}}.'),
            ],
            [
                'name' => 'Certificate of Appreciation',
                'slug' => 'certificate-of-appreciation',
                'category' => 'Appreciation',
                'description' => 'Timeless bordered certificate for special recognition and gratitude.',
                'orientation' => 'portrait',
                'paper_size' => 'A4',
                'config' => self::buildConfig('#FFFDF7', '#1E293B', '#059669', 'classic', 'heart', 'Certificate of Appreciation', 'Gratefully presented to {{employee_name}} ({{position}}) in appreciation of your valuable contributions to {{company_name}} on {{issue_date}}.'),
            ],
            [
                'name' => 'Canva Executive Navy & Gold',
                'slug' => 'canva-executive-navy-gold',
                'category' => 'Performance',
                'description' => 'Canva-designed A4 landscape executive certificate in navy and gold.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => array_merge(
                    self::buildConfig('#FFFFFF', '#1E3A8A', '#D97706', 'none', 'trophy', 'Certificate of Achievement', 'This certificate is proudly presented to {{employee_name}} ({{employee_id}}) from {{department}} for outstanding achievement during {{award_period}}.'),
                    ['background_image_url' => '/storage/certificates/templates/canva-navy-gold-landscape.png']
                ),
            ],
            [
                'name' => 'Canva Emerald & Charcoal',
                'slug' => 'canva-emerald-charcoal',
                'category' => 'Excellence',
                'description' => 'Canva-designed modern minimalist emerald and charcoal certificate.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => array_merge(
                    self::buildConfig('#FFFFFF', '#0F172A', '#059669', 'none', 'award', 'Certificate of Excellence', 'Presented to {{employee_name}} in recognition of exceptional professionalism and excellence at {{company_name}} during {{award_period}}.'),
                    ['background_image_url' => '/storage/certificates/templates/canva-emerald-charcoal.png']
                ),
            ],
            [
                'name' => 'Canva Royal Blue & Silver',
                'slug' => 'canva-royal-blue-silver',
                'category' => 'Attendance',
                'description' => 'Canva-designed corporate royal blue & silver recognition template.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => array_merge(
                    self::buildConfig('#FFFFFF', '#1D4ED8', '#0284C7', 'none', 'check', 'Perfect Attendance Award', 'Awarded to {{employee_name}} ({{position}}) for achieving outstanding attendance and punctuality throughout {{award_period}}.'),
                    ['background_image_url' => '/storage/certificates/templates/canva-royal-blue-silver.png']
                ),
            ],
            [
                'name' => 'Canva Navy & Gold Portrait',
                'slug' => 'canva-navy-gold-portrait',
                'category' => 'Milestone',
                'description' => 'Canva-designed A4 portrait certificate for long service & appreciation.',
                'orientation' => 'portrait',
                'paper_size' => 'A4',
                'config' => array_merge(
                    self::buildConfig('#FFFDF9', '#0F172A', '#B45309', 'none', 'shield', 'Long Service Award', 'With sincere gratitude to {{employee_name}} ({{employee_id}}) for loyal dedication and valued service to {{company_name}}.'),
                    ['background_image_url' => '/storage/certificates/templates/canva-navy-gold-portrait.png']
                ),
            ],
            [
                'name' => 'វិញ្ញាបនបត្របញ្ជាក់ស្នាដៃ (Khmer Edition)',
                'slug' => 'khmer-certificate-of-achievement',
                'category' => 'Performance',
                'description' => 'Khmer-language A4 landscape certificate with Kantumruy Pro / Battambang typography.',
                'orientation' => 'landscape',
                'paper_size' => 'A4',
                'config' => array_merge(
                    self::buildConfig('#FFFFFF', '#1E3A8A', '#D97706', 'none', 'award', 'វិញ្ញាបនបត្របញ្ជាក់ស្នាដៃ', 'វិញ្ញាបនបត្រនេះត្រូវបានប្រគល់ជូនលោក/លោកស្រី {{employee_name}} ({{employee_id}}) ផ្នែក {{department}} ចំពោះការខិតខំប្រឹងប្រែង និងស្នាដៃល្អប្រសើរក្នុងខែ {{award_period}}។'),
                    [
                        'background_image_url' => '/storage/certificates/templates/canva-navy-gold-landscape.png',
                        'font_family' => 'khmer',
                        'recipient_prefix' => 'សូមប្រគល់ជូន',
                        'approved_by_position' => 'នាយកគ្រប់គ្រង',
                        'footer_note' => 'លេខកូដវិញ្ញាបនបត្រ៖ {{certificate_id}} · ថ្ងៃចេញ៖ {{issue_date}}',
                    ]
                ),
            ],
        ];
    }

    private static function buildConfig(
        string $bgColor,
        string $primaryColor,
        string $accentColor,
        string $borderStyle,
        string $badgeIcon,
        string $title,
        string $description,
    ): array {
        return [
            'background_color' => $bgColor,
            'primary_color' => $primaryColor,
            'accent_color' => $accentColor,
            'border_style' => $borderStyle,
            'badge_icon' => $badgeIcon,
            'font_family' => 'serif',
            'khmer_font_family' => 'Kantumruy Pro',
            'title_size' => 30,
            'body_size' => 14,
            'text_align' => 'center',
            'show_logo' => true,
            'show_seal' => true,
            'show_qr' => true,
            'header_subtitle' => '{{company_name}}',
            'certificate_title' => $title,
            'recipient_prefix' => 'This certificate is proudly presented to',
            'recipient_text' => '{{employee_name}}',
            'award_description' => $description,
            'achievement_details' => '',
            'footer_note' => 'Certificate ID: {{certificate_id}} · Issued: {{issue_date}}',
            'approved_by_name' => '{{approved_by}}',
            'approved_by_position' => 'Managing Director',
            'logo_url' => '',
            'signature_url' => '',
            'background_image_url' => '',
            'custom_blocks' => [],
        ];
    }

    public function run(): void
    {
        foreach (self::defaultTemplates() as $tpl) {
            CertificateTemplate::updateOrCreate(
                ['slug' => $tpl['slug']],
                [
                    'name' => $tpl['name'],
                    'category' => $tpl['category'],
                    'description' => $tpl['description'],
                    'orientation' => $tpl['orientation'],
                    'paper_size' => $tpl['paper_size'],
                    'config' => $tpl['config'],
                    'is_system' => true,
                    'is_active' => true,
                ],
            );
        }
    }
}
