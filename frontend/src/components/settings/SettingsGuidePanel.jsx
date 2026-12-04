import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  FileClock,
  Gift,
  Globe,
  Info,
  MapPin,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  Wifi,
} from 'lucide-react'
import clsx from 'clsx'

const GUIDE_COPY = {
  en: {
    badge: 'Documentation',
    title: 'Settings User Guide',
    subtitle: 'Step-by-step instructions for configuring attendance rules, GPS radius, schedules, payroll security, and notifications.',
    searchPlaceholder: 'Search settings guide (e.g. GPS, radius, Telegram, PIN, schedule)...',
    expandAll: 'Expand all',
    collapseAll: 'Collapse all',
    emptyTitle: 'No matching guide section',
    emptyDesc: 'Try another keyword such as GPS, radius, selfie, payroll, or Telegram.',
    quickNoteLabel: 'Important Note',
    stepsLabel: 'How to configure',
    sections: [
      {
        id: 'gps-checkin',
        icon: MapPin,
        color: 'emerald',
        title: '1. GPS Distance, Radius & Check-In Without GPS',
        summary: 'Understand how office radius works, how to disable GPS verification, and how to allow check-in/out without GPS.',
        steps: [
          {
            heading: 'Office Check-In Radius (Meters)',
            detail: 'For Office Check-In, the system checks distance in this priority: (1) Employee\'s Branch radius → (2) Global Attendance Rules "Allowed Radius" (10m – 10,000m) → (3) Default 100 meters. Check-Out does NOT check office distance.',
          },
          {
            heading: 'How to Disable GPS Radius Check',
            detail: 'To skip the office distance check, make sure ALL 3 are turned OFF: (1) "GPS Verification" in Settings → Attendance Rules → Office & Selfie, (2) "Require GPS" on the Employee profile (Employees → Edit), and (3) ATTENDANCE_VALIDATE_OFFICE_GPS=false in backend .env.',
          },
          {
            heading: 'Can Employees Check In / Out Without GPS?',
            detail: 'Yes. Turn OFF "Require GPS" on the Employee profile (and turn OFF "GPS Verification" in Attendance Rules for office staff). When disabled, latitude and longitude become optional so employees can check in and check out even if GPS is unavailable.',
          },
          {
            heading: 'Outdoor Sales / Field Staff',
            detail: 'Outdoor check-in does not enforce office radius. Under Attendance Rules → Outdoor & Selfie, you can toggle "Require GPS", "Require Customer Photo", and "Require Customer Location".',
          },
        ],
        tip: 'If an employee has "Require GPS" enabled on their profile, it overrides the global rule and forces GPS on check-in/out.',
      },
      {
        id: 'general',
        icon: Settings,
        color: 'slate',
        title: '2. General Settings',
        summary: 'Company profile, default system language, timezone, and address geocoding language.',
        steps: [
          {
            heading: 'Company & Branding',
            detail: 'Update company name, contact details, and default display preferences. Click "Save Changes" in the top-right corner after editing.',
          },
          {
            heading: 'GPS Location Language',
            detail: 'Choose whether reverse-geocoded addresses (street/district names from GPS coordinates) appear in English or Khmer.',
          },
        ],
      },
      {
        id: 'attendance-rules',
        icon: FileClock,
        color: 'sky',
        title: '3. Attendance Rules (Hours, Selfie, Face, QR & Automation)',
        summary: 'Configure work hours, early check-in, selfie/face verification, rotating QR codes, and daily reminders.',
        steps: [
          {
            heading: 'Check In & Out Tab',
            detail: 'Set default Work Start Time, Work End Time, Earliest Check-In Time, Allow Early Check-In, and Minimum Work Hours required before check-out.',
          },
          {
            heading: 'Office & Selfie / Outdoor & Selfie',
            detail: 'Configure office coordinates (latitude/longitude), Allowed Radius, Require Selfie, Save Selfie photo, and Face Verification. Note: Employee-level selfie/face flags also apply if enabled on the employee.',
          },
          {
            heading: 'QR Attendance',
            detail: 'Enable QR check-in for office staff, set QR expiration minutes (1–60 min), and turn on Dynamic QR Rotation for extra security.',
          },
          {
            heading: 'Automation & Reminders',
            detail: 'Enable Auto Missing Check-Out detection, Check-In / Check-Out reminders, and Daily Summary reports at your chosen times.',
          },
        ],
        tip: 'Always click "Save" inside Attendance Rules after changing any tab.',
      },
      {
        id: 'work-schedule',
        icon: CalendarDays,
        color: 'violet',
        title: '4. Work Schedule',
        summary: 'Create shift templates, set working days of the week, and assign schedules to employees.',
        steps: [
          {
            heading: 'Create or Edit Schedules',
            detail: 'Define working days (e.g. Mon–Fri or Mon–Sat), shift start/end times, and break rules.',
          },
          {
            heading: 'Assign to Employees',
            detail: 'Assign a specific schedule to individual employees or departments. Employees without a custom schedule use the default Attendance Rules hours.',
          },
        ],
      },
      {
        id: 'late-bonus',
        icon: AlertTriangle,
        color: 'amber',
        title: '5. Late Deduction Rules & Bonus Rules',
        summary: 'Automate late arrival penalties and punctuality/attendance bonuses.',
        steps: [
          {
            heading: 'Late Deduction Rules',
            detail: 'Set grace minutes (e.g. 5–15 min), tiered or fixed deduction amounts, whether to auto-mark status as Late, and whether to include deductions in Payroll.',
          },
          {
            heading: 'Bonus Rules',
            detail: 'Configure monthly or attendance-based bonuses (e.g. full attendance bonus) and enable "Include in Payroll" to apply them automatically.',
          },
        ],
      },
      {
        id: 'payroll',
        icon: Wallet,
        color: 'emerald',
        title: '6. Payroll Settings (PIN Lock)',
        summary: 'Protect Payroll History with a PIN code and receive Telegram alerts on access.',
        steps: [
          {
            heading: 'Require Payroll PIN (Super Admin Only)',
            detail: 'Turn ON "Require Payroll PIN", enter a PIN (minimum 4 characters), and set Auto-lock minutes (e.g. 15 minutes). Users must enter the PIN before viewing Payroll History.',
          },
          {
            heading: 'Telegram Access Alert',
            detail: 'Enable "Telegram Notification on Payroll Access" to notify admins whenever someone unlocks or attempts to unlock Payroll History.',
          },
        ],
      },
      {
        id: 'gps-tracking',
        icon: Wifi,
        color: 'cyan',
        title: '7. GPS & Tracking',
        summary: 'Control live GPS tracking behavior for outdoor and field employees.',
        steps: [
          {
            heading: 'Live Tracking Settings',
            detail: 'Configure tracking intervals, accuracy thresholds, and map display preferences. Remember to click "Save Changes" at the top right.',
          },
        ],
      },
      {
        id: 'telegram',
        icon: Send,
        color: 'blue',
        title: '8. Telegram Notifications',
        summary: 'Connect your Telegram Bot to send check-in, check-out, late, and security alerts.',
        steps: [
          {
            heading: 'Bot Token & Chat IDs',
            detail: 'Paste your Telegram Bot Token and set target Group Chat IDs (and optional Topic/Thread IDs) for Office Attendance, Outdoor Attendance, Late Alerts, and Security.',
          },
          {
            heading: 'Alert Toggles & Private Alerts',
            detail: 'Toggle individual events ON/OFF and use "Test" to verify delivery. Employees with a Telegram Chat ID on their profile also receive private check-in/out confirmations.',
          },
        ],
      },
      {
        id: 'security-employees',
        icon: ShieldCheck,
        color: 'rose',
        title: '9. Security Settings, IP Access & Employee Overrides',
        summary: 'Restrict office check-in by Wi-Fi/IP and customize rules per employee.',
        steps: [
          {
            heading: 'Role IP Access Restriction',
            detail: 'Under Users & Roles → IP Access, you can restrict specific roles to office public IP addresses or CIDR ranges. Super Admin, Admin, and Outdoor Sales bypass IP restriction automatically.',
          },
          {
            heading: 'Per-Employee Overrides (Employees Page)',
            detail: 'When editing an employee, you can individually toggle: Require GPS, Require Selfie, Require Face Verification, and Require IP Restriction.',
          },
        ],
      },
    ],
  },
  km: {
    badge: 'ឯកសារណែនាំ',
    title: 'មគ្គុទ្ទេសក៍ការកំណត់ប្រព័ន្ធ',
    subtitle: 'សេចក្តីណែនាំលម្អិតសម្រាប់ការកំណត់ច្បាប់វត្តមាន ចម្ងាយ GPS ម៉ោងធ្វើការ សុវត្ថិភាពប្រាក់ខែ និងការជូនដំណឹង Telegram។',
    searchPlaceholder: 'ស្វែងរកការណែនាំ (ឧ. GPS, ចម្ងាយ, Telegram, PIN, ម៉ោងធ្វើការ)...',
    expandAll: 'បើកទាំងអស់',
    collapseAll: 'បិទទាំងអស់',
    emptyTitle: 'រកមិនឃើញផ្នែកដែលត្រូវគ្នា',
    emptyDesc: 'សូមសាកល្បងស្វែងរកពាក្យផ្សេងទៀត ដូចជា GPS, ចម្ងាយ, Selfie, ប្រាក់ខែ ឬ Telegram។',
    quickNoteLabel: 'ចំណុចសំខាន់',
    stepsLabel: 'របៀបកំណត់',
    sections: [
      {
        id: 'gps-checkin',
        icon: MapPin,
        color: 'emerald',
        title: '១. ចម្ងាយ GPS ពីការិយាល័យ និងការចូល/ចេញដោយគ្មាន GPS',
        summary: 'ស្វែងយល់ពីចម្ងាយម៉ែត្រអនុញ្ញាត របៀបបិទ GPS និងការអនុញ្ញាតឱ្យបុគ្គលិកចុះវត្តមានដោយគ្មាន GPS។',
        steps: [
          {
            heading: 'ចម្ងាយអនុញ្ញាតពីការិយាល័យ (គិតជាម៉ែត្រ)',
            detail: 'ពេល Check-In ប្រភេទ Office ប្រព័ន្ធពិនិត្យចម្ងាយតាមលំដាប់៖ (១) ចម្ងាយរបស់សាខា (Branch Radius) → (២) "Allowed Radius" ក្នុង Attendance Rules (១០ម – ១០,០០០ម) → (៣) លំនាំដើម ១០០ ម៉ែត្រ។ ចំណែក Check-Out មិនពិនិត្យចម្ងាយពីការិយាល័យទេ។',
          },
          {
            heading: 'របៀបបិទការពិនិត្យចម្ងាយ GPS',
            detail: 'ដើម្បីបិទការពិនិត្យចម្ងាយពីការិយាល័យ សូមប្រាកដថាទាំង ៣ កន្លែងត្រូវបានបិទ (OFF)៖ (១) "GPS Verification" ក្នុង Settings → Attendance Rules → Office & Selfie, (២) "Require GPS" លើប្រវត្តិរូបបុគ្គលិក (Employees → Edit), និង (៣) ATTENDANCE_VALIDATE_OFFICE_GPS=false ក្នុងឯកសារ .env។',
          },
          {
            heading: 'តើបុគ្គលិកអាច Check-In / Check-Out ដោយគ្មាន GPS បានទេ?',
            detail: 'បាន! គ្រាន់តែបិទ (OFF) "Require GPS" លើបុគ្គលិកនោះ (និងបិទ "GPS Verification" ក្នុង Attendance Rules សម្រាប់ការិយាល័យ)។ ពេលបិទហើយ ទីតាំង GPS នឹងក្លាយជាជម្រើសមិនបង្ខំ ហើយបុគ្គលិកអាច Check-In និង Check-Out បានធម្មតាទោះគ្មាន GPS ក៏ដោយ។',
          },
          {
            heading: 'បុគ្គលិកចុះក្រៅ (Outdoor Sales)',
            detail: 'ការ Check-In ក្រៅការិយាល័យមិនពិនិត្យចម្ងាយការិយាល័យទេ។ ក្នុង Attendance Rules → Outdoor & Selfie អ្នកអាចបិទ/បើក Require GPS, Require Customer Photo និង Require Customer Location។',
          },
        ],
        tip: 'ប្រសិនបើបុគ្គលិកណាម្នាក់បើក "Require GPS" លើប្រវត្តិរូបរបស់គាត់ ប្រព័ន្ធនឹងបង្ខំឱ្យមាន GPS ពេល Check-In/Out ជានិច្ច។',
      },
      {
        id: 'general',
        icon: Settings,
        color: 'slate',
        title: '២. ការកំណត់ទូទៅ (General Settings)',
        summary: 'ព័ត៌មានក្រុមហ៊ុន ភាសាប្រព័ន្ធ និងភាសាបង្ហាញឈ្មោះទីតាំង GPS។',
        steps: [
          {
            heading: 'ព័ត៌មានក្រុមហ៊ុន',
            detail: 'កែប្រែឈ្មោះក្រុមហ៊ុន និងការកំណត់ទូទៅ រួចចុចប៊ូតុង "Save Changes" នៅផ្នែកខាងលើខាងស្តាំ។',
          },
          {
            heading: 'ភាសាទីតាំង GPS (GPS Location Language)',
            detail: 'ជ្រើសរើសភាសាខ្មែរ ឬអង់គ្លេស សម្រាប់បង្ហាញឈ្មោះផ្លូវ/តំបន់ដែលបម្លែងពីកូអរដោនេ GPS។',
          },
        ],
      },
      {
        id: 'attendance-rules',
        icon: FileClock,
        color: 'sky',
        title: '៣. ច្បាប់វត្តមាន (Attendance Rules)',
        summary: 'កំណត់ម៉ោងធ្វើការ រូបភាព Selfie ការផ្ទៀងផ្ទាត់មុខ QR Code និងការរំលឹកស្វ័យប្រវត្តិ។',
        steps: [
          {
            heading: 'ផ្ទាំង Check In & Out',
            detail: 'កំណត់ម៉ោងចូលធ្វើការ ម៉ោងចេញ ម៉ោងអនុញ្ញាតឱ្យចូលមុន និងចំនួនម៉ោងធ្វើការអប្បបរមាមុនពេលអាច Check-Out បាន។',
          },
          {
            heading: 'Office & Selfie / Outdoor & Selfie',
            detail: 'កំណត់ទីតាំងការិយាល័យ (Latitude/Longitude) ចម្ងាយអនុញ្ញាត ការតម្រូវឱ្យថតរូប Selfie ការរក្សាទុករូបភាព និងការផ្ទៀងផ្ទាត់មុខ (Face Verification)។',
          },
          {
            heading: 'QR Attendance',
            detail: 'បើកការចុះវត្តមានតាម QR Code សម្រាប់បុគ្គលិកការិយាល័យ កំណត់នាទីផុតកំណត់ (១–៦០ នាទី) និងបើក Dynamic QR Rotation ដើម្បីបង្កើនសុវត្ថិភាព។',
          },
          {
            heading: 'Automation & Reminders',
            detail: 'បើកការរកឃើញអ្នកភ្លេច Check-Out ការផ្ញើសាររំលឹកម៉ោងចូល/ចេញ និងរបាយការណ៍សង្ខេបប្រចាំថ្ងៃ។',
          },
        ],
        tip: 'កុំភ្លេចចុចប៊ូតុង "Save" នៅក្នុងផ្ទាំង Attendance Rules រាល់ពេលកែប្រែរួច។',
      },
      {
        id: 'work-schedule',
        icon: CalendarDays,
        color: 'violet',
        title: '៤. កាលវិភាគធ្វើការ (Work Schedule)',
        summary: 'បង្កើតវេនធ្វើការ ថ្ងៃធ្វើការប្រចាំសប្តាហ៍ និងកំណត់ជូនបុគ្គលិក។',
        steps: [
          {
            heading: 'បង្កើត ឬកែប្រែកាលវិភាគ',
            detail: 'កំណត់ថ្ងៃធ្វើការ (ឧ. ច័ន្ទ–សុក្រ ឬ ច័ន្ទ–សៅរ៍) និងម៉ោងចូល/ចេញសម្រាប់វេននីមួយៗ។',
          },
          {
            heading: 'កំណត់ជូនបុគ្គលិក',
            detail: 'ភ្ជាប់កាលវិភាគទៅបុគ្គលិកម្នាក់ៗ ឬផ្នែក។ បុគ្គលិកដែលមិនបានភ្ជាប់កាលវិភាគ នឹងប្រើម៉ោងលំនាំដើមពី Attendance Rules។',
          },
        ],
      },
      {
        id: 'late-bonus',
        icon: AlertTriangle,
        color: 'amber',
        title: '៥. ច្បាប់កាត់ប្រាក់មកយឺត និងប្រាក់រង្វាន់ (Late & Bonus Rules)',
        summary: 'កំណត់ការកាត់ប្រាក់ស្វ័យប្រវត្តិពេលមកយឺត និងប្រាក់រង្វាន់វត្តមានពេញ។',
        steps: [
          {
            heading: 'ច្បាប់កាត់ប្រាក់មកយឺត (Late Deduction Rules)',
            detail: 'កំណត់នាទីអនុគ្រោះ (ឧ. ៥–១៥ នាទី) ចំនួនទឹកប្រាក់កាត់តាមកម្រិត ការកត់ត្រាស្ថានភាព "មកយឺត" និងបើក "Include in Payroll" ដើម្បីគណនាក្នុងប្រាក់ខែ។',
          },
          {
            heading: 'ច្បាប់ប្រាក់រង្វាន់ (Bonus Rules)',
            detail: 'កំណត់ប្រាក់រង្វាន់លើកទឹកចិត្តសម្រាប់បុគ្គលិកមកទៀងម៉ោង ឬវត្តមានពេញខែ ហើយភ្ជាប់ចូលក្នុងប្រាក់ខែដោយស្វ័យប្រវត្តិ។',
          },
        ],
      },
      {
        id: 'payroll',
        icon: Wallet,
        color: 'emerald',
        title: '៦. ការកំណត់ប្រាក់ខែ (Payroll Settings)',
        summary: 'ចាក់សោទំព័រ Payroll History ដោយលេខសម្ងាត់ PIN និងជូនដំណឹងតាម Telegram។',
        steps: [
          {
            heading: 'តម្រូវឱ្យមាន Payroll PIN (សម្រាប់ Super Admin ប៉ុណ្ណោះ)',
            detail: 'បើក "Require Payroll PIN" បញ្ចូលលេខកូដ PIN (យ៉ាងតិច ៤ ខ្ទង់) និងកំណត់នាទីចាក់សោស្វ័យប្រវត្តិ (ឧ. ១៥ នាទី)។',
          },
          {
            heading: 'ការជូនដំណឹង Telegram ពេលបើកមើលប្រាក់ខែ',
            detail: 'បើក "Telegram Notification on Payroll Access" ដើម្បីផ្ញើដំណឹងទៅក្រុមអ្នកគ្រប់គ្រង រាល់ពេលមានអ្នកព្យាយាមដោះសោ Payroll History។',
          },
        ],
      },
      {
        id: 'gps-tracking',
        icon: Wifi,
        color: 'cyan',
        title: '៧. GPS និងការតាមដានទីតាំង (GPS & Tracking)',
        summary: 'គ្រប់គ្រងការតាមដានទីតាំងផ្ទាល់សម្រាប់បុគ្គលិកចុះក្រៅការិយាល័យ។',
        steps: [
          {
            heading: 'ការកំណត់ការតាមដានទីតាំង',
            detail: 'កំណត់រយៈពេលបញ្ជូនទីតាំង កម្រិតភាពច្បាស់ GPS និងការបង្ហាញលើផែនទី រួចចុច "Save Changes"។',
          },
        ],
      },
      {
        id: 'telegram',
        icon: Send,
        color: 'blue',
        title: '៨. ការជូនដំណឹង Telegram',
        summary: 'ភ្ជាប់ Telegram Bot ដើម្បីផ្ញើសារ Check-In, Check-Out, មកយឺត និងសុវត្ថិភាព។',
        steps: [
          {
            heading: 'Bot Token និង Group Chat ID',
            detail: 'បញ្ចូល Bot Token និង Group Chat ID (រួមទាំង Topic ID បើមាន) សម្រាប់ក្រុម Office Attendance, Outdoor Attendance, Late Alerts និង Security។',
          },
          {
            heading: 'បិទ/បើកប្រភេទដំណឹង និងសារផ្ទាល់ខ្លួន',
            detail: 'បើក/បិទដំណឹងតាមប្រភេទនីមួយៗ ហើយចុច "Test" ដើម្បីសាកល្បង។ បុគ្គលិកដែលមាន Telegram Chat ID លើប្រវត្តិរូប ក៏ទទួលបានសារផ្ទាល់ខ្លួនដែរ។',
          },
        ],
      },
      {
        id: 'security-employees',
        icon: ShieldCheck,
        color: 'rose',
        title: '៩. សុវត្ថិភាព ការកំណត់ IP និងការកំណត់លើបុគ្គលិកម្នាក់ៗ',
        summary: 'កម្រិតការចូលធ្វើការតាម Wi-Fi/IP ការិយាល័យ និងការកំណត់ពិសេសតាមបុគ្គលិក។',
        steps: [
          {
            heading: 'ការកម្រិត IP តាមតួនាទី (IP Access)',
            detail: 'ចូលទៅ Users & Roles → IP Access ដើម្បីកំណត់ IP ការិយាល័យសម្រាប់តួនាទីនីមួយៗ។ Super Admin, Admin និង Outdoor Sales មិនជាប់កម្រិត IP នេះទេ។',
          },
          {
            heading: 'ការកំណត់លើបុគ្គលិកម្នាក់ៗ (Employees Page)',
            detail: 'ពេលកែប្រែបុគ្គលិក អ្នកអាចបិទ/បើកដោយឡែកសម្រាប់បុគ្គលិកម្នាក់ៗ៖ Require GPS, Require Selfie, Require Face Verification និង Require IP Restriction។',
          },
        ],
      },
    ],
  },
}

const COLOR_MAP = {
  emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-300',
  slate: 'bg-slate-100 text-slate-600 ring-slate-300/60 dark:bg-slate-800 dark:text-slate-300',
  sky: 'bg-sky-50 text-sky-600 ring-sky-500/20 dark:bg-sky-950/40 dark:text-sky-300',
  violet: 'bg-violet-50 text-violet-600 ring-violet-500/20 dark:bg-violet-950/40 dark:text-violet-300',
  amber: 'bg-amber-50 text-amber-600 ring-amber-500/20 dark:bg-amber-950/40 dark:text-amber-300',
  cyan: 'bg-cyan-50 text-cyan-600 ring-cyan-500/20 dark:bg-cyan-950/40 dark:text-cyan-300',
  blue: 'bg-blue-50 text-blue-600 ring-blue-500/20 dark:bg-blue-950/40 dark:text-blue-300',
  rose: 'bg-rose-50 text-rose-600 ring-rose-500/20 dark:bg-rose-950/40 dark:text-rose-300',
}

export default function SettingsGuidePanel({ language = 'en' }) {
  const [guideLang, setGuideLang] = useState(language === 'km' ? 'km' : 'en')
  const [query, setQuery] = useState('')
  const [openIds, setOpenIds] = useState(() => new Set(['gps-checkin', 'attendance-rules']))

  useEffect(() => {
    setGuideLang(language === 'km' ? 'km' : 'en')
  }, [language])

  const copy = GUIDE_COPY[guideLang] || GUIDE_COPY.en

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return copy.sections
    return copy.sections.filter((section) => {
      if (
        section.title.toLowerCase().includes(q)
        || section.summary.toLowerCase().includes(q)
        || (section.tip && section.tip.toLowerCase().includes(q))
      ) {
        return true
      }
      return section.steps.some(
        (step) => step.heading.toLowerCase().includes(q) || step.detail.toLowerCase().includes(q),
      )
    })
  }, [copy.sections, query])

  const toggleSection = (id) => {
    setOpenIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const expandAll = () => setOpenIds(new Set(filteredSections.map((s) => s.id)))
  const collapseAll = () => setOpenIds(new Set())

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-300">
              <BookOpen size={19} />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                {copy.badge}
              </span>
              <h2 className="mt-1 text-base font-bold text-slate-950 dark:text-white">{copy.title}</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{copy.subtitle}</p>
            </div>
          </div>

          {/* Language Switcher: English / Khmer */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-950">
            <Globe size={14} className="ml-2 text-slate-400" />
            <button
              type="button"
              onClick={() => setGuideLang('en')}
              className={clsx(
                'rounded-lg px-3 py-1.5 text-xs font-bold transition',
                guideLang === 'en'
                  ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-slate-200 dark:bg-slate-800 dark:text-emerald-300 dark:ring-slate-700'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
              )}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setGuideLang('km')}
              className={clsx(
                'rounded-lg px-3 py-1.5 text-xs font-bold transition',
                guideLang === 'km'
                  ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-slate-200 dark:bg-slate-800 dark:text-emerald-300 dark:ring-slate-700'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
              )}
            >
              ខ្មែរ (Khmer)
            </button>
          </div>
        </div>

        {/* Search & Expand/Collapse */}
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.searchPlaceholder}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-emerald-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={expandAll}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {copy.expandAll}
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {copy.collapseAll}
            </button>
          </div>
        </div>
      </div>

      {/* Guide Sections */}
      {filteredSections.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/85 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-bold text-slate-900 dark:text-white">{copy.emptyTitle}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{copy.emptyDesc}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSections.map((section) => {
            const Icon = section.icon
            const isOpen = openIds.has(section.id) || query.trim().length > 0
            return (
              <div
                key={section.id}
                className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <div className="flex items-start gap-3">
                    <div className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1', COLOR_MAP[section.color] || COLOR_MAP.slate)}>
                      <Icon size={17} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-950 dark:text-white">{section.title}</h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{section.summary}</p>
                    </div>
                  </div>
                  <span className="shrink-0 text-slate-400">
                    {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </span>
                </button>

                {isOpen && (
                  <div className="border-t border-slate-100 px-5 py-4 dark:border-slate-800">
                    <p className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      {copy.stepsLabel}
                    </p>
                    <div className="grid gap-3 md:grid-cols-2">
                      {section.steps.map((step, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200/75 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-white">{step.heading}</p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{step.detail}</p>
                        </div>
                      ))}
                    </div>

                    {section.tip && (
                      <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                        <Info size={15} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <div>
                          <span className="font-bold">{copy.quickNoteLabel}: </span>
                          <span>{section.tip}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
