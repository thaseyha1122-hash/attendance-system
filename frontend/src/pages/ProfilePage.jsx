import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity, BadgeCheck, BriefcaseBusiness, Building2, CalendarCheck, Camera,
  CheckCircle2, ChevronLeft, Clock, Copy, Download, Eye, EyeOff, FileText, KeyRound,
  Bell, LocateFixed, LogOut, Loader2, Mail, MapPinned, Pencil, Phone,
  ScanFace, ShieldCheck, UserMinus, UserRound, Users, X,
} from 'lucide-react'
import clsx from 'clsx'
import { api, faceService } from '../services/api'
import FaceRegistrationModal from '../components/face/FaceRegistrationModal'
import { compressImageForUpload } from '../utils/imageCapture'
import { EmptyState, PanelHeader, StatusPill } from '../components/shared/UI'
import {
  apiError, attendanceLocationMapUrl, canUpdateAllProfiles, canUpdateOwnProfile, employeeFullName, formatAttendanceLocation, formatDate, formatRelativeTime, formatTime,
  initials, titleCase, userDisplayName,
} from '../utils/format'

const formatDuration = (minutes) => {
  if (!minutes) return '-'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${h}h ${String(m).padStart(2, '0')}m`
}

export default function ProfilePage({ user, appData, setActive, onLogout, onProfileUpdated }) {
  const employee     = user.employee
  const fullName = userDisplayName(user)
  const roleName     = user.role?.name || '-'
  const attendanceRows = appData.attendance.slice(0, 5)
  const ownReports   = appData.reports.filter((r) => !employee || r.employee_id === employee.id).slice(0, 4)
  const presentCount = appData.attendance.filter((a) => a.status === 'present').length
  const lateCount    = appData.attendance.filter((a) => a.status === 'late').length
  const absentCount  = appData.attendance.filter((a) => a.status === 'absent').length
  const halfDayCount = appData.attendance.filter((a) => a.status === 'half_day').length
  const today        = appData.todayAttendance
  const latestLoc    = appData.dashboard?.live_locations?.[0]

  const [showEdit, setShowEdit] = useState(false)
  const isFaceVerified = employee?.face_template_status === 'registered'
  const canManageFace = canUpdateAllProfiles(user)
  const canEdit = (canUpdateOwnProfile(user) || canManageFace) && Boolean(employee)

  const copyCode = () => {
    if (employee?.employee_code) navigator.clipboard?.writeText(employee.employee_code).catch(() => {})
  }

  const summaryStats = [
    { label: 'Present',  value: presentCount,  color: 'text-emerald-600' },
    { label: 'Late',     value: lateCount,     color: 'text-amber-500' },
    { label: 'Absent',   value: absentCount,   color: 'text-rose-500' },
    { label: 'Half Day', value: halfDayCount,  color: 'text-blue-500' },
  ]

  /* ── Mobile view ──────────────────────────────────────────────── */
  return (
    <>
      {/* ── Mobile layout (sm:hidden) ── */}
      <div className="w-full space-y-3 pb-24 sm:hidden">
        {/* Profile Header Card */}
        <div className="rounded-xl border border-slate-200/90 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              <div className="h-14 w-14 overflow-hidden rounded-full border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                {employee?.photo_url
                  ? <img className="h-full w-full object-cover" src={employee.photo_url} alt={fullName} />
                  : <div className="grid h-full w-full place-items-center text-lg font-bold text-slate-700 dark:text-slate-200">{initials(fullName)}</div>
                }
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setShowEdit(true)}
                  className="absolute -bottom-0.5 -right-0.5 grid h-6 w-6 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  aria-label="Edit photo"
                >
                  <Camera size={11} />
                </button>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="break-words text-lg font-bold leading-snug text-slate-950 dark:text-white">{fullName}</h4>
                {isFaceVerified && (
                  <span
                    title="Face Verified"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-600 dark:bg-blue-950/50 dark:text-blue-400"
                  >
                    <BadgeCheck size={13} className="text-blue-600 dark:text-blue-400" />
                    Verified
                  </span>
                )}
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {titleCase(employee?.status || "active")}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-slate-500 dark:text-slate-400">
                <button type="button" onClick={copyCode} className="inline-flex items-center gap-1 font-mono font-medium hover:text-slate-800 dark:hover:text-slate-200">
                  {employee?.employee_code || "-"}
                  <Copy size={11} />
                </button>
                {employee?.position?.name && (
                  <>
                    <span>·</span>
                    <span className="break-words">{employee.position.name}</span>
                  </>
                )}
              </div>
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={() => setShowEdit(true)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Pencil size={12} />
                Edit
              </button>
            )}
          </div>
        </div>

        {/* Monthly Attendance Strip */}
        <div className="grid grid-cols-4 divide-x divide-slate-100 rounded-xl border border-slate-200/90 bg-white py-3 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {[
            { label: "Present",  value: presentCount,  color: "text-slate-900 dark:text-white" },
            { label: "Late",     value: lateCount,     color: "text-amber-600" },
            { label: "Absent",   value: absentCount,   color: "text-rose-600"  },
            { label: "Half Day", value: halfDayCount,  color: "text-sky-600"   },
          ].map((s) => (
            <div key={s.label} className="px-1 text-center">
              <p className={clsx("text-lg font-bold tabular-nums", s.color)}>{s.value}</p>
              <p className="mt-0.5 text-xs text-slate-400">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Personal Information */}
        <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">Personal Information</h4>
          </div>
          <div className="divide-y divide-slate-100 px-4 dark:divide-slate-800">
            {[
              { label: "Full Name", value: fullName },
              { label: "Phone Number", value: employee?.phone || "-" },
              { label: "Email Address", value: user.email || "-" },
              { label: "Join Date", value: formatDate(employee?.hire_date) || "-" },
              { label: "Address", value: employee?.address || "-" },
            ].map((item) => (
              <div key={item.label} className="flex items-start justify-between gap-4 py-3">
                <span className="shrink-0 text-[13px] text-slate-500 dark:text-slate-400">{item.label}</span>
                <span className="min-w-0 break-words text-right text-sm font-semibold leading-relaxed text-slate-900 dark:text-slate-100">{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Work Information */}
        <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">Work Information</h4>
          </div>
          <div className="divide-y divide-slate-100 px-4 dark:divide-slate-800">
            {[
              { label: "Department", value: employee?.department?.name || "-" },
              { label: "Position", value: employee?.position?.name || "-" },
              { label: "Branch", value: employee?.branch?.name || "-" },
              { label: "Employment Type", value: titleCase(employee?.employment_type) || "-" },
            ].map((item) => (
              <div key={item.label} className="flex items-start justify-between gap-4 py-3">
                <span className="shrink-0 text-[13px] text-slate-500 dark:text-slate-400">{item.label}</span>
                <span className="min-w-0 break-words text-right text-sm font-semibold leading-relaxed text-slate-900 dark:text-slate-100">{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Account Information */}
        <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">Account Information</h4>
          </div>
          <div className="divide-y divide-slate-100 px-4 dark:divide-slate-800">
            {[
              { label: "Username", value: user.name || "-" },
              { label: "Role", value: roleName },
              { label: "Account Status", value: titleCase(user.status || employee?.status || "active") },
              { label: "Employee ID", value: employee?.employee_code || "-" },
            ].map((item) => (
              <div key={item.label} className="flex items-start justify-between gap-4 py-3">
                <span className="shrink-0 text-[13px] text-slate-500 dark:text-slate-400">{item.label}</span>
                <span className="min-w-0 break-words text-right text-sm font-semibold leading-relaxed text-slate-900 dark:text-slate-100">{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Telegram Subscription */}
        {employee && (
          <FaceRegistrationCard employee={employee} canManageFace={canManageFace} onUpdated={onProfileUpdated} />
        )}

        {employee && (
          <TelegramSubscriptionCard
            employee={employee}
            canEdit={canEdit}
            onSaved={onProfileUpdated}
          />
        )}

        {/* Logout */}
        <button
          type="button"
          onClick={onLogout}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-white text-sm font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-slate-800 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/20"
        >
          <LogOut size={16} />
          Logout
        </button>
      </div>

      {showEdit && canEdit && (
        <EditProfileModal
          user={user}
          employee={employee}
          onClose={() => setShowEdit(false)}
          onSaved={async () => {
            setShowEdit(false)
            await onProfileUpdated?.()
          }}
        />
      )}

      {/* ── Tablet / desktop layout ── */}
      <div className="hidden space-y-6 sm:block">
        {/* Hero */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="h-28 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500" />
          <div className="flex flex-wrap items-end justify-between gap-4 px-6 pb-6 lg:px-8">
            <div className="-mt-14 flex min-w-0 flex-wrap items-end gap-5">
              <div className="relative shrink-0">
                <div className="grid h-28 w-28 place-items-center overflow-hidden rounded-full bg-slate-100 text-3xl font-bold text-emerald-700 ring-4 ring-white dark:bg-slate-800 dark:ring-slate-900">
                  {employee?.photo_url ? <img className="h-full w-full object-cover" src={employee.photo_url} alt={fullName} /> : initials(fullName)}
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setShowEdit(true)}
                    className="absolute bottom-1 right-1 grid h-8 w-8 place-items-center rounded-full bg-emerald-600 text-white shadow-md ring-2 ring-white transition hover:bg-emerald-700 dark:ring-slate-900"
                    aria-label="Change photo"
                  >
                    <Camera size={14} />
                  </button>
                )}
              </div>
              <div className="min-w-0 pb-1 pt-16 sm:pt-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="break-words text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white">{fullName}</h3>
                  {isFaceVerified && (
                    <span
                      title="Face Verified"
                      className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-600 dark:bg-blue-950/50 dark:text-blue-400"
                    >
                      <BadgeCheck size={15} className="text-blue-600 dark:text-blue-400" />
                      Face Verified
                    </span>
                  )}
                  <StatusPill status={titleCase(employee?.status || user.status || 'active')} />
                </div>
                <p className="mt-0.5 text-sm font-medium text-slate-500 dark:text-slate-400">{employee?.position?.name || roleName}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={copyCode}
                    title="Copy employee ID"
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <FileText size={12} /> {employee?.employee_code || '-'} <Copy size={11} className="text-slate-400" />
                  </button>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                    <KeyRound size={12} /> {roleName}
                  </span>
                  {employee?.department?.name && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700 dark:bg-sky-950/40 dark:text-sky-300">
                      <Building2 size={12} /> {employee.department.name}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 pb-1">
              <button
                type="button"
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                onClick={() => window.print()}
              >
                <Download size={15} /> Print
              </button>
              {canEdit && (
                <button
                  type="button"
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700"
                  onClick={() => setShowEdit(true)}
                >
                  <Pencil size={15} /> Edit Profile
                </button>
              )}
            </div>
          </div>
        </section>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          {/* Information cards */}
          <div className="grid content-start gap-6 lg:grid-cols-2">
            <InfoCard title="Personal Information" icon={Users}>
              <InfoItem label="Full Name" value={fullName} />
              <InfoItem label="Phone Number" value={employee?.phone} />
              <InfoItem label="Email Address" value={user.email} />
              <InfoItem label="Join Date" value={formatDate(employee?.hire_date)} />
              <InfoItem label="Address" value={employee?.address} wide />
            </InfoCard>
            <InfoCard title="Work Information" icon={BriefcaseBusiness}>
              <InfoItem label="Department" value={employee?.department?.name} />
              <InfoItem label="Position" value={employee?.position?.name} />
              <InfoItem label="Branch" value={employee?.branch?.name} />
              <InfoItem label="Employment Type" value={titleCase(employee?.employment_type)} />
            </InfoCard>
            <div className="lg:col-span-2">
              <InfoCard title="Account Information" icon={KeyRound}>
                <InfoItem label="Username" value={user.name} />
                <InfoItem label="Role" value={roleName} />
                <InfoItem label="Account Status" value={titleCase(user.status || employee?.status || 'active')} />
                <InfoItem label="Employee ID" value={employee?.employee_code} />
              </InfoCard>
            </div>
          </div>

          {/* Side column */}
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h4 className="text-sm font-extrabold tracking-tight">Attendance Summary</h4>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {[
                  { label: 'Present',  value: presentCount,  tone: 'emerald', Icon: CalendarCheck },
                  { label: 'Late',     value: lateCount,     tone: 'amber',   Icon: Clock },
                  { label: 'Absent',   value: absentCount,   tone: 'rose',    Icon: UserMinus },
                  { label: 'Half Day', value: halfDayCount,  tone: 'blue',    Icon: Clock },
                ].map((s) => <DesktopMiniStat key={s.label} {...s} />)}
              </div>
            </section>

            {employee && (
              <FaceRegistrationCard employee={employee} canManageFace={canManageFace} onUpdated={onProfileUpdated} />
            )}

            {employee && (
              <TelegramSubscriptionCard
                employee={employee}
                canEdit={canEdit}
                onSaved={onProfileUpdated}
              />
            )}
          </div>
        </div>
      </div>
    </>
  )
}

function LocationLink({ attendance, type }) {
  const label = formatAttendanceLocation(attendance, type)
  const mapUrl = attendanceLocationMapUrl(attendance, type)

  if (!mapUrl) return label

  return (
    <a
      href={mapUrl}
      target="_blank"
      rel="noreferrer"
      className="inline-flex max-w-full flex-col gap-1 text-emerald-700 hover:text-emerald-800 dark:text-emerald-300 dark:hover:text-emerald-200"
    >
      <span className="truncate">{label}</span>
      <span className="text-xs font-semibold underline">View map</span>
    </a>
  )
}

/* ── Shared sub-components ────────────────────────────────────── */

function MobileDetail({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className="min-w-0 break-words font-semibold text-slate-800 dark:text-slate-200">{value || '–'}</span>
    </div>
  )
}

function TodayRow({ icon: Icon, iconColor, iconBg, label, time, date }) {
  return (
    <div className="flex items-center gap-3 py-3.5">
      <div className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-full', iconBg)}>
        <Icon size={17} className={iconColor} />
      </div>
      <p className="flex-1 font-semibold text-slate-700 dark:text-slate-200">{label}</p>
      <div className="text-right">
        <p className="font-bold text-slate-900 dark:text-slate-100">{time || '-'}</p>
        {date && <p className="text-xs text-slate-400">{date}</p>}
      </div>
    </div>
  )
}

function InfoCard({ title, icon: Icon, children }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
          <Icon size={17} />
        </span>
        <h4 className="text-sm font-extrabold tracking-tight">{title}</h4>
      </div>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{children}</dl>
    </section>
  )
}

function InfoItem({ label, value, wide }) {
  return (
    <div className={clsx('min-w-0', wide && 'sm:col-span-2')}>
      <dt className="text-xs font-semibold text-slate-400 dark:text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-semibold text-slate-900 dark:text-slate-100">{value || '-'}</dd>
    </div>
  )
}
function DesktopMiniStat({ label, value, Icon, tone }) {
  const styles = {
    emerald: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
    amber:   'bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400',
    rose:    'bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400',
    blue:    'bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400',
  }
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/30">
      <div className="flex items-center justify-between gap-3">
        <div className={clsx('grid h-10 w-10 place-items-center rounded-lg', styles[tone])}>
          <Icon size={19} />
        </div>
        <p className="text-2xl font-bold">{value}</p>
      </div>
      <p className="mt-2 text-right text-xs font-medium text-slate-500">{label}</p>
    </div>
  )
}

/* ── Edit Profile — full-page native-app overlay ─────────────── */

function EditProfileModal({ user, employee, onClose, onSaved }) {
  const fileRef = useRef(null)
  const [photoPreview, setPhotoPreview] = useState(employee?.photo_url || null)
  const [photoFile, setPhotoFile]       = useState(null)
  const [form, setForm] = useState({
    full_name: employeeFullName(employee, user.name),
    email:     user.email || '',
    phone:      employee?.phone      || '',
    telegram_chat_id: employee?.telegram_chat_id || '',
    address:    employee?.address    || '',
    new_password:              '',
    new_password_confirmation: '',
  })
  const [showPw, setShowPw]         = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)
  const [saving, setSaving]         = useState(false)
  const [error, setError]           = useState(null)

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }))
  const fullName = form.full_name.trim() || user.name
  const position = employee?.position?.name || user.role?.name || '-'
  const employeeCode = employee?.employee_code || '-'

  const copyEmployeeCode = () => {
    if (employee?.employee_code) navigator.clipboard?.writeText(employee.employee_code).catch(() => {})
  }

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose])

  const pickPhoto = useCallback(async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const compressed = await compressImageForUpload(file, { maxDimension: 800, quality: 0.82 })
    setPhotoFile(compressed)
    setPhotoPreview(URL.createObjectURL(compressed))
  }, [])

  const handleSave = async () => {
    setError(null)

    if (form.new_password) {
      if (form.new_password.length < 8) {
        setError('New password must be at least 8 characters.')
        return
      }
      if (form.new_password !== form.new_password_confirmation) {
        setError('Password confirmation does not match.')
        return
      }
    }
    if (form.telegram_chat_id.trim() && !/^-?\d+$/.test(form.telegram_chat_id.trim())) {
      setError('Telegram Chat ID must contain numbers only (e.g. 1793795246).')
      return
    }

    setSaving(true)
    try {
      const fd = new FormData()
      if (photoFile) fd.append('photo', photoFile)
      if (form.full_name.trim()) fd.append('full_name', form.full_name.trim())
      fd.append('email', form.email.trim())
      fd.append('phone', form.phone.trim())
      fd.append('telegram_chat_id', form.telegram_chat_id.trim())
      fd.append('address', form.address.trim())
      if (form.new_password) {
        fd.append('new_password', form.new_password)
        fd.append('new_password_confirmation', form.new_password_confirmation)
      }
      await api.post('/profile', fd)
      await onSaved()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-100 dark:bg-slate-950 sm:items-center sm:justify-center sm:bg-slate-950/70 sm:p-4 sm:backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Edit profile"
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-slate-100 shadow-2xl dark:bg-slate-950 sm:h-auto sm:max-h-[92vh] sm:max-w-4xl sm:rounded-2xl sm:ring-1 sm:ring-white/10 lg:max-w-5xl">

      {/* ── Header ── */}
      <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6 sm:py-4">
        <button
          type="button"
          onClick={onClose}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 sm:hidden"
          aria-label="Back"
        >
          <ChevronLeft size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg">Edit Profile</h2>
          <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">Update your photo, personal details and password</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 sm:grid"
          aria-label="Close"
        >
          <X size={17} />
        </button>
      </header>

      {/* ── Scrollable body ── */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-100 dark:bg-slate-950">
        <div className="mx-auto w-full px-4 py-4 sm:px-6 sm:py-6">
          <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[290px_minmax(0,1fr)] lg:gap-6">

            {/* Identity */}
            <section className="order-1 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-start-1 lg:row-start-1">
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <button type="button" onClick={() => fileRef.current?.click()} className="group relative block h-20 w-20 shrink-0 sm:h-24 sm:w-24">
                  <span className="grid h-full w-full place-items-center overflow-hidden rounded-full bg-emerald-50 text-xl font-bold text-emerald-700 ring-4 ring-white dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-slate-900 sm:text-2xl">
                    {photoPreview
                      ? <img src={photoPreview} alt="avatar" className="h-full w-full object-cover" />
                      : initials(fullName)}
                  </span>
                  <span className="absolute bottom-0 right-0 grid h-7 w-7 place-items-center rounded-full bg-emerald-600 text-white shadow-md ring-2 ring-white transition group-hover:bg-emerald-700 dark:ring-slate-900 sm:h-8 sm:w-8">
                    <Camera size={13} />
                  </span>
                </button>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />

                <div className="min-w-0 text-center sm:flex-1 sm:text-left">
                  <h3 className="truncate text-lg font-bold text-slate-900 dark:text-slate-100">{fullName}</h3>
                  <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400">{position}</p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                    <StatusPill status={titleCase(employee?.status || 'active')} />
                    <button
                      type="button"
                      onClick={copyEmployeeCode}
                      title="Copy employee ID"
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <FileText size={11} /> {employeeCode}
                      <Copy size={11} className="text-slate-400" />
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] leading-snug text-slate-400 dark:text-slate-500">Tap the photo to upload a new one.</p>
                </div>
              </div>
            </section>

            {/* Work information (read-only) */}
            <section className="order-3 rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-start-1 lg:row-start-2">
              <div className="flex items-center gap-2.5 px-4 pb-1 pt-4">
                <BriefcaseBusiness size={15} className="text-slate-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Work Information</h3>
              </div>
              <div className="px-4 pb-2">
                <MiniInfo icon={Building2} label="Department" value={employee?.department?.name} />
                <MiniInfo icon={BriefcaseBusiness} label="Position" value={employee?.position?.name} />
                <MiniInfo icon={FileText} label="Employee ID" value={employee?.employee_code} />
              </div>
              <p className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
                Managed by your administrator.
              </p>
            </section>

            {/* Editable forms */}
            <div className="order-2 flex min-w-0 flex-col gap-4 sm:gap-5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <FormCard title="Personal Information" icon={UserRound}>
                <EditField icon={UserRound} label="Full Name" value={form.full_name} onChange={set('full_name')} placeholder="Your full name" />
                <EditField icon={Phone} label="Phone Number" value={form.phone} onChange={set('phone')} placeholder="+855 xx xxx xxx" type="tel" />
                <EditField icon={Mail} label="Email Address" value={form.email} onChange={set('email')} placeholder="name@company.com" type="email" />
                <EditField
                  icon={Bell}
                  label="Telegram Chat ID"
                  value={form.telegram_chat_id}
                  onChange={set('telegram_chat_id')}
                  placeholder="e.g. 1793795246"
                  hint="Open your company bot in Telegram, tap Start, then paste your Chat ID here."
                />
                <EditField icon={MapPinned} label="Address" value={form.address} onChange={set('address')} placeholder="Your address" multiline className="sm:col-span-2" />
              </FormCard>

              <FormCard title="Change Password" icon={KeyRound} badge="Optional">
                <EditField
                  icon={KeyRound}
                  label="New Password"
                  value={form.new_password}
                  onChange={set('new_password')}
                  placeholder="Enter new password"
                  autoComplete="new-password"
                  type={showPw ? 'text' : 'password'}
                  suffix={
                    <button type="button" onClick={() => setShowPw((p) => !p)} className="text-slate-400 transition hover:text-slate-600" aria-label={showPw ? 'Hide password' : 'Show password'}>
                      {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  }
                />
                <EditField
                  icon={KeyRound}
                  label="Confirm New Password"
                  value={form.new_password_confirmation}
                  onChange={set('new_password_confirmation')}
                  placeholder="Confirm new password"
                  autoComplete="new-password"
                  type={showConfirmPw ? 'text' : 'password'}
                  suffix={
                    <button type="button" onClick={() => setShowConfirmPw((p) => !p)} className="text-slate-400 transition hover:text-slate-600" aria-label={showConfirmPw ? 'Hide password' : 'Show password'}>
                      {showConfirmPw ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  }
                />
              </FormCard>

              {error && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-600 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-400">
                  {error}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Footer ── */}
      <footer className="flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-200 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900 sm:px-6 sm:pb-3">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:flex-none"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 text-sm font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60 sm:flex-none"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </footer>
      </div>
    </div>
  )
}

/* ── Building blocks used inside EditProfileModal ────────────── */
function FormCard({ title, icon: Icon, badge, children }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800 sm:px-5">
        <Icon size={16} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
        {badge && (
          <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            {badge}
          </span>
        )}
      </div>
      <div className="grid gap-x-4 gap-y-3.5 px-4 py-4 sm:grid-cols-2 sm:px-5">
        {children}
      </div>
    </section>
  )
}

function MiniInfo({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-2.5 border-b border-slate-100 py-2.5 last:border-0 dark:border-slate-800">
      <Icon size={15} className="mt-0.5 shrink-0 text-slate-400" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
        <p className="break-words text-sm font-semibold text-slate-800 dark:text-slate-200">{value || '-'}</p>
      </div>
    </div>
  )
}

const fieldInputCls = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:focus:bg-slate-800'
const fieldReadOnlyCls = 'w-full rounded-xl border border-slate-200 bg-slate-100/70 px-3.5 py-2.5 text-sm font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300'

function EditField({ icon: Icon, label, value, onChange, placeholder, type = 'text', autoComplete, readOnly, multiline, suffix, hint, className = '' }) {
  return (
    <div className={clsx('min-w-0', className)}>
      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
        <Icon size={13} className="shrink-0 text-slate-400" />
        {label}
        {readOnly && <span className="ml-auto text-[10px] font-medium normal-case text-slate-400">Read only</span>}
      </label>
      <div className="relative">
        {readOnly ? (
          <div className={clsx(fieldReadOnlyCls, 'flex min-h-[42px] items-center')}>{value || '-'}</div>
        ) : multiline ? (
          <textarea rows={2} value={value || ''} onChange={onChange} placeholder={placeholder} className={clsx(fieldInputCls, 'resize-none')} />
        ) : (
          <input type={type} value={value || ''} onChange={onChange} placeholder={placeholder} autoComplete={autoComplete} className={clsx(fieldInputCls, suffix && 'pr-10')} />
        )}
        {suffix && !readOnly && !multiline && (
          <span className="absolute inset-y-0 right-0 grid w-10 place-items-center">{suffix}</span>
        )}
      </div>
      {hint && <p className="mt-1.5 text-[11px] leading-snug text-slate-400 dark:text-slate-500">{hint}</p>}
    </div>
  )
}

function TelegramSubscriptionCard({ employee, canEdit, onSaved }) {
  const currentId = employee?.telegram_chat_id || ''
  const [editing, setEditing] = useState(false)
  const [chatId, setChatId] = useState(currentId)
  const [saving, setSaving] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [waitingToken, setWaitingToken] = useState('')
  const [botUrl, setBotUrl] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setChatId(employee?.telegram_chat_id || '')
    if (employee?.telegram_chat_id) {
      setWaitingToken('')
      setBotUrl('')
    }
  }, [employee?.telegram_chat_id])

  useEffect(() => {
    if (!waitingToken) return undefined
    let active = true
    const check = async () => {
      try {
        const res = await api.get('/profile/telegram-connect-status', { params: { token: waitingToken } })
        if (active && res.data?.connected) {
          setWaitingToken('')
          setBotUrl('')
          await onSaved?.()
        }
      } catch {
        // ignore transient polling error
      }
    }
    const timer = window.setInterval(check, 2500)
    const timeout = window.setTimeout(() => {
      if (active) setWaitingToken('')
    }, 90000)
    return () => {
      active = false
      window.clearInterval(timer)
      window.clearTimeout(timeout)
    }
  }, [waitingToken, onSaved])

  const isSubscribed = Boolean(currentId)

  const connectWithTelegram = async () => {
    setConnecting(true)
    setError('')
    try {
      const res = await api.post('/profile/telegram-connect')
      const { url, token } = res.data || {}
      if (!url) throw new Error('Missing Telegram link')
      setBotUrl(url)
      setWaitingToken(token || '')
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (ex) {
      setError(ex.response?.data?.message || 'Could not start Telegram connection.')
    } finally {
      setConnecting(false)
    }
  }

  const checkNow = async () => {
    if (!waitingToken) return
    setConnecting(true)
    try {
      const res = await api.get('/profile/telegram-connect-status', { params: { token: waitingToken } })
      if (res.data?.connected) {
        setWaitingToken('')
        setBotUrl('')
        await onSaved?.()
      } else {
        setError('Not connected yet — open Telegram and tap Start first.')
      }
    } catch {
      setError('Could not check connection status.')
    } finally {
      setConnecting(false)
    }
  }

  const saveTelegram = async (nextId) => {
    const trimmed = (nextId ?? chatId).trim()
    if (trimmed && !/^-?\d+$/.test(trimmed)) {
      setError('Chat ID must be numeric (e.g. 1793795246).')
      return
    }
    setSaving(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('_method', 'PUT')
      fd.append('telegram_chat_id', trimmed)
      await api.post('/profile', fd)
      setEditing(false)
      await onSaved?.()
    } catch (ex) {
      setError(ex.response?.data?.message || 'Could not update Telegram subscription.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded-xl border border-slate-200/90 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell size={15} className="text-sky-600 dark:text-sky-400" />
          <h4 className="text-xs font-bold text-slate-900 dark:text-white sm:text-sm">Telegram Subscription</h4>
        </div>
        <span className={clsx(
          'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold',
          isSubscribed
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
        )}>
          <span className={clsx('h-1.5 w-1.5 rounded-full', isSubscribed ? 'bg-emerald-500' : 'bg-slate-400')} />
          {isSubscribed ? 'Subscribed' : 'Not Subscribed'}
        </span>
      </div>

      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
        Connect your Telegram account in one click to receive personal attendance &amp; request alerts.
      </p>

      {isSubscribed && !editing ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Connected Chat ID</p>
            <p className="truncate font-mono text-xs font-bold text-slate-800 dark:text-slate-200">{currentId}</p>
          </div>
          {canEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={() => saveTelegram('')}
              className="h-7 shrink-0 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400"
            >
              Unsubscribe
            </button>
          )}
        </div>
      ) : waitingToken ? (
        <div className="mt-3 space-y-2.5 rounded-xl border border-sky-200/80 bg-sky-50/60 p-3 dark:border-sky-900/50 dark:bg-sky-950/20">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-800 dark:text-sky-200">
            <Loader2 size={14} className="animate-spin text-sky-600" />
            <span>Tap <strong>Start</strong> in Telegram to finish connecting…</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {botUrl && (
              <a
                href={botUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center rounded-lg bg-sky-600 px-3 text-xs font-bold text-white transition hover:bg-sky-700"
              >
                Open Telegram
              </a>
            )}
            <button
              type="button"
              onClick={checkNow}
              disabled={connecting}
              className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Check Now
            </button>
            <button
              type="button"
              onClick={() => { setWaitingToken(''); setBotUrl(''); setError('') }}
              className="text-xs font-semibold text-slate-400 hover:text-slate-600"
            >
              Cancel
            </button>
          </div>
          {error && <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
        </div>
      ) : editing ? (
        <div className="mt-3 space-y-2">
          <div className="flex gap-2">
            <input
              type="text"
              value={chatId}
              onChange={(e) => setChatId(e.target.value)}
              placeholder="e.g. 1793795246"
              className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => saveTelegram()}
              className="h-9 shrink-0 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => { setEditing(false); setChatId(currentId); setError('') }}
              className="h-9 shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              Cancel
            </button>
          </div>
          {error && <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <button
            type="button"
            disabled={connecting}
            onClick={connectWithTelegram}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-sky-700 disabled:opacity-60"
          >
            {connecting ? <Loader2 size={14} className="animate-spin" /> : <Bell size={14} />}
            Connect with Telegram
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => { setError(''); setEditing(true) }}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Pencil size={13} className="text-slate-400" />
              Enter Chat ID manually
            </button>
          )}
          {error && <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
        </div>
      )}
    </section>
  )
}

function FaceRegistrationCard({ employee, canManageFace = false, onUpdated }) {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)

  const loadProfile = useCallback(async () => {
    setLoading(true)
    try {
      const data = await faceService.profile(employee?.id)
      setProfile(data)
    } catch {
      setProfile({ status: employee?.face_template_status || 'not_registered', template_count: 0 })
    } finally {
      setLoading(false)
    }
  }, [employee?.id, employee?.face_template_status])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  const status = profile?.status || employee?.face_template_status || 'not_registered'
  const isRegistered = status === 'registered'
  const needsUpdate = status === 'update_required'

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={clsx(
            'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
            isRegistered
              ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400'
              : needsUpdate
                ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
          )}>
            <ScanFace size={19} />
          </div>
          <div>
            <h4 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">Face Verification</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {loading
                ? 'Checking face profile…'
                : isRegistered
                  ? `${profile?.template_count || 3} face samples registered`
                  : needsUpdate
                    ? 'Please update your registered face'
                    : 'Register your face for check-in/out'}
            </p>
          </div>
        </div>
        <span className={clsx(
          'rounded-full px-2.5 py-0.5 text-[11px] font-bold',
          isRegistered
            ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400'
            : needsUpdate
              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
        )}>
          {isRegistered ? 'Registered' : needsUpdate ? 'Update Required' : 'Not Registered'}
        </span>
      </div>

      {(!isRegistered || canManageFace) && (
        <>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
          >
            <ShieldCheck size={15} />
            {isRegistered ? 'Update Face Registration' : 'Register Face'}
          </button>

          <FaceRegistrationModal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            onSaved={(saved) => {
              setProfile(saved)
              setModalOpen(false)
              onUpdated?.()
            }}
          />
        </>
      )}
    </section>
  )
}
