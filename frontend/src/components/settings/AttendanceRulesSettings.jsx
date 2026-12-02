import { useEffect, useState } from 'react'
import {
  AlertTriangle, BellRing, Bot, Camera, CheckCircle2, Clock,
  ExternalLink, Fingerprint, Locate, MapPin, QrCode, Save,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../../services/api'

const TABS = [
  { id: 'hours',      icon: Clock,    label: 'Check In & Out',         desc: 'Default start/end times, early check-in, and minimum hours.' },
  { id: 'gps',        icon: MapPin,   label: 'Office & Selfie',        desc: 'Office coordinates, radius, geofence, and office selfie verification.' },
  { id: 'field',      icon: Locate,   label: 'Outdoor & Selfie',       desc: 'Field staff visit requirements and outdoor selfie verification.' },
  { id: 'qr',         icon: QrCode,   label: 'QR Attendance',          desc: 'Rotating QR code check-in for office staff.' },
  { id: 'automation', icon: Bot,      label: 'Automation & Reminders', desc: 'Missing check-out detection, daily summary, and alerts.' },
]

const DEFAULT = {
  office_name: '', office_latitude: '', office_longitude: '', allowed_radius: 100, gps_verification: true,
  office_require_selfie: false, office_save_selfie: true, office_face_verification: false,
  work_start_time: '08:00', work_end_time: '17:00', earliest_checkin_time: '07:00',
  allow_early_checkin: true, minimum_work_hours: 8,
  allow_outdoor_checkin: true, require_gps: true, require_customer_photo: false, require_customer_location: false,
  require_selfie: false, save_selfie: true, face_verification: false,
  enable_qr: false, qr_expiration_minutes: 5, dynamic_qr_rotation: false,
  auto_missing_checkout: true, auto_telegram_alerts: false, auto_daily_summary: false,
  auto_check_in_reminder: false, check_in_reminder_time: '08:00',
  auto_check_out_reminder: false, check_out_reminder_time: '17:00',
  missing_checkout_detection_time: '18:00', daily_summary_time: '18:30',
}

export default function AttendanceRulesSettings() {
  const [rules, setRules] = useState(DEFAULT)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState({ text: '', ok: true })
  const [activeTab, setActiveTab] = useState('hours')

  const showNotice = (text, ok = true) => {
    setNotice({ text, ok })
    window.setTimeout(() => setNotice({ text: '', ok: true }), 3000)
  }

  useEffect(() => {
    api.get('/attendance-rules')
      .then((r) => setRules({ ...DEFAULT, ...r.data }))
      .catch(() => showNotice('Could not load attendance rules.', false))
      .finally(() => setLoading(false))
  }, [])

  const set = (key, val) => setRules((p) => ({ ...p, [key]: val }))

  const save = async () => {
    setSaving(true)
    try {
      const payload = Object.fromEntries(
        Object.entries(rules).map(([key, value]) => {
          if (value === '' || value === null || Number.isNaN(value)) {
            return [key, null]
          }
          return [key, value]
        }),
      )

      const r = await api.put('/attendance-rules', payload)
      setRules({ ...DEFAULT, ...r.data })
      showNotice('Attendance rules saved successfully.')
    } catch (error) {
      const message = error?.response?.data?.message
        || (error?.response?.data?.errors
          ? Object.values(error.response.data.errors).flat().join(' ')
          : 'Failed to save attendance rules.')
      showNotice(message, false)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900">
        Loading attendance rules…
      </div>
    )
  }

  const currentTab = TABS.find((t) => t.id === activeTab) || TABS[0]

  return (
    <div className="space-y-4">
      {/* Notice */}
      {notice.text && (
        <div className={clsx(
          'flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold',
          notice.ok
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
            : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200',
        )}>
          {notice.ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
          {notice.text}
        </div>
      )}

      {/* Top Toolbar: Tabs + Save */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/50 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => {
            const Icon = t.icon
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={clsx(
                  'inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition',
                  active
                    ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-emerald-400 dark:ring-slate-700'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900/60 dark:hover:text-white',
                )}
              >
                <Icon size={14} className={active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'} />
                <span>{t.label}</span>
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="hidden h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60 lg:inline-flex"
        >
          <Save size={14} />
          {saving ? 'Saving…' : 'Save Rules'}
        </button>
      </div>

      {/* Active Section Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-400">
            <currentTab.icon size={17} />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">{currentTab.label}</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">{currentTab.desc}</p>
          </div>
        </div>

        {activeTab === 'hours'      && <HoursSection rules={rules} set={set} />}
        {activeTab === 'gps'        && <GpsSection rules={rules} set={set} />}
        {activeTab === 'field'      && <FieldAndSelfieSection rules={rules} set={set} />}
        {activeTab === 'qr'         && <QrSection rules={rules} set={set} />}
        {activeTab === 'automation' && <AutomationAndReminderSection rules={rules} set={set} />}
      </div>

      {/* Mobile Save Button */}
      <div className="sticky bottom-4 z-10 lg:hidden">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-60"
        >
          <Save size={16} />
          {saving ? 'Saving…' : 'Save Attendance Rules'}
        </button>
      </div>
    </div>
  )
}

/* ─── Tab Sections ─────────────────────────────────────────────── */

function HoursSection({ rules, set }) {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <RField label="Default Work Start">
          <input
            className={inputCls}
            type="time"
            value={rules.work_start_time?.slice(0, 5) || '08:00'}
            onChange={(e) => set('work_start_time', e.target.value)}
          />
        </RField>
        <RField label="Default Work End">
          <input
            className={inputCls}
            type="time"
            value={rules.work_end_time?.slice(0, 5) || '17:00'}
            onChange={(e) => set('work_end_time', e.target.value)}
          />
        </RField>
        <RField label="Minimum Working Hours" suffix="hrs">
          <input
            className={inputCls}
            type="number"
            min={0}
            max={24}
            step={0.5}
            value={rules.minimum_work_hours ?? ''}
            onChange={(e) => set('minimum_work_hours', e.target.value === '' ? null : Number(e.target.value))}
          />
        </RField>
      </div>

      <div className="space-y-3">
        <RToggle
          label="Allow Early Check In"
          desc="Let employees check in before work start time."
          checked={rules.allow_early_checkin}
          onChange={(v) => set('allow_early_checkin', v)}
        />
        {rules.allow_early_checkin && (
          <RField label="Earliest Allowed Check In" className="max-w-[220px]">
            <input
              className={inputCls}
              type="time"
              value={rules.earliest_checkin_time?.slice(0, 5) || '07:00'}
              onChange={(e) => set('earliest_checkin_time', e.target.value)}
            />
          </RField>
        )}
      </div>

      <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
        Employees assigned a custom <strong>Work Schedule</strong> use their schedule’s start/end times; everyone else uses these defaults.
        Late arrival grace periods and deductions are configured under <strong>Late Deduction Rules</strong>.
      </div>
    </div>
  )
}

function GpsSection({ rules, set }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <RField label="Office Name">
          <input
            className={inputCls}
            value={rules.office_name || ''}
            onChange={(e) => set('office_name', e.target.value)}
            placeholder="e.g. Main Office"
          />
        </RField>
        <RField label="Allowed Radius" suffix="m">
          <input
            className={inputCls}
            type="number"
            min={10}
            max={10000}
            value={rules.allowed_radius ?? ''}
            onChange={(e) => set('allowed_radius', e.target.value === '' ? null : Number(e.target.value))}
          />
        </RField>
        <RField label="Office Latitude">
          <input
            className={inputCls}
            type="number"
            step="any"
            value={rules.office_latitude || ''}
            onChange={(e) => set('office_latitude', e.target.value === '' ? null : Number(e.target.value))}
            placeholder="e.g. 11.5564"
          />
        </RField>
        <RField label="Office Longitude">
          <input
            className={inputCls}
            type="number"
            step="any"
            value={rules.office_longitude || ''}
            onChange={(e) => set('office_longitude', e.target.value === '' ? null : Number(e.target.value))}
            placeholder="e.g. 104.9282"
          />
        </RField>
      </div>

      <RToggle
        label="GPS Verification"
        desc="Require office employees to be within the allowed radius to check in."
        checked={rules.gps_verification}
        onChange={(v) => set('gps_verification', v)}
      />

      {rules.office_latitude && rules.office_longitude ? (
        <a
          href={`https://maps.google.com/?q=${rules.office_latitude},${rules.office_longitude}`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 py-3.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100/80 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-400"
        >
          <MapPin size={15} />
          View on Google Maps · {Number(rules.office_latitude).toFixed(5)}, {Number(rules.office_longitude).toFixed(5)}
          <ExternalLink size={13} />
        </a>
      ) : (
        <div className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 py-5 text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-950">
          <MapPin size={15} /> Enter latitude and longitude above to preview on Google Maps
        </div>
      )}

      <SelfieVerificationGroup
        title="Office Selfie & Identity Verification"
        staffLabel="office employees"
        requireKey="office_require_selfie"
        saveKey="office_save_selfie"
        faceKey="office_face_verification"
        rules={rules}
        set={set}
      />
    </div>
  )
}

function SelfieVerificationGroup({ title, staffLabel, requireKey, saveKey, faceKey, rules, set }) {
  return (
    <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
      <p className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
        <Camera size={13} className="text-emerald-600 dark:text-emerald-400" />
        {title}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <RToggle
          label="Require Attendance Selfie"
          desc={`Require ${staffLabel} to take a selfie when checking in or out.`}
          checked={Boolean(rules[requireKey])}
          onChange={(v) => set(requireKey, v)}
        />
        <RToggle
          label="Save Selfie Image"
          desc={`Store the captured selfie image for ${staffLabel}.`}
          checked={Boolean(rules[saveKey])}
          onChange={(v) => set(saveKey, v)}
        />
      </div>

      <div className="mt-3">
        <RToggle
          label="Face Verification"
          desc={`Verify live face liveness and match registered face templates for ${staffLabel}.`}
          checked={Boolean(rules[faceKey])}
          onChange={(v) => set(faceKey, v)}
        />
      </div>
    </div>
  )
}

function FieldAndSelfieSection({ rules, set }) {
  return (
    <div className="space-y-6">
      <div>
        <p className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Locate size={13} className="text-emerald-600 dark:text-emerald-400" />
          Outdoor & Field Staff
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <RToggle
            label="Allow Outdoor Check In"
            desc="Let field staff check in from outside the office radius."
            checked={rules.allow_outdoor_checkin}
            onChange={(v) => set('allow_outdoor_checkin', v)}
          />
          <RToggle
            label="Require GPS Tracking"
            desc="Continuously track location during outdoor sessions."
            checked={rules.require_gps}
            onChange={(v) => set('require_gps', v)}
          />
          <RToggle
            label="Require Customer Photo"
            desc="Field staff must capture a customer photo during visits."
            checked={rules.require_customer_photo}
            onChange={(v) => set('require_customer_photo', v)}
          />
          <RToggle
            label="Require Customer Location"
            desc="Customer GPS coordinates must be logged on each visit."
            checked={rules.require_customer_location}
            onChange={(v) => set('require_customer_location', v)}
          />
        </div>
      </div>

      <SelfieVerificationGroup
        title="Outdoor Selfie & Identity Verification"
        staffLabel="outdoor & field staff"
        requireKey="require_selfie"
        saveKey="save_selfie"
        faceKey="face_verification"
        rules={rules}
        set={set}
      />
    </div>
  )
}

function QrSection({ rules, set }) {
  return (
    <div className="space-y-4">
      <RToggle
        label="Enable QR Attendance"
        desc="Show a rotating QR code in the office for check-in."
        checked={rules.enable_qr}
        onChange={(v) => set('enable_qr', v)}
      />
      {rules.enable_qr && (
        <div className="grid gap-4 sm:grid-cols-2">
          <RField label="QR Expiration Time" suffix="min">
            <input
              className={inputCls}
              type="number"
              min={1}
              max={60}
              value={rules.qr_expiration_minutes ?? ''}
              onChange={(e) => set('qr_expiration_minutes', e.target.value === '' ? null : Number(e.target.value))}
            />
          </RField>
          <div className="flex items-end">
            <div className="w-full">
              <RToggle
                label="Dynamic QR Rotation"
                desc="Rotate QR code every expiration cycle."
                checked={rules.dynamic_qr_rotation}
                onChange={(v) => set('dynamic_qr_rotation', v)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function AutomationAndReminderSection({ rules, set }) {
  return (
    <div className="space-y-6">
      {/* Automation */}
      <div className="space-y-3">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Bot size={13} className="text-emerald-600 dark:text-emerald-400" />
          Daily Automation
        </p>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
            <RToggle
              label="Auto Detect Missing Check Out"
              desc="Flag employees who forgot to check out."
              checked={rules.auto_missing_checkout}
              onChange={(v) => set('auto_missing_checkout', v)}
              flat
            />
            {rules.auto_missing_checkout && (
              <RField label="Detection Time" className="max-w-[200px]">
                <input
                  className={inputCls}
                  type="time"
                  value={rules.missing_checkout_detection_time?.slice(0, 5) || '18:00'}
                  onChange={(e) => set('missing_checkout_detection_time', e.target.value)}
                />
              </RField>
            )}
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
            <RToggle
              label="Auto Daily Attendance Summary"
              desc="Send a daily summary report each evening."
              checked={rules.auto_daily_summary}
              onChange={(v) => set('auto_daily_summary', v)}
              flat
            />
            {rules.auto_daily_summary && (
              <RField label="Summary Send Time" className="max-w-[200px]">
                <input
                  className={inputCls}
                  type="time"
                  value={rules.daily_summary_time?.slice(0, 5) || '18:30'}
                  onChange={(e) => set('daily_summary_time', e.target.value)}
                />
              </RField>
            )}
          </div>
        </div>

        <RToggle
          label="Auto Send Telegram Alerts"
          desc="Send Telegram messages for attendance events and missing check-outs."
          checked={rules.auto_telegram_alerts}
          onChange={(v) => set('auto_telegram_alerts', v)}
        />
      </div>

      {/* Private Reminders */}
      <div className="space-y-3 border-t border-slate-100 pt-5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            <BellRing size={13} className="text-emerald-600 dark:text-emerald-400" />
            Employee Telegram Reminders
          </p>
          <span className="text-[11px] text-slate-400">Sent privately to employees with a linked Telegram Chat ID.</span>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
            <RToggle
              label="Check In Reminder"
              desc="Notify employees who have not checked in yet."
              checked={rules.auto_check_in_reminder}
              onChange={(v) => set('auto_check_in_reminder', v)}
              flat
            />
            {rules.auto_check_in_reminder && (
              <RField label="Send Time" className="max-w-[200px]">
                <input
                  className={inputCls}
                  type="time"
                  value={rules.check_in_reminder_time?.slice(0, 5) || '08:00'}
                  onChange={(e) => set('check_in_reminder_time', e.target.value)}
                />
              </RField>
            )}
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
            <RToggle
              label="Check Out Reminder"
              desc="Notify employees who checked in but have not checked out."
              checked={rules.auto_check_out_reminder}
              onChange={(v) => set('auto_check_out_reminder', v)}
              flat
            />
            {rules.auto_check_out_reminder && (
              <RField label="Send Time" className="max-w-[200px]">
                <input
                  className={inputCls}
                  type="time"
                  value={rules.check_out_reminder_time?.slice(0, 5) || '17:00'}
                  onChange={(e) => set('check_out_reminder_time', e.target.value)}
                />
              </RField>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ─── Shared primitives ────────────────────────────────────────── */

const inputCls = 'h-10 min-w-0 flex-1 bg-transparent px-3 text-sm text-slate-900 outline-none dark:text-white'

function RField({ label, suffix, children, className }) {
  return (
    <div className={className}>
      <p className="mb-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">{label}</p>
      <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950">
        {children}
        {suffix && (
          <span className="grid place-items-center border-l border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-500 dark:border-slate-700 dark:bg-slate-900">
            {suffix}
          </span>
        )}
      </div>
    </div>
  )
}

function RToggle({ label, desc, checked, onChange, flat = false }) {
  return (
    <label
      className={clsx(
        'flex cursor-pointer items-center justify-between gap-4 transition',
        flat
          ? ''
          : 'rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700',
      )}
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{label}</p>
        {desc && <p className="mt-0.5 text-xs text-slate-400">{desc}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        onClick={() => onChange(!checked)}
        className={clsx(
          'relative flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200',
          checked ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600',
        )}
      >
        <span
          className={clsx(
            'absolute h-5 w-5 rounded-full bg-white shadow transition-transform duration-200',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5',
          )}
        />
      </button>
    </label>
  )
}
