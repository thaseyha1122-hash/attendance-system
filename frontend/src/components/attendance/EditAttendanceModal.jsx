/* eslint-disable no-unused-vars */
import { useMemo, useRef, useState } from 'react'
import { GoogleMap, MarkerF } from '@react-google-maps/api'
import {
  AlertTriangle, Building2, Calendar, Camera, CheckCircle2, Clock,
  FileText, History, Loader2, MapPin, Paperclip, Shield, ShieldCheck,
  Upload, User, X, XCircle,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../../services/api'
import { apiError, formatTime, initials, titleCase } from '../../utils/format'

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_OPTIONS = [
  { value: 'present',          label: 'Present',           color: 'emerald' },
  { value: 'late',             label: 'Late',              color: 'amber'   },
  { value: 'absent',           label: 'Absent',            color: 'red'     },
  { value: 'leave',            label: 'Leave',             color: 'blue'    },
  { value: 'missing_checkout', label: 'Missing Check Out', color: 'violet'  },
]

const TYPE_OPTIONS = [
  { value: 'office',   label: 'Office'        },
  { value: 'outdoor',  label: 'Outdoor Sales' },
]

const STATUS_BADGE = {
  present:          'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  late:             'bg-amber-100   text-amber-700   dark:bg-amber-900/30   dark:text-amber-300',
  absent:           'bg-red-100     text-red-700     dark:bg-red-900/30     dark:text-red-300',
  leave:            'bg-blue-100    text-blue-700    dark:bg-blue-900/30    dark:text-blue-300',
  missing_checkout: 'bg-violet-100  text-violet-700  dark:bg-violet-900/30  dark:text-violet-300',
}

const inputCls =
  'h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm font-medium text-slate-900 outline-none ' +
  'transition placeholder:text-slate-400 ' +
  'focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 ' +
  'dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-600'

// ── Main component ────────────────────────────────────────────────────────────
export default function EditAttendanceModal({ attendance, onClose, onSaved, isLoaded = false }) {
  const fileRef = useRef(null)
  const dateInputRef = useRef(null)
  const checkInInputRef = useRef(null)
  const checkOutInputRef = useRef(null)
  const employee    = attendance?.employee || {}
  const employeeName = [employee.first_name, employee.last_name].filter(Boolean).join(' ') || 'Employee'

  const toTime = (iso) => (iso ? new Date(iso).toTimeString().slice(0, 5) : '')

  // Form state
  const [date,        setDate]        = useState(attendance?.date || attendance?.attendance_date || attendance?.check_in_at?.slice(0, 10) || '')
  const [checkIn,     setCheckIn]     = useState(toTime(attendance?.check_in_at))
  const [checkOut,    setCheckOut]    = useState(toTime(attendance?.check_out_at))
  const [status,      setStatus]      = useState(attendance?.status || 'present')
  const [type,        setType]        = useState(attendance?.type   || 'office')
  const [deductionAmount, setDeductionAmount] = useState(attendance?.deduction_amount ?? '')
  const [deductionReason, setDeductionReason] = useState(attendance?.deduction_reason || '')
  const [reason,      setReason]      = useState('')
  const [attachments, setAttachments] = useState([])
  const [activeTab,   setActiveTab]   = useState('edit')
  const [saving,      setSaving]      = useState(false)
  const [error,       setError]       = useState('')

  // Auto-calculate working hours from time inputs
  const workingHours = useMemo(() => {
    if (!checkIn || !checkOut) return '--h --m'
    const [ih, im] = checkIn.split(':').map(Number)
    const [oh, om] = checkOut.split(':').map(Number)
    const mins = oh * 60 + om - (ih * 60 + im)
    if (mins <= 0) return '--h --m'
    return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`
  }, [checkIn, checkOut])

  // GPS data
  const lat    = attendance?.check_in_latitude
  const lng    = attendance?.check_in_longitude
  const hasGps = lat != null && lng != null
  const mapCenter = hasGps ? { lat: Number(lat), lng: Number(lng) } : { lat: 11.5564, lng: 104.9282 }

  // Build history from logs or fall back to synthetic records
  const history = attendance?.logs?.length
    ? attendance.logs
    : [
        attendance?.check_in_at  && { id: 1, action: 'Checked In',  value: attendance.check_in_at,  editor: 'System', reason: 'Employee check-in via app',    ts: attendance.check_in_at  },
        attendance?.check_out_at && { id: 2, action: 'Checked Out', value: attendance.check_out_at, editor: 'System', reason: 'Employee check-out via app',   ts: attendance.check_out_at },
      ].filter(Boolean)

  // File handling
  const addFiles = (e) => setAttachments((p) => [...p, ...Array.from(e.target.files || [])])
  const removeFile = (i) => setAttachments((p) => p.filter((_, idx) => idx !== i))

  const openDatePicker = () => {
    const input = dateInputRef.current
    if (!input) return

    if (typeof input.showPicker === 'function') {
      try {
        input.showPicker()
        return
      } catch {
        // Fall back to focus/click for browsers that restrict showPicker.
      }
    }

    input.focus()
    input.click()
  }

  const openInputPicker = (input) => {
    if (!input) return

    if (typeof input.showPicker === 'function') {
      try {
        input.showPicker()
        return
      } catch {
        // Fall back to focus/click for browsers that restrict showPicker.
      }
    }

    input.focus()
    input.click()
  }

  // Submit
  const handleSave = async () => {
    if (!date) { setError('Please select an attendance date.'); return }
    if (!reason.trim()) { setError('Please enter a reason for this attendance edit.'); return }
    const parsedDeductionAmount = deductionAmount === '' ? null : Number(deductionAmount)
    if (parsedDeductionAmount !== null && (!Number.isFinite(parsedDeductionAmount) || parsedDeductionAmount < 0)) {
      setError('Please enter a valid deduction amount.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const changes = {
        attendance_date: date,
        check_in_at: checkIn ? `${date} ${checkIn}:00` : null,
        check_out_at: checkOut ? `${date} ${checkOut}:00` : null,
        status,
        type,
        deduction_amount: parsedDeductionAmount,
        deduction_reason: deductionReason.trim() || null,
      }

      if (attendance?.synthetic_absent) {
        await api.post('/attendance/manual-edit', {
          employee_id: attendance.employee_id || attendance.employee?.id,
          changes,
          reason,
        })
      } else {
        await api.patch(`/attendance/${attendance?.id}/edit`, {
          changes,
          reason,
        })
      }
      onSaved()
    } catch (ex) {
      setError(apiError(ex))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:max-w-3xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>

        {/* ── Modal header ── */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <Clock size={19} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold tracking-tight text-slate-950 dark:text-white">Edit Attendance</h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">Update check-in, status, or deduction with audit log</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* ── Scrollable body ── */}
        <div className="flex-1 overflow-y-auto px-5 py-4">

          {/* Employee summary card */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-gradient-to-r from-slate-50 to-white p-3.5 dark:border-slate-800 dark:from-slate-800/60 dark:to-slate-900 sm:flex-row sm:items-center">
            <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-base font-bold text-white ring-2 ring-white dark:ring-slate-800">
              {employee.photo_url
                ? <img src={employee.photo_url} alt={employeeName} className="h-full w-full object-cover" />
                : initials(employeeName)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-bold text-slate-950 dark:text-white">{employeeName}</p>
                <span className={clsx('rounded-full px-2.5 py-0.5 text-[11px] font-bold', STATUS_BADGE[status] || 'bg-slate-100 text-slate-600')}>
                  {titleCase(status)}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {[employee.employee_code || employee.employee_id, employee.department?.name, employee.position?.name].filter(Boolean).join(' · ') || '—'}
              </p>
            </div>
            <div className="shrink-0 text-left sm:text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Date & Hours</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">
                {date ? new Date(date + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                <span className="ml-2 text-emerald-600 dark:text-emerald-400">{workingHours}</span>
              </p>
            </div>
          </div>

          {/* Tabs */}
          <div className="mt-4 inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
            {[
              ['edit', 'Edit Details', Calendar],
              ['verification', `GPS & History (${history.length})`, MapPin],
            ].map(([key, label, TabIcon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={clsx(
                  'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition',
                  activeTab === key
                    ? 'bg-white text-emerald-700 shadow-xs dark:bg-slate-900 dark:text-emerald-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                )}
              >
                <TabIcon size={14} />
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'edit' ? (
            <>
              {/* ── Attendance Information ── */}
              <ModalSection title="Attendance Information" icon={Calendar}>
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Attendance Date" required>
                    <div className="relative">
                      <input
                        ref={dateInputRef}
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className={clsx(inputCls, 'pr-10')}
                      />
                      <button
                        type="button"
                        onClick={openDatePicker}
                        className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-emerald-600 dark:hover:bg-slate-800"
                        aria-label="Open attendance date picker"
                      >
                        <Calendar size={15} />
                      </button>
                    </div>
                  </Field>

                  <Field label="Check In Time" required>
                    <div className="relative">
                      <input
                        ref={checkInInputRef}
                        type="time"
                        value={checkIn}
                        onChange={(e) => setCheckIn(e.target.value)}
                        className={clsx(inputCls, 'pr-10')}
                      />
                      <button
                        type="button"
                        onClick={() => openInputPicker(checkInInputRef.current)}
                        className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-emerald-600 dark:hover:bg-slate-800"
                        aria-label="Open check in time picker"
                      >
                        <Clock size={15} />
                      </button>
                    </div>
                  </Field>

                  <Field label="Check Out Time">
                    <div className="relative">
                      <input
                        ref={checkOutInputRef}
                        type="time"
                        value={checkOut}
                        onChange={(e) => setCheckOut(e.target.value)}
                        className={clsx(inputCls, 'pr-10')}
                      />
                      <button
                        type="button"
                        onClick={() => openInputPicker(checkOutInputRef.current)}
                        className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-emerald-600 dark:hover:bg-slate-800"
                        aria-label="Open check out time picker"
                      >
                        <Clock size={15} />
                      </button>
                    </div>
                  </Field>

                  <Field label="Attendance Status" required>
                    <div className="relative">
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                        className={clsx(inputCls, 'appearance-none pr-8')}
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      <span className={clsx('pointer-events-none absolute right-3 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full', {
                        'bg-emerald-500': status === 'present',
                        'bg-amber-500':   status === 'late',
                        'bg-red-500':     status === 'absent',
                        'bg-blue-500':    status === 'leave',
                        'bg-violet-500':  status === 'missing_checkout',
                      })} />
                    </div>
                  </Field>

                  <Field label="Attendance Type" required>
                    <select
                      value={type}
                      onChange={(e) => setType(e.target.value)}
                      className={inputCls}
                    >
                      {TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Deduction Amount">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={deductionAmount}
                      onChange={(e) => setDeductionAmount(e.target.value)}
                      className={inputCls}
                      placeholder="0.00"
                    />
                  </Field>

                  <div className="sm:col-span-2 lg:col-span-3">
                    <Field label="Deduction Reason">
                      <input
                        type="text"
                        value={deductionReason}
                        onChange={(e) => setDeductionReason(e.target.value)}
                        className={inputCls}
                        placeholder="Optional reason for deduction..."
                      />
                    </Field>
                  </div>
                </div>
              </ModalSection>

              {/* ── Edit Reason & Attachment ── */}
              <ModalSection title="Edit Reason & Attachment" icon={FileText}>
                <div className="space-y-3">
                  <Field label="Reason for Edit" required>
                    <textarea
                      rows={2}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Explain why this attendance record is being updated..."
                      className={clsx(inputCls, 'h-auto resize-none py-2.5 leading-relaxed')}
                    />
                  </Field>

                  <div>
                    <input
                      ref={fileRef}
                      type="file"
                      multiple
                      accept="image/*,.pdf,.doc,.docx"
                      className="hidden"
                      onChange={addFiles}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="inline-flex h-9 items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-600 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
                      >
                        <Upload size={14} />
                        Attach Proof (Optional)
                      </button>
                      <span className="text-[11px] text-slate-400">JPG, PNG, PDF, DOC · Max 10 MB</span>
                    </div>

                    {attachments.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {attachments.map((file, i) => (
                          <div key={i} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800">
                            <FileText size={13} className="text-emerald-600" />
                            <span className="max-w-40 truncate font-semibold text-slate-700 dark:text-slate-200">{file.name}</span>
                            <button type="button" onClick={() => removeFile(i)} className="text-slate-400 hover:text-rose-500">
                              <X size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </ModalSection>
            </>
          ) : (
            <>
              {/* ── GPS & Verification ── */}
              <ModalSection title="GPS & Verification" icon={MapPin}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <GpsCard
                    icon={MapPin}
                    label="GPS Status"
                    value={hasGps ? 'Verified' : 'Not Available'}
                    sub={hasGps ? `±${attendance?.check_in_accuracy ?? '?'} m accuracy` : 'No GPS data recorded'}
                    color={hasGps ? 'emerald' : 'slate'}
                  />
                  <GpsCard
                    icon={Building2}
                    label="Distance from Office"
                    value={attendance?.check_in_distance != null ? `${attendance.check_in_distance} m` : '—'}
                    sub={attendance?.branch?.name || 'Main Office'}
                    color="blue"
                  />
                </div>

                <div className="mt-3 h-32 overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-br from-emerald-50 to-blue-50 dark:border-slate-700 dark:from-slate-800 dark:to-slate-850 sm:h-36">
                  {isLoaded && hasGps && import.meta.env.VITE_GOOGLE_MAPS_API_KEY ? (
                    <GoogleMap
                      mapContainerClassName="h-full w-full"
                      center={mapCenter}
                      zoom={15}
                      options={{ disableDefaultUI: true, gestureHandling: 'none' }}
                    >
                      <MarkerF position={mapCenter} />
                    </GoogleMap>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
                      <MapPin size={24} className="text-emerald-400" />
                      <p className="text-xs font-semibold">
                        {hasGps ? `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}` : 'No GPS coordinates recorded'}
                      </p>
                    </div>
                  )}
                </div>

                {attendance?.photo_url && (
                  <div className="mt-3 flex items-center gap-3 rounded-xl bg-emerald-50/70 p-2.5 dark:bg-emerald-900/20">
                    <img src={attendance.photo_url} alt="Check-in selfie" className="h-14 w-14 rounded-xl border border-slate-200 object-cover dark:border-slate-700" />
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        <Camera size={12} /> Face Verified
                      </p>
                      <p className="mt-0.5 text-xs text-emerald-600/80 dark:text-emerald-500">
                        Selfie captured at check-in · {formatTime(attendance.check_in_at)}
                      </p>
                    </div>
                  </div>
                )}
              </ModalSection>

              {/* ── Edit History / Timeline ── */}
              <ModalSection title="Edit History" icon={History}>
                {history.length === 0 ? (
                  <p className="py-3 text-center text-xs text-slate-400 dark:text-slate-500">No edit history recorded.</p>
                ) : (
                  <div className="space-y-0">
                    {history.map((log, i) => (
                      <div key={log.id || i} className="relative flex gap-3 pb-4 last:pb-0">
                        <div className="flex flex-col items-center">
                          <div className="z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-100 ring-4 ring-white dark:bg-emerald-900/40 dark:ring-slate-900">
                            <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
                          </div>
                          {i < history.length - 1 && <div className="mt-1 w-px flex-1 bg-slate-200 dark:bg-slate-700" />}
                        </div>
                        <div className="min-w-0 flex-1 pt-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-bold text-slate-900 dark:text-white">{log.action}</p>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                              {log.editor || 'System'}
                            </span>
                          </div>
                          {(log.reason || log.sub) && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{log.reason || log.sub}</p>}
                          <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">{formatTime(log.ts || log.timestamp || log.created_at)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ModalSection>
            </>
          )}

          {/* Error */}
          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-rose-50 p-3 text-sm font-medium text-rose-700 dark:bg-rose-950/30 dark:text-rose-400">
              <XCircle size={15} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* ── Sticky footer ── */}
        <div className="shrink-0 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck size={14} className="text-emerald-500" />
              All attendance edits are permanently audit logged
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="flex h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {saving
                  ? <><Loader2 size={15} className="animate-spin" /> Saving…</>
                  : <><CheckCircle2 size={15} /> Save Changes</>
                }
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}

// ── Sub-components ────────────────────────────────────────────────────────────

function ModalSection({ title, icon: Icon, children }) {
  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center gap-2.5">
        <div className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-100 dark:bg-emerald-900/30">
          <Icon size={14} className="text-emerald-600 dark:text-emerald-400" />
        </div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800/30 sm:p-4">
        {children}
      </div>
    </div>
  )
}

function Field({ label, required = false, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
        {label}
        {required && <span className="ml-0.5 text-red-500"> *</span>}
      </label>
      {children}
    </div>
  )
}

const GPS_COLORS = {
  emerald: {
    wrap: 'bg-emerald-50 dark:bg-emerald-900/20',
    icon: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    val:  'text-emerald-700 dark:text-emerald-400',
  },
  blue: {
    wrap: 'bg-blue-50 dark:bg-blue-900/20',
    icon: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
    val:  'text-blue-700 dark:text-blue-400',
  },
  slate: {
    wrap: 'bg-slate-50 dark:bg-slate-800',
    icon: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400',
    val:  'text-slate-600 dark:text-slate-400',
  },
}

function GpsCard({ icon: Icon, label, value, sub, color }) {
  const c = GPS_COLORS[color] || GPS_COLORS.slate
  return (
    <div className={clsx('rounded-xl p-3 sm:min-h-24', c.wrap)}>
      <div className={clsx('grid h-8 w-8 place-items-center rounded-lg', c.icon)}>
        <Icon size={15} />
      </div>
      <p className="mt-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>
      <p className={clsx('truncate text-sm font-bold', c.val)}>{value}</p>
      <p className="truncate text-[11px] text-slate-400 dark:text-slate-500">{sub}</p>
    </div>
  )
}
