import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bell, CalendarDays, Check, ChevronDown, ChevronRight, Clock, Download,
  FileText, Paperclip, Pencil, Plus, RefreshCw, Search,
  Send, SlidersHorizontal, Trash2, UploadCloud, UserRound, X, XCircle,
} from 'lucide-react'
import clsx from 'clsx'
import { newRequestForm, REQUEST_CATEGORIES, PERMISSION_REQUEST_TYPES, requestTypeMeta } from '../constants/permissionRequestTypes'
import { ReportRecordCard, ResponsiveReportTable } from '../components/reports/ResponsiveReportTable'
import { api, permissionRequestService } from '../services/api'
import { apiError, canAccess, employeeFullName, titleCase } from '../utils/format'

// ─── helpers ────────────────────────────────────────────────────────────────

function fmtDate(iso) {
  if (!iso || iso === '-') return '-'
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function fmtDateRange(start, end) {
  if (!start) return '-'
  const a = fmtDate(start)
  const b = end ? fmtDate(end) : a
  return a === b ? a : `${a} – ${b}`
}

function fmtDuration(start, end) {
  if (!start) return '-'
  const a = new Date(start), b = end ? new Date(end) : new Date(start)
  const days = Math.round((b - a) / 86400000) + 1
  return days === 1 ? '1 Day' : `${days} Days`
}

function fmtRequestDuration(row) {
  if (row.duration_type === 'hours' && isSingleTimeRequest(row.type)) {
    return row.request_time || row.start_time || '-'
  }

  if (row.duration_type === 'hours') {
    const from = row.start_time || row.request_time || '-'
    const to = row.end_time || '-'
    return `${from} - ${to}`
  }

  if (isDayRangeRequest(row.type) && row.duration_type === 'single_day') {
    const part = row.day_part || 'Full Day'
    const time = part === 'Half Day' && (row.request_time || row.start_time) ? `, go to work ${row.request_time || row.start_time}` : ''
    return `${part}${time}`
  }

  const returnDate = row.return_date ? `, expected return ${fmtDate(row.return_date)}` : ''
  return `${fmtDuration(row.request_date, row.request_date_end)}${returnDate}`
}

function calcDays(start, end) {
  if (!start || !end) return 0
  const a = new Date(`${start}T00:00:00`)
  const b = new Date(`${end}T00:00:00`)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return 0
  return Math.round((b - a) / 86400000) + 1
}

function calcHours(start, end) {
  if (!start || !end || end <= start) return 0
  const [sh, sm] = start.split(':').map(Number)
  const [eh, em] = end.split(':').map(Number)
  return Math.round((((eh * 60 + em) - (sh * 60 + sm)) / 60) * 100) / 100
}

function durationControlOf(type) {
  return type?.durationControl ?? type?.duration_control ?? 'any'
}

function maxHoursOf(type) {
  const value = type?.maxHours ?? type?.max_hours
  return value === null || value === undefined || value === '' ? null : Number(value)
}

function allowedTimesOf(type) {
  const value = type?.allowedTimes ?? type?.allowed_times
  return value === null || value === undefined || value === '' ? 0 : Number(value)
}

function limitTypeOf(type) {
  return type?.limitType ?? type?.limit_type ?? 'per_month'
}

function deductionAmountOf(type) {
  const value = type?.deductionAmount ?? type?.deduction_amount
  return value === null || value === undefined || value === '' ? 0 : Number(value)
}

function limitLabelOf(limitType) {
  if (limitType === 'per_year') return 'year'
  return limitType === 'per_day' ? 'day' : 'month'
}

function limitPeriodLabelOf(limitType) {
  if (limitType === 'per_year') return 'per year'
  return limitType === 'per_day' ? 'per day' : 'per month'
}

function sameLimitPeriod(requestDate, rowDate, limitType) {
  if (!requestDate || !rowDate) return false
  if (limitType === 'per_day') return isoDay(rowDate) === isoDay(requestDate)
  if (limitType === 'per_year') return isoDay(rowDate).slice(0, 4) === isoDay(requestDate).slice(0, 4)
  return isoDay(rowDate).slice(0, 7) === isoDay(requestDate).slice(0, 7)
}

function permissionUsageMeta(type, requests, employeeId, requestDate, ignoreId = null) {
  if (!type) {
    return { allowed: 0, used: 0, remaining: 0, deduction: 0, overLimitAction: 'block', limitType: 'per_month', isOverFreeLimit: false, isBlocked: false }
  }

  const allowed = allowedTimesOf(type)
  const limitType = limitTypeOf(type)
  const deduction = deductionAmountOf(type)
  const overLimitAction = type.overLimitAction ?? type.over_limit_action ?? (deduction > 0 ? 'deduct' : 'block')
  const used = requests.filter((req) => {
    if (ignoreId && req.dbId === ignoreId) return false
    if (employeeId && req.employeeId !== employeeId) return false
    if (req.type !== type.name) return false
    if (!['Pending', 'Approved'].includes(req.status)) return false
    return sameLimitPeriod(requestDate, req.date, limitType)
  }).length
  const remaining = Math.max(0, allowed - used)
  const isOverFreeLimit = used >= allowed

  return {
    allowed,
    used,
    remaining,
    deduction: overLimitAction === 'deduct' ? deduction : 0,
    overLimitAction,
    limitType,
    isOverFreeLimit,
    isBlocked: isOverFreeLimit && overLimitAction === 'block',
  }
}

function isSingleTimeRequest(type) {
  return ['Late Check In', 'Early Check Out'].includes(type)
}

function isDateOnlyRequest(type) {
  return ['Missing Check In', 'Missing Check Out'].includes(type)
}

function isDayRangeRequest(type) {
  return ['Day Off', 'Personal Leave'].includes(type)
}

function normalizeDurationForType(type, durationType, durationControl = 'any') {
  if (isDateOnlyRequest(type)) return 'single_day'
  if (isDayRangeRequest(type)) {
    return ['single_day', 'multiple_day'].includes(durationType) ? durationType : 'single_day'
  }
  return durationControl === 'any' ? durationType : durationControl
}

function durationOptionsForType(type, durationControl = 'any') {
  const options = [
    { id: 'single_day', label: 'Single Day', icon: CalendarDays },
    { id: 'multiple_day', label: 'Multiple Day', icon: CalendarDays },
    { id: 'hours', label: 'Hours', icon: Clock },
  ]
  if (isDayRangeRequest(type)) return options.filter((item) => item.id !== 'hours')
  if (durationControl === 'any') return options
  return options.filter((item) => item.id === durationControl)
}

function durationControlLabel(control) {
  if (control === 'single_day') return 'Single Day'
  if (control === 'multiple_day') return 'Multiple Day'
  if (control === 'hours') return 'Hours'
  return 'Any Duration'
}

const CORE_PERMISSION_TYPES = PERMISSION_REQUEST_TYPES.map((type, index) => ({
  id: type.id,
  name: type.id,
  color: {
    'Late Check In': '#0ea5e9',
    'Early Check Out': '#f59e0b',
    'Day Off': '#8b5cf6',
    'Missing Check In': '#8b5cf6',
    'Missing Check Out': '#d946ef',
    'Personal Leave': '#f97316',
  }[type.id] || '#10b981',
  description: type.desc,
  duration_control: type.id === 'Late Check In' || type.id === 'Early Check Out'
    ? 'hours'
    : type.id === 'Missing Check In' || type.id === 'Missing Check Out'
      ? 'single_day'
    : 'any',
  max_hours: type.id === 'Late Check In' || type.id === 'Early Check Out' ? 2 : null,
  is_active: true,
  sort_order: index,
}))

function normalizePermissionTypes(rows = []) {
  const byName = new Map(CORE_PERMISSION_TYPES.map((type) => [type.name, type]))

  rows.forEach((row) => {
    if (!row?.name) return
    const existing = byName.get(row.name)
    byName.set(row.name, {
      ...existing,
      ...row,
      id: row.id ?? existing?.id ?? row.name,
      name: row.name,
      description: row.description || existing?.description || '',
      duration_control: row.duration_control ?? existing?.duration_control ?? 'any',
      max_hours: row.max_hours ?? existing?.max_hours ?? null,
      color: row.color || existing?.color || '#10b981',
      is_active: row.is_active ?? existing?.is_active ?? true,
      sort_order: existing?.sort_order ?? rows.length,
    })
  })

  return Array.from(byName.values())
    .filter((type) => type.is_active !== false)
    .sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99))
}

function fmtSubmittedAt(iso) {
  if (!iso) return { date: '-', time: '-' }
  const dt = new Date(iso)
  return {
    date: dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    time: dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
  }
}

function isoDay(v) { return v?.slice?.(0, 10) || v || '' }

function nextDate(iso) {
  if (!iso) return ''
  const date = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(date.getTime())) return iso
  date.setDate(date.getDate() + 1)
  return date.toISOString().slice(0, 10)
}

function mapApiRequest(row) {
  const s = fmtSubmittedAt(row.created_at)
  const r = fmtSubmittedAt(row.reviewed_at || (row.status !== 'pending' ? row.updated_at : null))
  return {
    dbId: row.id,
    id: row.request_code,
    employeeId: row.employee_id,
    employeeName: employeeFullName(row.employee),
    replacementEmployeeId: row.replacement_employee_id || '',
    replacementName: row.replacement_employee ? employeeFullName(row.replacement_employee) : 'None',
    department: row.employee?.department?.name || '-',
    type: row.type,
    date: row.request_date,
    dateEnd: row.request_date_end || row.request_date,
    returnDate: row.return_date || null,
    dateRange: fmtDateRange(row.request_date, row.request_date_end),
    duration: fmtRequestDuration(row),
    time: row.request_time || null,
    startTime: row.start_time || row.request_time || null,
    endTime: row.end_time || null,
    durationType: row.duration_type || 'single_day',
    dayPart: row.day_part || null,
    totalHours: row.total_hours || null,
    totalDays: row.total_days || null,
    reason: row.reason,
    note: row.note || null,
    attachmentPath: row.attachment_path || null,
    attachmentName: row.attachment_name || null,
    status: titleCase(row.status),
    submittedAt: s.date,
    submittedTime: s.time,
    createdAt: row.created_at,
    approvedBy: row.reviewer?.name || (row.status === 'pending' ? null : 'Admin'),
    reviewedAt: row.reviewed_at,
    reviewedDate: r.date,
    reviewedTime: r.time,
    notes: row.admin_notes || null,
    emergency: Boolean(row.is_emergency),
  }
}

function groupByMonth(requests) {
  const groups = {}
  requests.forEach((r) => {
    const key = r.date
      ? new Date(r.date).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      : 'Unknown'
    if (!groups[key]) groups[key] = []
    groups[key].push(r)
  })
  return Object.entries(groups)
}

const TYPE_COLORS = {
  'Late Check In':      { bg: 'bg-sky-100 dark:bg-sky-950/40',         text: 'text-sky-600 dark:text-sky-400',         dot: 'bg-sky-500' },
  'Early Check Out':    { bg: 'bg-amber-100 dark:bg-amber-950/40',     text: 'text-amber-600 dark:text-amber-400',     dot: 'bg-amber-500' },
  'Day Off':            { bg: 'bg-violet-100 dark:bg-violet-950/40',   text: 'text-violet-600 dark:text-violet-400',   dot: 'bg-violet-500' },
  'Missing Check In':   { bg: 'bg-violet-100 dark:bg-violet-950/40',   text: 'text-violet-600 dark:text-violet-400',   dot: 'bg-violet-500' },
  'Personal Leave':     { bg: 'bg-orange-100 dark:bg-orange-950/40',   text: 'text-orange-600 dark:text-orange-400',   dot: 'bg-orange-500' },
}

function typeColor(type) {
  return TYPE_COLORS[type] || TYPE_COLORS['Personal Leave']
}

const STATUS_STYLES = {
  Pending:   'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:ring-amber-900/60',
  Approved:  'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:ring-emerald-900/60',
  Rejected:  'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:ring-rose-900/60',
  Cancelled: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
}

const REASON_OPTIONS = [
  'Personal matter',
  'Family matter',
  'Sick / health reason',
  'Traffic issue',
  'Customer visit',
  'Company task',
  'Emergency',
  'Other',
]

function StatusBadge({ status }) {
  return (
    <span className={clsx('inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-bold ring-1', STATUS_STYLES[status] || STATUS_STYLES.Pending)}>
      {status}
    </span>
  )
}

function StatusChoice({ value, onChange }) {
  const options = [
    { status: 'Pending', Icon: Clock, tone: 'amber' },
    { status: 'Approved', Icon: Check, tone: 'emerald' },
    { status: 'Rejected', Icon: XCircle, tone: 'rose' },
    { status: 'Cancelled', Icon: X, tone: 'slate' },
  ]

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {options.map(({ status, Icon, tone }) => {
        const selected = value === status
        return (
          <button
            key={status}
            type="button"
            onClick={() => onChange(status)}
            className={clsx(
              'flex h-10 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold transition sm:text-sm',
              selected && tone === 'emerald' && 'border-emerald-500 bg-emerald-50 text-emerald-700 shadow-2xs dark:border-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-300',
              selected && tone === 'rose' && 'border-rose-500 bg-rose-50 text-rose-700 shadow-2xs dark:border-rose-600 dark:bg-rose-950/30 dark:text-rose-300',
              selected && tone === 'amber' && 'border-amber-500 bg-amber-50 text-amber-700 shadow-2xs dark:border-amber-600 dark:bg-amber-950/30 dark:text-amber-300',
              selected && tone === 'slate' && 'border-slate-400 bg-slate-100 text-slate-800 shadow-2xs dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100',
              !selected && 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300',
            )}
          >
            <Icon size={15} className={clsx(
              selected && tone === 'emerald' && 'text-emerald-600 dark:text-emerald-400',
              selected && tone === 'rose' && 'text-rose-600 dark:text-rose-400',
              selected && tone === 'amber' && 'text-amber-600 dark:text-amber-400',
              selected && tone === 'slate' && 'text-slate-600 dark:text-slate-300',
              !selected && 'text-slate-400',
            )} />
            <span>{status}</span>
          </button>
        )
      })}
    </div>
  )
}

// ─── main component ──────────────────────────────────────────────────────────

export default function PermissionRequestsPage({ user, pendingRequestType, onClearPendingRequest }) {
  const employeeId = user?.employee?.id ?? null
  const canViewAll = canAccess(user, ['requests.view_all'])
  const canApprove = canAccess(user, ['requests.approve'])
  const canSubmit  = canAccess(user, ['requests.create'])

  const [requests, setRequests]       = useState([])
  const [loading, setLoading]         = useState(true)
  const [selected, setSelected]       = useState(null)
  const [notice, setNotice]           = useState({ text: '', ok: true })
  const [statusTab, setStatusTab]     = useState('All')
  const [typeFilter, setTypeFilter]   = useState('')
  const [deptFilter, setDeptFilter]   = useState('')
  const [search, setSearch]           = useState('')
  const [dateFrom, setDateFrom]       = useState('')
  const [dateTo, setDateTo]           = useState('')
  const [showTypePicker, setShowTypePicker] = useState(false)
  const [showForm, setShowForm]             = useState(false)
  const [editingId, setEditingId]           = useState(null)
  const [submitting, setSubmitting]         = useState(false)
  const [statusConfirm, setStatusConfirm]   = useState(null)
  const [statusReason, setStatusReason]     = useState('')
  const [statusSubmitting, setStatusSubmitting] = useState(false)
  const [cancelConfirm, setCancelConfirm]   = useState(null)
  const [cancelReason, setCancelReason]     = useState('')
  const [cancelSubmitting, setCancelSubmitting] = useState(false)
  const [form, setForm]               = useState(() => newRequestForm('Late Check In'))
  const [replacementOptions, setReplacementOptions] = useState([])
  const [permissionTypes, setPermissionTypes]       = useState(() => normalizePermissionTypes())
  const [showMobileDetail, setShowMobileDetail] = useState(false)

  const notify = (text, ok = true) => {
    setNotice({ text, ok })
    window.setTimeout(() => setNotice({ text: '', ok: true }), 3000)
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await permissionRequestService.list()
      setRequests(rows.map(mapApiRequest))
    } catch (err) {
      notify(apiError(err), false)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const loadPermissionTypes = useCallback((date) => {
    api.get('/permission-types', { params: date ? { date } : {} })
      .then((res) => setPermissionTypes(normalizePermissionTypes(res.data?.data ?? res.data ?? [])))
      .catch(() => setPermissionTypes(normalizePermissionTypes()))
  }, [])

  useEffect(() => {
    loadPermissionTypes(form.date)
  }, [loadPermissionTypes, form.date])

  useEffect(() => {
    if (!canSubmit) return
    permissionRequestService.replacements()
      .then(setReplacementOptions)
      .catch(() => setReplacementOptions([]))
  }, [canSubmit])

  useEffect(() => {
    if (!pendingRequestType) return
    setForm(newRequestForm(pendingRequestType))
    setEditingId(null)
    setShowForm(true)
    onClearPendingRequest?.()
  }, [pendingRequestType]) // eslint-disable-line

  // ── derived ──────────────────────────────────────────────────────────────

  const departments = useMemo(() => {
    const set = new Set(requests.map((r) => r.department).filter((d) => d && d !== '-'))
    return [...set].sort()
  }, [requests])

  const filtered = useMemo(() => {
    return requests.filter((r) => {
      if (statusTab !== 'All' && r.status !== statusTab) return false
      if (typeFilter && r.type !== typeFilter) return false
      if (deptFilter && r.department !== deptFilter) return false
      if (search) {
        const q = search.toLowerCase()
        if (!r.employeeName?.toLowerCase().includes(q) && !r.type.toLowerCase().includes(q) && !r.id?.toLowerCase().includes(q)) return false
      }
      if (dateFrom && isoDay(r.dateEnd) < dateFrom) return false
      if (dateTo && isoDay(r.date) > dateTo) return false
      return true
    })
  }, [requests, statusTab, typeFilter, deptFilter, search, dateFrom, dateTo])

  const stats = useMemo(() => {
    const total = requests.length
    const totalPending = requests.filter((r) => r.status === 'Pending').length
    const cats = Object.entries(REQUEST_CATEGORIES).map(([label, types]) => ({
      label,
      count: requests.filter((r) => types.includes(r.type)).length,
      pending: requests.filter((r) => types.includes(r.type) && r.status === 'Pending').length,
    }))
    return { cats, total, totalPending }
  }, [requests])


  // ── actions ──────────────────────────────────────────────────────────────

  const defaultType = () => permissionTypes[0]?.name || 'Late Check In'

  const openForm = (type) => {
    setForm(newRequestForm(type || defaultType()))
    setEditingId(null)
    setShowTypePicker(false)
    setShowForm(true)
  }

  const openEdit = (req) => {
    setForm({
      type: req.type,
      replacementEmployeeId: req.replacementEmployeeId || '',
      reasonType: REASON_OPTIONS.includes(req.reason) ? req.reason : 'Other',
      durationType: req.durationType || 'single_day',
      date: isoDay(req.date),
      dateEnd: isoDay(req.dateEnd || req.date),
      returnDate: isoDay(req.returnDate || nextDate(isoDay(req.dateEnd || req.date))),
      time: req.startTime || req.time || '',
      timeTo: req.endTime || '',
      dayPart: req.dayPart || 'Full Day',
      totalDays: req.totalDays || calcDays(isoDay(req.date), isoDay(req.dateEnd || req.date)),
      totalHours: req.totalHours || calcHours(req.startTime || req.time, req.endTime),
      reason: req.reason,
      note: req.note || '',
      status: req.status || 'Pending',
      attachment: null,
      gps: '',
      emergency: req.emergency,
    })
    setEditingId(req.dbId)
    setShowForm(true)
  }

  const submitRequest = async (e) => {
    e.preventDefault()
    if (submitting) return
    const reason = form.reason || form.reasonType
    const startDate = form.date
    const dateOnlyRequest = isDateOnlyRequest(form.type)
    const dayRangeRequest = isDayRangeRequest(form.type)
    const effectiveDurationType = dateOnlyRequest ? 'single_day' : (dayRangeRequest ? normalizeDurationForType(form.type, form.durationType) : form.durationType)
    const endDate = effectiveDurationType === 'multiple_day' ? (form.dateEnd || form.date) : form.date
    const returnDate = effectiveDurationType === 'multiple_day' ? (form.returnDate || nextDate(endDate)) : ''
    const totalDays = effectiveDurationType === 'multiple_day' ? calcDays(startDate, endDate) : 1
    const singleTimeRequest = isSingleTimeRequest(form.type)
    const totalHours = effectiveDurationType === 'hours' && !singleTimeRequest ? calcHours(form.time, form.timeTo) : null

    if (!form.type || !reason || !startDate) {
      notify('Please complete all required fields.', false)
      return
    }
    if (effectiveDurationType === 'hours' && singleTimeRequest && !form.time) {
      notify('Please select the requested attendance time.', false)
      return
    }
    if (effectiveDurationType === 'hours' && !singleTimeRequest && (!form.time || !form.timeTo || totalHours <= 0)) {
      notify('Please select a valid start time and end time.', false)
      return
    }
    if (dayRangeRequest && effectiveDurationType === 'single_day' && form.dayPart === 'Half Day' && !form.time) {
      notify('Please select the departure time for the half-day request.', false)
      return
    }
    if (dayRangeRequest && effectiveDurationType === 'multiple_day' && !form.dateEnd) {
      notify('Please select the leave end date.', false)
      return
    }
    if (dayRangeRequest && effectiveDurationType === 'multiple_day' && (!returnDate || returnDate <= endDate)) {
      notify('Please select an expected return date after the final leave date.', false)
      return
    }
    const selectedType = permissionTypes.find((pt) => pt.name === form.type)
    const durationControl = durationControlOf(selectedType)
    const maxHours = maxHoursOf(selectedType)
    const allowance = permissionUsageMeta(selectedType, requests, employeeId, startDate, editingId)
    if (allowance.isBlocked) {
      notify(`${form.type} allowance has already been used for this ${limitLabelOf(allowance.limitType)}.`, false)
      return
    }
    if (!dateOnlyRequest && !dayRangeRequest && durationControl !== 'any' && effectiveDurationType !== durationControl) {
      notify(`${form.type} must use ${durationControl.replace('_', ' ')} duration.`, false)
      return
    }
    if (durationControl === 'hours' && !singleTimeRequest && maxHours && totalHours > maxHours) {
      notify(`${form.type} cannot be more than ${maxHours} hour(s).`, false)
      return
    }

    const payload = new FormData()
    payload.append('type', form.type)
    payload.append('replacement_employee_id', '')
    payload.append('request_date', startDate)
    payload.append('request_date_end', endDate)
    payload.append('return_date', returnDate)
    payload.append('duration_type', effectiveDurationType)
    payload.append('reason', reason)
    payload.append('note', form.note || '')
    payload.append('is_emergency', form.emergency ? '1' : '0')
    if (editingId && canApprove && form.status) {
      payload.append('status', form.status.toLowerCase())
    }

    if (effectiveDurationType === 'hours') {
      payload.append('request_time', form.time)
      payload.append('start_time', form.time)
      payload.append('end_time', singleTimeRequest ? '' : form.timeTo)
      payload.append('total_hours', singleTimeRequest ? '' : String(totalHours))
    } else if (effectiveDurationType === 'multiple_day') {
      payload.append('total_days', String(totalDays))
    } else {
      payload.append('day_part', form.dayPart || 'Full Day')
      payload.append('request_time', dayRangeRequest && form.dayPart === 'Half Day' ? form.time : '')
      payload.append('start_time', dayRangeRequest && form.dayPart === 'Half Day' ? form.time : '')
      payload.append('total_days', '1')
    }

    if (form.attachment) {
      payload.append('attachment', form.attachment)
    }
    setSubmitting(true)
    try {
      if (editingId) {
        await permissionRequestService.update(editingId, payload)
        notify('Request updated.')
      } else {
        await permissionRequestService.create(payload)
        notify(`${form.type} request submitted successfully.`)
      }
      setShowForm(false)
      setEditingId(null)
      await load()
    } catch (err) {
      notify(apiError(err), false)
    } finally {
      setSubmitting(false)
    }
  }

  const deleteRequest = (req) => {
    setCancelConfirm(req)
    setCancelReason('')
  }

  const confirmCancelRequest = async () => {
    if (!cancelConfirm || cancelSubmitting) return
    const reason = cancelReason.trim()
    if (!reason) {
      notify('Please enter the reason for cancelling this request.', false)
      return
    }
    setCancelSubmitting(true)
    try {
      await permissionRequestService.cancel(cancelConfirm.dbId, reason)
      if (selected?.dbId === cancelConfirm.dbId) {
        setSelected(null)
        setShowMobileDetail(false)
      }
      setCancelConfirm(null)
      setCancelReason('')
      notify('Request status changed to Cancelled.')
      await load()
    } catch (err) {
      notify(apiError(err), false)
    } finally {
      setCancelSubmitting(false)
    }
  }

  const requestStatusChange = (req, status) => {
    setStatusConfirm({ req, status })
    setStatusReason('')
  }

  const updateStatus = async (req, status) => {
    if (statusSubmitting) return
    const adminNotes = statusReason.trim()
    if (!adminNotes) {
      notify(`Please enter the reason why HR ${status === 'Approved' ? 'approves' : 'rejects'} this request.`, false)
      return
    }
    setStatusSubmitting(true)
    try {
      const updated = await permissionRequestService.updateStatus(req.dbId, { status: status.toLowerCase(), admin_notes: adminNotes })
      const mapped = mapApiRequest(updated)
      setSelected(mapped)
      notify(`Request ${status.toLowerCase()}.`)
      setStatusConfirm(null)
      setStatusReason('')
      await load()
    } catch (err) {
      notify(apiError(err), false)
    } finally {
      setStatusSubmitting(false)
    }
  }

  const selectRow = (req) => {
    setSelected(req)
    setShowMobileDetail(true)
  }

  const resetFilters = () => {
    setTypeFilter(''); setDeptFilter(''); setDateFrom(''); setDateTo(''); setSearch('')
  }

  const applyFilters = () => {} // filters are reactive, nothing to do
  const statusConfirmIsApproval = statusConfirm?.status === 'Approved'
  const statusConfirmAction = statusConfirmIsApproval ? 'approve' : 'reject'
  const statusConfirmEmployee = statusConfirm?.req?.employeeName || 'this employee'

  // ── render ───────────────────────────────────────────────────────────────

  return (
    <div>
      {/* ── Notice ───────────────────────────────────────────────────────── */}
      {notice.text && (
        <div className={clsx(
          'fixed left-1/2 top-20 z-[100] -translate-x-1/2 rounded-xl px-5 py-3 text-sm font-semibold shadow-lg',
          notice.ok
            ? 'bg-emerald-600 text-white'
            : 'bg-rose-600 text-white',
        )}>
          {notice.text}
        </div>
      )}

      {/* ══════════════ DESKTOP & TABLET ══════════════════════════════════════ */}
      <div className="hidden md:block space-y-4">
        {/* Stats row */}
        <div className={clsx('grid grid-cols-2 gap-3', stats.cats.length >= 4 ? 'lg:grid-cols-5' : 'lg:grid-cols-4')}>
          {stats.cats.map(({ label, count, pending }) => (
            <DesktopStatCard key={label} label={label} count={count} pending={pending} />
          ))}
          <DesktopStatCard label="Total Requests" count={stats.total} pending={stats.totalPending} total />
        </div>

        {/* Main content: table */}
        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {/* Tab bar + primary actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-2 dark:border-slate-800">
            <div className="flex flex-wrap gap-1">
              {['All', 'Pending', 'Approved', 'Rejected', 'Cancelled'].map((tab) => {
                const tabCount = tab === 'All' ? requests.length : requests.filter((r) => r.status === tab).length
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusTab(tab)}
                    className={clsx(
                      'inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-bold transition',
                      statusTab === tab
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200',
                    )}
                  >
                    <span>{tab}</span>
                    <span className={clsx(
                      'rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums',
                      statusTab === tab ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-900 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
                    )}>
                      {tabCount}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={load}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-600 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RefreshCw size={14} />
                Refresh
              </button>
              {canSubmit && (
                <button
                  type="button"
                  onClick={() => openForm(defaultType())}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700"
                >
                  <Plus size={15} />
                  New Request
                </button>
              )}
            </div>
          </div>

          {/* Filter bar */}
          <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 bg-slate-50/50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/30">
            <div className="min-w-[190px] flex-1">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-400">Search</label>
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search requests..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>
            <div className="w-full sm:w-44">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-400">Request Type</label>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="">All Types</option>
                {PERMISSION_REQUEST_TYPES.map((t) => <option key={t.id} value={t.id}>{t.id}</option>)}
              </select>
            </div>
            {canViewAll && (
              <div className="w-full sm:w-44">
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-400">Department</label>
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="">All Departments</option>
                  {departments.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            )}
            <div className="w-full sm:w-40">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-400">From Date</label>
              <input
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="w-full sm:w-40">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-400">To Date</label>
              <input
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <X size={13} />
              Reset
            </button>
          </div>

          {/* Table */}
            <ResponsiveReportTable
              loading={loading}
              loadingText="Loading requests..."
              emptyTitle="No requests found."
              rows={filtered}
              rowKey={(req) => req.dbId}
              selectedRowKey={selected?.dbId}
              minWidthClass="min-w-[680px] lg:min-w-[1040px]"
              onRowClick={(req) => setSelected(req)}
              columns={[
                {
                  key: 'no',
                  label: 'No.',
                  align: 'center',
                  nowrap: true,
                  headerClass: 'w-12',
                  render: (_req, idx) => <span className="font-mono text-xs text-slate-400">{idx + 1}</span>,
                },
                {
                  key: 'request',
                  label: 'Request',
                  render: (req) => {
                    const tc = typeColor(req.type)
                    const meta = requestTypeMeta(req.type)
                    const Icon = meta.icon
                    return (
                      <div className="flex items-center gap-3">
                        <div className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', tc.bg, tc.text)}>
                          <Icon size={15} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-900 dark:text-white">{req.type}</p>
                          <p className="whitespace-nowrap font-mono text-[11px] text-slate-400">{req.id}</p>
                        </div>
                      </div>
                    )
                  },
                },
                ...(canViewAll ? [{
                  key: 'employee',
                  label: 'Employee',
                  render: (req) => (
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800 dark:text-slate-100">{req.employeeName}</p>
                      <p className="truncate text-[11px] text-slate-400">{req.department}</p>
                    </div>
                  ),
                }] : []),
                {
                  key: 'duration',
                  label: 'Duration / Date',
                  nowrap: true,
                  render: (req) => (
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-200">{req.dateRange}</p>
                      <p className="text-[11px] text-slate-400">{req.duration}</p>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  label: 'Status',
                  nowrap: true,
                  render: (req) => <StatusBadge status={req.status} />,
                },
                {
                  key: 'requested_on',
                  label: 'Requested On',
                  nowrap: true,
                  desktopOnly: true,
                  render: (req) => (
                    <div>
                      <p className="text-slate-700 dark:text-slate-200">{req.submittedAt}</p>
                      <p className="text-[11px] text-slate-400">{req.submittedTime}</p>
                    </div>
                  ),
                },
                {
                  key: 'updated_by',
                  label: 'Updated By',
                  nowrap: true,
                  desktopOnly: true,
                  render: (req) => (
                    req.approvedBy ? (
                      <div>
                        <p className="font-semibold text-slate-700 dark:text-slate-200">{req.approvedBy}</p>
                        <p className="text-[11px] text-slate-400">
                          {req.reviewedDate !== '-' ? `${req.reviewedDate} · ${req.reviewedTime}` : '-'}
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">-</span>
                    )
                  ),
                },
                {
                  key: 'action',
                  label: 'Action',
                  align: 'right',
                  nowrap: true,
                  render: (req) => {
                    const isOwn = req.employeeId === employeeId
                    const canEdit = canViewAll || (canSubmit && isOwn && req.status === 'Pending')
                    const canCancel = canSubmit && isOwn && req.status === 'Pending'
                    return (
                      <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <ActionBtn label="View" onClick={() => setSelected(req)}>
                          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                          View
                        </ActionBtn>
                        {canEdit && (
                          <ActionBtn label="Edit" success onClick={() => openEdit(req)}>
                            <Pencil size={13} />
                            Edit
                          </ActionBtn>
                        )}
                        {canCancel && (
                          <ActionBtn label="Delete" danger onClick={() => deleteRequest(req)}>
                            <Trash2 size={13} />
                          </ActionBtn>
                        )}
                      </div>
                    )
                  },
                },
              ]}
              renderMobileCard={(req) => (
                <ReportRecordCard
                  title={req.type}
                  subtitle={canViewAll ? `${req.employeeName} · ${req.id}` : req.id}
                  badge={<StatusBadge status={req.status} />}
                  meta={[
                    { label: 'Date', value: req.dateRange },
                    { label: 'Duration', value: req.duration },
                    ...(req.approvedBy ? [{ label: 'Updated By', value: `${req.approvedBy} · ${req.reviewedDate} ${req.reviewedTime}` }] : []),
                  ]}
                  onDetails={() => selectRow(req)}
                />
              )}
            />

            {/* Footer */}
            <div className="border-t border-slate-100 px-5 py-3 text-xs font-medium text-slate-400 dark:border-slate-800">
              Showing {filtered.length} of {requests.length} requests
            </div>
        </div>
      </div>

      {/* ══════════════ MOBILE ═══════════════════════════════════════════════ */}
      {selected && !showMobileDetail && (
        <div className="fixed inset-0 z-[60] hidden items-center justify-center overflow-y-auto bg-slate-950/45 p-6 backdrop-blur-sm md:flex">
          <DesktopDetailPanel
            req={selected}
            canApprove={canApprove}
            canViewAll={canViewAll}
            canSubmit={canSubmit}
            employeeId={employeeId}
            onClose={() => setSelected(null)}
            onStatus={requestStatusChange}
            onEdit={(req) => { setSelected(null); openEdit(req) }}
            onDelete={deleteRequest}
          />
        </div>
      )}

      {showForm && (
        <div
          className="fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm md:flex"
          onClick={() => { if (!submitting) { setShowForm(false); setEditingId(null) } }}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <DesktopFormView
              form={form}
              setForm={setForm}
              replacementOptions={replacementOptions}
              permissionTypes={permissionTypes}
              requests={requests}
              employeeId={employeeId}
              editingId={editingId}
              isEdit={Boolean(editingId)}
              canManageStatus={canApprove}
              submitting={submitting}
              onClose={() => { setShowForm(false); setEditingId(null) }}
              onSubmit={submitRequest}
            />
          </div>
        </div>
      )}

      <div className="pb-24 md:hidden">
        {/* Mobile detail overlay */}
        {showMobileDetail && selected && (
          <MobileDetailSheet
            req={selected}
            canApprove={canApprove}
            canViewAll={canViewAll}
            canSubmit={canSubmit}
            employeeId={employeeId}
            onClose={() => setShowMobileDetail(false)}
            onStatus={requestStatusChange}
            onEdit={openEdit}
            onDelete={deleteRequest}
          />
        )}

        {/* Type picker sheet */}
        {false && showTypePicker && (
          <TypePickerSheet onClose={() => setShowTypePicker(false)} onPick={openForm} />
        )}

        {/* Mobile search + action bar */}
        <div className="mb-3 flex items-center gap-2">
          <div className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search requests…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>
          {canSubmit && (
            <button
              type="button"
              onClick={() => openForm(defaultType())}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white transition active:scale-95"
            >
              <Plus size={15} />
              New
            </button>
          )}
        </div>

        {/* Type filter */}
        <div className="mb-3">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-emerald-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="">All Request Types</option>
            {PERMISSION_REQUEST_TYPES.map((t) => <option key={t.id} value={t.id}>{t.id}</option>)}
          </select>
        </div>

        {/* Status filter pills */}
        <div className="space-y-4">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {['All', 'Pending', 'Approved', 'Rejected', 'Cancelled'].map((s) => {
              const count = s === 'All' ? requests.length : requests.filter((r) => r.status === s).length
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusTab(s)}
                  className={clsx(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition',
                    statusTab === s
                      ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                      : 'border border-slate-200/80 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300',
                  )}
                >
                  <span>{s}</span>
                  <span className={clsx(
                    'rounded-full px-1.5 py-0.2 text-[10px] font-extrabold',
                    statusTab === s ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
                  )}>
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Grouped list */}
          {loading && (
            <div className="rounded-2xl border border-slate-200/80 bg-white py-10 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900">
              Loading requests…
            </div>
          )}
          {!loading && filtered.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 py-10 text-center dark:border-slate-800 dark:bg-slate-900/40">
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">No requests found.</p>
              {canSubmit && (
                <button
                  type="button"
                  onClick={() => openForm(defaultType())}
                  className="mt-2 text-xs font-bold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  + Create a new request
                </button>
              )}
            </div>
          )}
          {groupByMonth(filtered).map(([month, reqs]) => (
            <div key={month}>
              <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">{month}</p>
              <div className="space-y-2.5">
                {reqs.map((req) => (
                  <MobileRequestRow key={req.dbId} req={req} showEmployee={canViewAll} onPress={() => selectRow(req)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Mobile-only form overlay ─────────────────────────────────────── */}
      {showForm && (
        <div className="md:hidden">
          <RequestPermissionFormModal
            form={form}
            setForm={setForm}
            replacementOptions={replacementOptions}
            permissionTypes={permissionTypes}
            requests={requests}
            employeeId={employeeId}
            editingId={editingId}
            isEdit={Boolean(editingId)}
            canManageStatus={canApprove}
            submitting={submitting}
            onClose={() => { setShowForm(false); setEditingId(null) }}
            onSubmit={submitRequest}
          />
        </div>
      )}

      {statusConfirm && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => { if (!statusSubmitting) { setStatusConfirm(null); setStatusReason('') } }}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-t-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header banner */}
            <div className={clsx(
              'flex items-center justify-between gap-3 border-b px-5 py-4',
              statusConfirmIsApproval
                ? 'border-emerald-100 bg-emerald-50/70 dark:border-emerald-950/50 dark:bg-emerald-950/30'
                : 'border-rose-100 bg-rose-50/70 dark:border-rose-950/50 dark:bg-rose-950/30',
            )}>
              <div className="flex items-center gap-3">
                <div className={clsx(
                  'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
                  statusConfirmIsApproval
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                    : 'bg-rose-600 text-white shadow-sm shadow-rose-600/25',
                )}>
                  {statusConfirmIsApproval ? <Check size={20} /> : <XCircle size={20} />}
                </div>
                <div>
                  <h4 className="text-base font-extrabold tracking-tight text-slate-950 dark:text-white">
                    {statusConfirmIsApproval ? 'Approve Request' : 'Reject Request'}
                  </h4>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {statusConfirmIsApproval ? 'Confirm approval and add an HR note' : 'Provide a clear reason for rejection'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={statusSubmitting}
                onClick={() => { setStatusConfirm(null); setStatusReason('') }}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-white/80 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {/* Request summary pill card */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-bold text-slate-900 dark:text-white">{statusConfirmEmployee}</span>
                  <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                    {statusConfirm.req.type}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {statusConfirm.req.dateRange} · {statusConfirm.req.duration}
                </p>
              </div>

              {/* Quick-fill chips */}
              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">Quick Note</p>
                <div className="flex flex-wrap gap-1.5">
                  {(statusConfirmIsApproval
                    ? ['Approved as requested', 'Verified with schedule', 'Approved by HR']
                    : ['Insufficient notice', 'Missing supporting proof', 'Exceeds allowed limit']
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={statusSubmitting}
                      onClick={() => setStatusReason(preset)}
                      className={clsx(
                        'rounded-lg border px-2.5 py-1 text-xs font-semibold transition',
                        statusReason === preset
                          ? statusConfirmIsApproval
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
                      )}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* HR Reason textarea */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    HR Reason <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] font-semibold tabular-nums text-slate-400">{statusReason.length}/500</span>
                </div>
                <textarea
                  value={statusReason}
                  onChange={(event) => setStatusReason(event.target.value)}
                  placeholder={statusConfirmIsApproval ? 'Enter the approval note for this request...' : 'Enter the rejection reason for this request...'}
                  maxLength={500}
                  className="min-h-24 w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  disabled={statusSubmitting}
                  autoFocus
                />
              </div>
            </div>

            {/* Footer */}
            <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => { setStatusConfirm(null); setStatusReason('') }}
                className="h-11 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                disabled={statusSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => updateStatus(statusConfirm.req, statusConfirm.status)}
                className={clsx(
                  'h-11 rounded-xl text-sm font-bold text-white shadow-md transition disabled:opacity-50',
                  statusConfirmIsApproval
                    ? 'bg-emerald-600 shadow-emerald-600/20 hover:bg-emerald-700'
                    : 'bg-rose-600 shadow-rose-600/20 hover:bg-rose-700',
                )}
                disabled={statusSubmitting || !statusReason.trim()}
              >
                {statusSubmitting ? 'Confirming…' : (statusConfirmIsApproval ? 'Approve Request' : 'Reject Request')}
              </button>
            </div>
          </div>
        </div>
      )}
      {cancelConfirm && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => { if (!cancelSubmitting) { setCancelConfirm(null); setCancelReason('') } }}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-t-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-rose-100 bg-rose-50/70 px-5 py-4 dark:border-rose-950/50 dark:bg-rose-950/30">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-600 text-white shadow-sm shadow-rose-600/25">
                  <XCircle size={20} />
                </div>
                <div>
                  <h4 className="text-base font-extrabold tracking-tight text-slate-950 dark:text-white">
                    Cancel Request {cancelConfirm.id}
                  </h4>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Provide a reason to change this request status to Cancelled
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={cancelSubmitting}
                onClick={() => { setCancelConfirm(null); setCancelReason('') }}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-white/80 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {cancelConfirm.employeeName || 'My Request'}
                  </span>
                  <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                    {cancelConfirm.type}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {cancelConfirm.dateRange} · {cancelConfirm.duration}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Reason for Cancellation <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  autoFocus
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Explain why you are cancelling this request..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-rose-500 focus:bg-white focus:ring-2 focus:ring-rose-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:focus:border-rose-500 dark:focus:bg-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-slate-100 px-5 py-4 dark:border-slate-800">
              <button
                type="button"
                disabled={cancelSubmitting}
                onClick={() => { setCancelConfirm(null); setCancelReason('') }}
                className="h-11 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Keep Request
              </button>
              <button
                type="button"
                onClick={confirmCancelRequest}
                disabled={cancelSubmitting || !cancelReason.trim()}
                className="h-11 rounded-xl bg-rose-600 text-sm font-bold text-white shadow-md shadow-rose-600/20 transition hover:bg-rose-700 disabled:opacity-50"
              >
                {cancelSubmitting ? 'Cancelling…' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function DesktopFormView({ form, setForm, replacementOptions, permissionTypes = [], requests = [], employeeId, editingId, isEdit, canManageStatus, submitting, onClose, onSubmit }) {
  const totalDays = calcDays(form.date, form.dateEnd)
  const totalHours = calcHours(form.time, form.timeTo)
  const singleTimeRequest = isSingleTimeRequest(form.type)
  const dateOnlyRequest = isDateOnlyRequest(form.type)

  const setType = (type) => {
    const next = newRequestForm(type)
    const selectedType = permissionTypes.find((pt) => pt.name === type)
    const control = durationControlOf(selectedType)
    const singleTime = isSingleTimeRequest(type)
    const dateOnly = isDateOnlyRequest(type)
    setForm({
      ...next,
      replacementEmployeeId: '',
      reasonType: form.reasonType,
      reason: form.reason,
      note: form.note,
      status: form.status,
      date: form.date,
      dateEnd: form.dateEnd,
      returnDate: form.returnDate,
      durationType: normalizeDurationForType(type, form.durationType, control),
      dayPart: form.dayPart,
      time: (!dateOnly && (control === 'hours' || form.dayPart === 'Half Day')) ? (form.time || '') : '',
      timeTo: !dateOnly && control === 'hours' && !singleTime ? (form.timeTo || '') : '',
      attachment: form.attachment,
    })
  }

  const setDurationType = (durationType) => {
    setForm((f) => ({ ...f, durationType, dateEnd: durationType === 'multiple_day' ? f.dateEnd : f.date, returnDate: durationType === 'multiple_day' ? f.returnDate : '', time: durationType === 'hours' ? (f.time || '') : '', timeTo: durationType === 'hours' ? (f.timeTo || '') : '', dayPart: durationType === 'single_day' ? (f.dayPart || 'Full Day') : 'Full Day' }))
  }

  const selectedType = permissionTypes.find((pt) => pt.name === form.type)
  const durationControl = durationControlOf(selectedType)
  const maxHours = maxHoursOf(selectedType)
  const allowance = permissionUsageMeta(selectedType, requests, employeeId, form.date, editingId)

  return (
    <form onSubmit={onSubmit} className="flex max-h-[90vh] flex-col overflow-hidden bg-white dark:bg-slate-900">
      {/* ── Header ── */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 px-6 py-4 dark:border-slate-800">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          {isEdit ? 'Edit Permission Request' : 'New Permission Request'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          aria-label="Close"
        >
          <X size={17} />
        </button>
      </div>

      {/* ── Form Body ── */}
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
        <div>
          <FormField label="Request Type *">
            <PermissionTypePicker
              permissionTypes={permissionTypes}
              value={form.type}
              onChange={setType}
              requests={requests}
              employeeId={employeeId}
              requestDate={form.date}
              editingId={editingId}
            />
          </FormField>
          {selectedType && (
            <div className="mt-2">
              <PermissionAllowanceNotice type={selectedType} allowance={allowance} />
            </div>
          )}
        </div>

        {!singleTimeRequest && !dateOnlyRequest && (
          <FormField label="Duration *">
            <div className="grid grid-cols-3 gap-2">
              {durationOptionsForType(form.type, durationControl).map((item) => {
                const DIcon = item.icon
                const sel = form.durationType === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDurationType(item.id)}
                    className={clsx(
                      'flex h-10 items-center justify-center gap-2 rounded-lg border text-xs font-semibold transition',
                      sel
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950/30 dark:text-emerald-300'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300',
                    )}
                  >
                    <DIcon size={14} />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          </FormField>
        )}

        {dateOnlyRequest && (
          <FormField label="Date *">
            <input type="date" className={desktopDateCls} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value, dateEnd: e.target.value, durationType: 'single_day', time: '', timeTo: '' }))} required />
          </FormField>
        )}

        {!dateOnlyRequest && form.durationType === 'single_day' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Date *">
                <input type="date" className={desktopDateCls} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value, dateEnd: e.target.value }))} required />
              </FormField>
              <FormField label="Day Coverage *">
                <div className="grid grid-cols-2 gap-2">
                  {['Full Day', 'Half Day'].map((part) => (
                    <button
                      key={part}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, dayPart: part, time: part === 'Half Day' ? (f.time || '') : '' }))}
                      className={clsx(
                        'h-10 rounded-lg border text-xs font-semibold transition',
                        form.dayPart === part
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950/30 dark:text-emerald-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300',
                      )}
                    >
                      {part}
                    </button>
                  ))}
                </div>
              </FormField>
            </div>
            {form.dayPart === 'Half Day' && (
              <FormField label="Go To Work Time *">
                <input type="time" className={desktopDateCls} value={form.time || ''} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value, timeTo: '' }))} required />
              </FormField>
            )}
          </div>
        )}

        {!dateOnlyRequest && form.durationType === 'multiple_day' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="Leave Start *"><input type="date" className={desktopDateCls} value={form.date} onChange={(e) => setForm((f) => { const dateEnd = f.dateEnd && f.dateEnd < e.target.value ? '' : f.dateEnd; return { ...f, date: e.target.value, dateEnd, returnDate: f.returnDate && dateEnd && f.returnDate > dateEnd ? f.returnDate : '' } })} required /></FormField>
              <FormField label="Leave End *"><input type="date" className={desktopDateCls} value={form.dateEnd} min={form.date} onChange={(e) => setForm((f) => ({ ...f, dateEnd: e.target.value, returnDate: f.returnDate && f.returnDate > e.target.value ? f.returnDate : '' }))} required /></FormField>
              <FormField label="Return Date *"><input type="date" className={desktopDateCls} value={form.returnDate || ''} min={nextDate(form.dateEnd)} onChange={(e) => setForm((f) => ({ ...f, returnDate: e.target.value }))} required /></FormField>
            </div>
            <ReadOnlyTotal label="Total Days" value={totalDays} suffix="Day(s)" />
          </div>
        )}

        {!dateOnlyRequest && form.durationType === 'hours' && (
          <div className="space-y-3">
            {singleTimeRequest ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Date *"><input type="date" className={desktopDateCls} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value, dateEnd: e.target.value }))} required /></FormField>
                <FormField label={`${form.type === 'Late Check In' ? 'Requested Check-In' : 'Requested Check-Out'} Time *`}>
                  <input type="time" className={desktopDateCls} value={form.time || ''} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value, timeTo: '' }))} required />
                </FormField>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <FormField label="Date *"><input type="date" className={desktopDateCls} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value, dateEnd: e.target.value }))} required /></FormField>
                  <FormField label="Start Time *"><input type="time" className={desktopDateCls} value={form.time || ''} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))} required /></FormField>
                  <FormField label="End Time *"><input type="time" className={desktopDateCls} value={form.timeTo || ''} onChange={(e) => setForm((f) => ({ ...f, timeTo: e.target.value }))} required /></FormField>
                </div>
                <ReadOnlyTotal label="Total Hours" value={totalHours} suffix="Hour(s)" invalid={form.time && form.timeTo && totalHours <= 0} />
              </>
            )}
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Reason <span className="text-rose-500">*</span></label>
            <span className="text-[11px] tabular-nums text-slate-400">{(form.reason || '').length}/500</span>
          </div>
          <textarea
            className="min-h-24 w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            placeholder="Write a reason..."
            value={form.reason || ''}
            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            maxLength={500}
            required
          />
        </div>

        {isEdit && canManageStatus && (
          <FormField label="Status *">
            <StatusChoice value={form.status || 'Pending'} onChange={(status) => setForm((f) => ({ ...f, status }))} />
          </FormField>
        )}
      </div>

      {/* ── Footer ── */}
      <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-200/80 px-6 py-3.5 dark:border-slate-800">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
        >
          <Send size={14} />
          {submitting ? (isEdit ? 'Saving…' : 'Submitting…') : (isEdit ? 'Save Changes' : 'Submit Request')}
        </button>
      </div>
    </form>
  )
}

// ─── Desktop: stat card ──────────────────────────────────────────────────────

function DesktopStatCard({ label, count, pending }) {
  const ICONS = {
    'Attendance Requests': { icon: FileText,     bg: 'bg-sky-50 text-sky-600 ring-sky-500/15 dark:bg-sky-950/50 dark:text-sky-400', bar: 'bg-sky-500' },
    'Day Off':             { icon: CalendarDays, bg: 'bg-violet-50 text-violet-600 ring-violet-500/15 dark:bg-violet-950/50 dark:text-violet-400', bar: 'bg-violet-500' },
    'Leave Requests':      { icon: XCircle,      bg: 'bg-orange-50 text-orange-600 ring-orange-500/15 dark:bg-orange-950/50 dark:text-orange-400', bar: 'bg-orange-500' },
    'Total Requests':      { icon: Check,        bg: 'bg-emerald-50 text-emerald-600 ring-emerald-500/15 dark:bg-emerald-950/50 dark:text-emerald-400', bar: 'bg-emerald-500' },
  }
  const cfg = ICONS[label] || ICONS['Total Requests']
  const Icon = cfg.icon

  return (
    <div className="group relative flex items-center gap-3 overflow-hidden rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-2xs transition-all hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
      <span className={clsx('absolute inset-y-2.5 left-0 w-1 rounded-r-full opacity-75 transition-opacity group-hover:opacity-100', cfg.bar)} />
      <div className={clsx('grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1', cfg.bg)}>
        <Icon size={18} strokeWidth={2.1} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
        <div className="mt-0.5 flex items-baseline justify-between gap-2">
          <p className="text-2xl font-extrabold leading-tight tabular-nums text-slate-950 dark:text-white">{count}</p>
          {pending > 0 ? (
            <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
              {pending} pending
            </span>
          ) : (
            <span className="shrink-0 text-[11px] font-medium text-slate-400">0 pending</span>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Desktop: detail panel ───────────────────────────────────────────────────

function DesktopDetailPanel({ req, canApprove, canViewAll, canSubmit, employeeId, onClose, onStatus, onEdit, onDelete }) {
  const tc = typeColor(req.type)
  const meta = requestTypeMeta(req.type)
  const Icon = meta.icon
  const isOwn = req.employeeId === employeeId
  const canEdit = canViewAll || (canSubmit && isOwn && req.status === 'Pending')
  const canCancel = canSubmit && isOwn && req.status === 'Pending'

  return (
    <div className="my-auto w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4 dark:border-slate-800">
        <p className="font-bold text-slate-900 dark:text-white">Request Details</p>
        <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={16} /></button>
      </div>

      <div className="max-h-[calc(100vh-260px)] overflow-y-auto">
        {/* Type + status */}
        <div className="flex items-center justify-between px-4 pt-4">
          <div className="flex items-center gap-2.5">
            <div className={clsx('grid h-10 w-10 place-items-center rounded-xl', tc.bg, tc.text)}>
              <Icon size={18} />
            </div>
            <p className="font-bold text-slate-900 dark:text-white">{req.type}</p>
          </div>
          <StatusBadge status={req.status} />
        </div>

        <div className="space-y-4 px-4 py-4">
          {/* IDs */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <p className="font-semibold text-slate-400">Request ID</p>
              <p className="mt-0.5 font-bold text-slate-700 dark:text-slate-200">{req.id}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-400">Requested on</p>
              <p className="mt-0.5 font-bold text-slate-700 dark:text-slate-200">{req.submittedAt}</p>
              <p className="text-slate-400">{req.submittedTime}</p>
            </div>
          </div>

          {/* Date & Duration */}
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="mb-2 text-xs font-bold text-slate-500">Date &amp; Duration</p>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-400"><CalendarDays size={12} /> From</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{fmtDate(req.date)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-400"><CalendarDays size={12} /> To</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{fmtDate(req.dateEnd)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-400"><Clock size={12} /> Duration</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{req.duration}</span>
              </div>
            </div>
          </div>

          {/* Reason */}
          <div>
            <p className="mb-1.5 text-xs font-bold text-slate-500">Reason</p>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{req.reason}</p>
          </div>

          {req.notes && req.status !== 'Pending' && (
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <p className="mb-1.5 text-xs font-bold text-slate-500">HR Reason</p>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{req.notes}</p>
            </div>
          )}

          {/* Approval flow */}
          {req.status !== 'Pending' && (
            <div>
              <p className="mb-2 text-xs font-bold text-slate-500">Approval Flow</p>
              <div className="space-y-2">
                <ApprovalStep step={1} label="Manager Approval" reviewer={req.approvedBy} status={req.status} />
                <ApprovalStep step={2} label="HR Approval" reviewer={req.approvedBy} status={req.status} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="border-t border-slate-100 p-4 dark:border-slate-800 space-y-2">
        {canApprove && req.status === 'Pending' && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onStatus(req, 'Approved')} className="h-10 rounded-lg bg-emerald-600 text-xs font-bold text-white transition hover:bg-emerald-700">
              <Check size={13} className="inline mr-1" /> Approve
            </button>
            <button type="button" onClick={() => onStatus(req, 'Rejected')} className="h-10 rounded-lg bg-rose-600 text-xs font-bold text-white transition hover:bg-rose-700">
              <XCircle size={13} className="inline mr-1" /> Reject
            </button>
          </div>
        )}
        {canEdit && (
          <button type="button" onClick={() => onEdit(req)} className="w-full h-10 rounded-lg border border-emerald-200 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-950/20">
            <Pencil size={13} className="inline mr-1" /> Edit Request
          </button>
        )}
        {canCancel && (
          <button type="button" onClick={() => onDelete(req)} className="w-full h-10 rounded-lg border border-rose-200 text-xs font-bold text-rose-600 transition hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/20">
            Cancel Request
          </button>
        )}
      </div>
    </div>
  )
}

// ─── Mobile: stat card ───────────────────────────────────────────────────────

function MobileStatCard({ label, count, pending, wide }) {
  const short = label.replace(' Requests', '').replace(' Request', '')
  return (
    <div className={clsx('rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900', wide && 'col-span-2')}>
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{wide ? label : short}</p>
      <p className="mt-1 text-3xl font-bold text-slate-950 dark:text-white">{count}</p>
      {pending > 0 && (
        <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">Pending {pending}</p>
      )}
    </div>
  )
}

// ─── Mobile: request row ─────────────────────────────────────────────────────

function MobileRequestRow({ req, showEmployee, onPress }) {
  const tc = typeColor(req.type)
  const meta = requestTypeMeta(req.type)
  const Icon = meta.icon

  return (
    <button
      type="button"
      onClick={onPress}
      className="flex w-full items-center gap-3 rounded-xl border border-slate-200/90 bg-white px-3.5 py-3 text-left transition active:scale-[0.99] dark:border-slate-800 dark:bg-slate-900"
    >
      <div className={clsx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', tc.bg, tc.text)}>
        <Icon size={18} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="break-words text-sm font-bold leading-snug text-slate-900 dark:text-white">{req.type}</p>
          <StatusBadge status={req.status} />
        </div>
        {showEmployee && (
          <p className="mt-0.5 break-words text-xs font-medium text-slate-600 dark:text-slate-300">
            {req.employeeName}
          </p>
        )}
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
          <span>{req.dateRange}</span>
          <span>·</span>
          <span>{req.duration}</span>
        </div>
      </div>
      <ChevronRight size={15} className="shrink-0 text-slate-300 dark:text-slate-600" />
    </button>
  )
}

// ─── Mobile: type picker sheet ───────────────────────────────────────────────

const PICKER_TYPES = [
  { id: 'Late Check In',       label: 'Late Check In',       desc: 'Request approval for late arrival.' },
  { id: 'Early Check Out',     label: 'Early Check Out',     desc: 'Request approval to leave early.' },
  { id: 'Day Off',             label: 'Day Off',             desc: 'Request approval for a day off.' },
  { id: 'Missing Check In',    label: 'Missing Check In',    desc: 'Request approval for a missing check-in.' },
  { id: 'Personal Leave',      label: 'Personal Leave',      desc: 'Request approval for personal leave.' },
]

function TypePickerSheet({ onClose, onPick }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/40 backdrop-blur-sm">
      <div className="rounded-t-2xl bg-white px-5 pb-8 pt-5 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">New Request</h3>
            <p className="text-sm text-slate-500">Select Request Type</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
        </div>
        <div className="space-y-2">
          {PICKER_TYPES.map((t) => {
            const meta = requestTypeMeta(t.id)
            const Icon = meta.icon
            const tc = typeColor(t.id)
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onPick(t.id)}
                className="flex w-full items-center gap-4 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3.5 text-left transition hover:border-emerald-200 hover:bg-emerald-50 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-emerald-900 dark:hover:bg-emerald-950/20"
              >
                <div className={clsx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', tc.bg, tc.text)}>
                  <Icon size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-900 dark:text-white">{t.label}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{t.desc}</p>
                </div>
                <ChevronRight size={16} className="shrink-0 text-slate-300" />
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ─── Mobile: detail sheet ────────────────────────────────────────────────────

function MobileDetailSheet({ req, canApprove, canViewAll, canSubmit, employeeId, onClose, onStatus, onEdit, onDelete }) {
  const tc = typeColor(req.type)
  const meta = requestTypeMeta(req.type)
  const Icon = meta.icon
  const isOwn = req.employeeId === employeeId
  const canEdit = canViewAll || (canSubmit && isOwn && req.status === 'Pending')
  const canCancel = canSubmit && isOwn && req.status === 'Pending'

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-slate-900">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-4 dark:border-slate-800">
        <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        </button>
        <h3 className="font-bold text-slate-900 dark:text-white">Request Details</h3>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Type + status */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={clsx('grid h-11 w-11 place-items-center rounded-xl', tc.bg, tc.text)}>
              <Icon size={20} />
            </div>
            <div>
              <p className="font-bold text-slate-900 dark:text-white">{req.type}</p>
              <p className="text-xs text-slate-400">{req.id}</p>
            </div>
          </div>
          <StatusBadge status={req.status} />
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="font-semibold text-slate-400">Requested on</p>
            <p className="mt-0.5 font-bold text-slate-700 dark:text-slate-200">{req.submittedAt}</p>
            <p className="text-slate-400">{req.submittedTime}</p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="font-semibold text-slate-400">Duration</p>
            <p className="mt-0.5 font-bold text-slate-700 dark:text-slate-200">{req.duration}</p>
          </div>
        </div>

        {/* Date range */}
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          <p className="mb-2 text-xs font-bold text-slate-500">Date &amp; Duration</p>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-400"><CalendarDays size={14} /> From</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">{fmtDate(req.date)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-400"><CalendarDays size={14} /> To</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">{fmtDate(req.dateEnd)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-400"><Clock size={14} /> Duration</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">{req.duration}</span>
            </div>
          </div>
        </div>

        {/* Reason */}
        <div>
          <p className="mb-1.5 text-xs font-bold text-slate-500">Reason</p>
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{req.reason}</p>
        </div>

        {req.notes && req.status !== 'Pending' && (
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <p className="mb-1.5 text-xs font-bold text-slate-500">HR Reason</p>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{req.notes}</p>
          </div>
        )}

        {/* Approval flow */}
        {req.status !== 'Pending' && (
          <div>
            <p className="mb-2 text-xs font-bold text-slate-500">Approval Flow</p>
            <div className="space-y-2">
              <ApprovalStep step={1} label="Manager Approval" reviewer={req.approvedBy} status={req.status} />
              <ApprovalStep step={2} label="HR Approval" reviewer={req.approvedBy} status={req.status} />
            </div>
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="border-t border-slate-100 p-4 dark:border-slate-800 space-y-2">
        {canApprove && req.status === 'Pending' && (
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => onStatus(req, 'Approved')} className="h-12 rounded-xl bg-emerald-600 text-sm font-bold text-white">Approve</button>
            <button type="button" onClick={() => onStatus(req, 'Rejected')} className="h-12 rounded-xl bg-rose-600 text-sm font-bold text-white">Reject</button>
          </div>
        )}
        {canEdit && (
          <button type="button" onClick={() => { onEdit(req); onClose() }} className="w-full h-12 rounded-xl border-2 border-emerald-200 text-sm font-bold text-emerald-700 dark:border-emerald-900 dark:text-emerald-300">
            Edit Request
          </button>
        )}
        {canCancel && (
          <button type="button" onClick={() => { onDelete(req); onClose() }} className="w-full h-12 rounded-xl border-2 border-rose-200 text-sm font-bold text-rose-600 dark:border-rose-900">
            Cancel Request
          </button>
        )}
      </div>
    </div>
  )
}

// ─── Approval step ───────────────────────────────────────────────────────────

function ApprovalStep({ step, label, reviewer, status }) {
  const isApproved = status === 'Approved'
  const isRejected = status === 'Rejected'
  const isCancelled = status === 'Cancelled'
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950">
      <div className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold', isApproved ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400' : isRejected ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400' : isCancelled ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300' : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-400')}>
        {step}
      </div>
      <div className="flex-1">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{label}</p>
        {reviewer && <p className="text-[11px] text-slate-400">{reviewer}</p>}
      </div>
      <span className={clsx('text-[11px] font-bold', isApproved ? 'text-emerald-600 dark:text-emerald-400' : isRejected ? 'text-rose-600 dark:text-rose-400' : isCancelled ? 'text-slate-500 dark:text-slate-400' : 'text-amber-600 dark:text-amber-400')}>
        {isApproved ? 'Approved' : isRejected ? 'Rejected' : isCancelled ? 'Cancelled' : 'Pending'}
      </span>
    </div>
  )
}

// ─── Request form modal ──────────────────────────────────────────────────────

function RequestPermissionFormModal({ form, setForm, replacementOptions, permissionTypes = [], requests = [], employeeId, editingId, isEdit, canManageStatus, submitting, onClose, onSubmit }) {
  const totalDays = calcDays(form.date, form.dateEnd)
  const totalHours = calcHours(form.time, form.timeTo)
  const singleTimeRequest = isSingleTimeRequest(form.type)
  const dateOnlyRequest = isDateOnlyRequest(form.type)
  const attachmentPreview = form.attachment ? URL.createObjectURL(form.attachment) : null
  const selectedType = permissionTypes.find((pt) => pt.name === form.type)
  const durationControl = durationControlOf(selectedType)
  const maxHours = maxHoursOf(selectedType)
  const allowance = permissionUsageMeta(selectedType, requests, employeeId, form.date, editingId)
  const confirmDeductionAmount = allowance.isOverFreeLimit && allowance.deduction > 0 ? allowance.deduction : 0
  const [showConfirm, setShowConfirm] = useState(false)

  const setType = (type) => {
    const next = newRequestForm(type)
    const selectedType = permissionTypes.find((pt) => pt.name === type)
    const control = durationControlOf(selectedType)
    const singleTime = isSingleTimeRequest(type)
    const dateOnly = isDateOnlyRequest(type)
    setForm({
      ...next,
      replacementEmployeeId: '',
      reasonType: form.reasonType,
      reason: form.reason,
      note: form.note,
      status: form.status,
      date: form.date,
      dateEnd: form.dateEnd,
      returnDate: form.returnDate,
      durationType: normalizeDurationForType(type, form.durationType, control),
      dayPart: form.dayPart,
      time: (!dateOnly && (control === 'hours' || form.dayPart === 'Half Day')) ? (form.time || '') : '',
      timeTo: !dateOnly && control === 'hours' && !singleTime ? (form.timeTo || '') : '',
      attachment: form.attachment,
    })
  }

  const setDurationType = (durationType) => {
    setForm((f) => {
      const dateEnd = durationType === 'multiple_day' ? f.dateEnd : f.date
      return { ...f, durationType, dateEnd, returnDate: durationType === 'multiple_day' ? f.returnDate : '', time: durationType === 'hours' ? (f.time || '') : '', timeTo: durationType === 'hours' ? (f.timeTo || '') : '', dayPart: durationType === 'single_day' ? (f.dayPart || 'Full Day') : 'Full Day' }
    })
  }

  const confirmSubmit = (event) => {
    event.preventDefault()
    setShowConfirm(true)
  }

  const submitConfirmed = () => {
    setShowConfirm(false)
    onSubmit({ preventDefault: () => {} })
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-50 dark:bg-slate-950">
      <form className="mx-auto flex min-h-full w-full max-w-3xl flex-col" onSubmit={confirmSubmit}>
        <div className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 sm:px-8">
          <div className="grid grid-cols-[36px_1fr_36px] items-center">
            <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-xl text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              <ChevronRight size={20} className="rotate-180" />
            </button>
            <div className="text-center">
              <h3 className="text-base font-bold text-slate-950 dark:text-white">{isEdit ? 'Edit Request' : 'New Request'}</h3>
            </div>
            <span />
          </div>
        </div>

        <div className="flex-1 px-4 py-4 pb-24 sm:px-8">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="space-y-3.5">
              <FormField label="Request Type *">
                <PermissionTypePicker
                  permissionTypes={permissionTypes}
                  value={form.type}
                  onChange={setType}
                  requests={requests}
                  employeeId={employeeId}
                  requestDate={form.date}
                  editingId={editingId}
                />
              </FormField>

              {selectedType && (
                <PermissionAllowanceNotice type={selectedType} allowance={allowance} />
              )}

              {/* ── Covered By ───────────────────────────────────────────── */}
              {false && (
              <div>
                <FieldLabel text="Cover Person" optional />

                {/* No Cover card */}
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, replacementEmployeeId: '' }))}
                  className={clsx(
                    'mb-3 flex w-full items-center gap-4 rounded-xl border-2 px-4 py-3.5 text-left transition',
                    !form.replacementEmployeeId
                      ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-600 dark:bg-emerald-950/30'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:hover:border-slate-600',
                  )}
                >
                  <span className={clsx(
                    'grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-dashed transition',
                    !form.replacementEmployeeId
                      ? 'border-emerald-500 bg-emerald-100 text-emerald-600 dark:border-emerald-400 dark:bg-emerald-950/50 dark:text-emerald-400'
                      : 'border-slate-300 bg-slate-50 text-slate-400 dark:border-slate-600 dark:bg-slate-900',
                  )}>
                    <UserRound size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={clsx('text-sm font-bold', !form.replacementEmployeeId ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-600 dark:text-slate-400')}>
                      No Cover
                    </p>
                    <p className="text-xs text-slate-400">Skip this if nobody needs to cover your work</p>
                  </div>
                  <span className={clsx(
                    'grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition',
                    !form.replacementEmployeeId
                      ? 'border-emerald-600 bg-emerald-600'
                      : 'border-slate-300 dark:border-slate-600',
                  )}>
                    {!form.replacementEmployeeId && <Check size={11} className="text-white" />}
                  </span>
                </button>

                {/* Assign replacement dropdown */}
                <div className={clsx(
                  'rounded-xl border-2 p-3 transition',
                  form.replacementEmployeeId
                    ? 'border-emerald-500 bg-emerald-50/50 dark:border-emerald-600 dark:bg-emerald-950/20'
                    : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950',
                )}>
                  <p className="mb-2 text-xs font-bold text-slate-500 dark:text-slate-400">Choose a cover person only if needed</p>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-emerald-600 dark:text-emerald-400">
                      <UserRound size={17} />
                    </span>
                    <select
                      className="h-12 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-10 pr-10 text-sm font-semibold text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      value={form.replacementEmployeeId || ''}
                      onChange={(e) => setForm((f) => ({ ...f, replacementEmployeeId: e.target.value }))}
                    >
                      <option value="">Choose a cover person…</option>
                      {replacementOptions.map((employee) => (
                        <option key={employee.id} value={employee.id}>{employeeFullName(employee)}</option>
                      ))}
                    </select>
                    <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                  {form.replacementEmployeeId && (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, replacementEmployeeId: '' }))}
                      className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-rose-500 hover:text-rose-700 dark:text-rose-400"
                    >
                      <X size={12} /> Clear selection
                    </button>
                  )}
                </div>
              </div>
              )}

              {!singleTimeRequest && !dateOnlyRequest && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Request Duration *</label>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
                  {durationOptionsForType(form.type, durationControl).map((item) => {
                    const DIcon = item.icon
                    const selected = form.durationType === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setDurationType(item.id)}
                        className={clsx(
                          'flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition',
                          selected
                            ? 'bg-white text-emerald-700 shadow-xs dark:bg-slate-900 dark:text-emerald-400'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                        )}
                      >
                        <DIcon size={13} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
              )}

              <div className="space-y-3.5">
                {dateOnlyRequest && (
                  <div className="space-y-3.5">
                    <FormField label="Date *"><IconPickerInput type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value, dateEnd: e.target.value, durationType: 'single_day', time: '', timeTo: '' }))} required /></FormField>
                  </div>
                )}

                {!dateOnlyRequest && form.durationType === 'single_day' && (
                  <div className="space-y-3.5">
                    <FormField label="Date *"><IconPickerInput type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value, dateEnd: e.target.value }))} required /></FormField>
                    <div className="grid grid-cols-2 gap-2.5">
                      {['Full Day', 'Half Day'].map((part) => (
                        <button key={part} type="button" onClick={() => setForm((f) => ({ ...f, dayPart: part, time: part === 'Half Day' ? (f.time || '') : '' }))} className={clsx('h-10 rounded-xl border text-xs font-bold transition', form.dayPart === part ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-300' : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300')}>{part}</button>
                      ))}
                    </div>
                    {form.dayPart === 'Half Day' && (
                      <FormField label="Go To Work Time *">
                        <IconPickerInput type="time" value={form.time || ''} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value, timeTo: '' }))} required />
                      </FormField>
                    )}
                  </div>
                )}

                {!dateOnlyRequest && form.durationType === 'multiple_day' && (
                  <div className="space-y-3.5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <FormField label="Leave Start Date *"><IconPickerInput type="date" value={form.date} onChange={(e) => setForm((f) => { const dateEnd = f.dateEnd && f.dateEnd < e.target.value ? '' : f.dateEnd; return { ...f, date: e.target.value, dateEnd, returnDate: f.returnDate && dateEnd && f.returnDate > dateEnd ? f.returnDate : '' } })} required /></FormField>
                      <FormField label="Leave End Date *"><IconPickerInput type="date" value={form.dateEnd} min={form.date} onChange={(e) => setForm((f) => ({ ...f, dateEnd: e.target.value, returnDate: f.returnDate && f.returnDate > e.target.value ? f.returnDate : '' }))} required /></FormField>
                    </div>
                    <FormField label="Expected Return Date *"><IconPickerInput type="date" value={form.returnDate || ''} min={nextDate(form.dateEnd)} onChange={(e) => setForm((f) => ({ ...f, returnDate: e.target.value }))} required /></FormField>
                    <ReadOnlyTotal label="Total Days" value={totalDays} suffix="Day(s)" />
                  </div>
                )}

                {!dateOnlyRequest && form.durationType === 'hours' && (
                  <div className="space-y-3.5">
                    <FormField label="Date *"><IconPickerInput type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value, dateEnd: e.target.value }))} required /></FormField>
                    {singleTimeRequest ? (
                      <FormField label={`${form.type === 'Late Check In' ? 'Requested Check-In' : 'Requested Check-Out'} Time *`}>
                        <IconPickerInput type="time" value={form.time || ''} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value, timeTo: '' }))} required />
                      </FormField>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <FormField label="Start Time *"><IconPickerInput type="time" value={form.time || ''} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))} required /></FormField>
                          <FormField label="End Time *"><IconPickerInput type="time" value={form.timeTo || ''} onChange={(e) => setForm((f) => ({ ...f, timeTo: e.target.value }))} required /></FormField>
                        </div>
                        <ReadOnlyTotal label="Total Hours" value={totalHours} suffix="Hour(s)" invalid={form.time && form.timeTo && totalHours <= 0} />
                      </>
                    )}
                  </div>
                )}
              </div>

              <FormField label="Reason *">
                <textarea className="min-h-24 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white" placeholder="Enter your reason..." value={form.reason || ''} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} maxLength={500} required />
                <p className="mt-1 text-right text-[11px] font-medium text-slate-400">{(form.reason || '').length}/500</p>
              </FormField>

              {isEdit && canManageStatus && (
                <FormField label="Request Status *">
                  <StatusChoice value={form.status || 'Pending'} onChange={(status) => setForm((f) => ({ ...f, status }))} />
                </FormField>
              )}

              {false && (
              <div>
                <FieldLabel text="Attachment" optional />
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-4 transition hover:border-emerald-300 hover:bg-emerald-50/60 dark:border-slate-700 dark:bg-slate-950 dark:hover:border-emerald-800">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-white text-emerald-600 shadow-sm dark:bg-slate-900"><UploadCloud size={20} /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-800 dark:text-white">{form.attachment?.name || 'Upload image or PDF'}</span><span className="text-xs font-medium text-slate-500">JPG, PNG, WEBP or PDF up to 5 MB</span></span>
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => setForm((f) => ({ ...f, attachment: e.target.files?.[0] || null }))} />
                </label>
                {form.attachment && (
                  <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                    {form.attachment.type?.startsWith('image/') ? <img src={attachmentPreview} alt="" className="h-14 w-14 rounded-lg object-cover" /> : <span className="grid h-14 w-14 place-items-center rounded-lg bg-rose-50 text-rose-600"><FileText size={22} /></span>}
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-800 dark:text-white">{form.attachment.name}</p><p className="text-xs text-slate-500">{Math.ceil(form.attachment.size / 1024)} KB</p></div>
                    <button type="button" onClick={() => setForm((f) => ({ ...f, attachment: null }))} className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
                  </div>
                )}
              </div>
              )}
            </div>
          </div>
        </div>

        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
          <div className="mx-auto max-w-3xl">
            <button type="submit" className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60" disabled={submitting}><Send size={16} />{submitting ? (isEdit ? 'Saving…' : 'Submitting…') : (isEdit ? 'Save Changes' : 'Submit Request')}</button>
          </div>
        </div>

        {showConfirm && (
          <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm">
            <div className="my-auto w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Send size={22} />
              </div>
              <h4 className="mt-4 text-center text-lg font-black text-slate-950 dark:text-white">
                {isEdit ? 'Save request changes?' : 'Submit request for approval?'}
              </h4>
              <p className="mt-2 text-center text-sm font-medium leading-6 text-slate-500 dark:text-slate-400">
                {isEdit ? 'The updated request details will be saved.' : `${form.type} will be submitted to HR for review.`}
              </p>
              {confirmDeductionAmount > 0 && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center dark:border-amber-900/60 dark:bg-amber-950/20">
                  <p className="text-sm font-black text-amber-700 dark:text-amber-300">Salary deduction required</p>
                  <p className="mt-1 text-xs font-semibold leading-5 text-amber-700/80 dark:text-amber-200/80">
                    This request is over the free allowance. ${confirmDeductionAmount.toFixed(2)} will be deducted from the employee salary if HR approves it.
                  </p>
                </div>
              )}
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowConfirm(false)}
                  className="h-12 rounded-xl border border-slate-200 bg-white text-sm font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  disabled={submitting}
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={submitConfirmed}
                  className="h-12 rounded-xl bg-emerald-600 text-sm font-black text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-60"
                  disabled={submitting}
                >
                  Confirm
                </button>
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  )
}

// ─── Permission Type picker (dropdown) ───────────────────────────────────────

function PermissionAllowanceNotice({ type, allowance }) {
  if (!type) return null
  const period = limitLabelOf(allowance.limitType)

  if (allowance.isOverFreeLimit && allowance.overLimitAction === 'deduct' && allowance.deduction > 0) {
    return (
      <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
        Free allowance used for this {period}. Submitting will apply a ${allowance.deduction.toFixed(2)} deduction.
      </p>
    )
  }

  if (allowance.isOverFreeLimit && allowance.overLimitAction === 'allow') {
    return (
      <p className="text-xs font-medium text-sky-700 dark:text-sky-300">
        Free allowance used for this {period}. Additional requests are allowed without deduction.
      </p>
    )
  }

  if (allowance.isBlocked) {
    return (
      <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
        Request limit reached for this {period}.
      </p>
    )
  }

  return (
    <p className="text-xs text-slate-500 dark:text-slate-400">
      <span className="font-semibold text-emerald-600 dark:text-emerald-400">{allowance.remaining} of {allowance.allowed}</span> allowance request(s) remaining for this {period}.
    </p>
  )
}

function PermissionTypePicker({ permissionTypes, value, onChange, requests = [], employeeId, requestDate, editingId }) {
  const selected = permissionTypes.find((pt) => pt.name === value)
  const color = selected?.color || '#9ca3af'

  return (
    <div>
      {permissionTypes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-4 text-center text-sm text-slate-400 dark:border-slate-700">
          No request types set up yet. Go to{' '}
          <span className="font-semibold text-emerald-600">Permission Management → Permission Types</span>{' '}
          to add some.
        </div>
      ) : (
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">
            <span className="block h-3.5 w-3.5 rounded-full shadow-2xs" style={{ backgroundColor: color }} />
          </span>

          <select
            className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-10 text-sm font-semibold text-slate-800 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            required
          >
            <option value="" disabled>Select request type...</option>
            {permissionTypes.map((pt) => {
              const usage = permissionUsageMeta(pt, requests, employeeId, requestDate, editingId)
              const suffix = usage.isOverFreeLimit
                ? (usage.overLimitAction === 'deduct' && usage.deduction > 0
                    ? ` - deduction $${usage.deduction.toFixed(2)}`
                    : usage.overLimitAction === 'allow'
                      ? ' - allowed (no deduction)'
                      : ' - limit reached')
                : ` - ${usage.remaining}/${usage.allowed} left`
              return (
                <option key={pt.id} value={pt.name} disabled={usage.isBlocked}>
                  {pt.name}{suffix}
                </option>
              )
            })}
          </select>

          <ChevronDown
            size={17}
            className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"
          />
        </div>
      )}
    </div>
  )
}

function defaultTime(addMinutes = 0) {
  const date = new Date(Date.now() + addMinutes * 60000)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function FieldLabel({ text, required, optional }) {
  return <label className="mb-2 block text-sm font-black text-slate-950 dark:text-white">{text}{required && <span className="ml-1 text-rose-500">*</span>}{optional && <span className="ml-1 font-semibold text-slate-400">(Optional)</span>}</label>
}

function FormSelect({ label, required, icon: Icon, value, onChange, placeholder, children }) {
  return (
    <div>
      <FieldLabel text={label} required={required} />
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300"><Icon size={21} /></span>
        <select className="h-16 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-20 pr-12 text-base font-semibold text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white" value={value} onChange={(e) => onChange(e.target.value)} required={required}>
          {placeholder && <option value="">{placeholder}</option>}
          {children}
        </select>
        <ChevronDown size={21} className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-slate-500" />
      </div>
    </div>
  )
}

function IconInput({ icon: Icon, children }) {
  return <div className="relative"><span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-emerald-600 dark:text-emerald-300"><Icon size={20} /></span>{children}</div>
}

function ReadOnlyTotal({ label, value, suffix, invalid }) {
  return (
    <div>
      <div className={clsx(
        'inline-flex h-9 items-center gap-2.5 rounded-xl border bg-slate-50/80 pl-3 pr-1 dark:bg-slate-950',
        invalid ? 'border-rose-300' : 'border-slate-200 dark:border-slate-700',
      )}>
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</span>
        <span className="inline-flex h-7 items-center rounded-lg bg-emerald-50 px-2.5 text-xs font-extrabold tabular-nums text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900">
          {value || 0} {suffix}
        </span>
      </div>
      {invalid && <p className="mt-1 text-xs font-semibold text-rose-600">End time must be after start time.</p>}
    </div>
  )
}

function RequestFormModal({ form, setForm, isEdit, submitting, onClose, onSubmit }) {
  const meta = requestTypeMeta(form.type)
  const tc = typeColor(form.type)
  const Icon = meta.icon

  const setType = (type) => {
    const next = newRequestForm(type)
    setForm({ ...next, reason: form.reason, date: form.date, dateEnd: form.dateEnd })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4">
      <form
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-2xl dark:bg-slate-900 sm:max-w-lg sm:rounded-2xl"
        onSubmit={onSubmit}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className={clsx('grid h-10 w-10 place-items-center rounded-xl', tc.bg, tc.text)}>
              <Icon size={18} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">{isEdit ? 'Edit Request' : 'New Request'}</h3>
              <p className="text-xs text-slate-500">{meta.desc}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
        </div>

        <div className="space-y-4 p-5">
          {/* Type selector */}
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">Request Type</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PERMISSION_REQUEST_TYPES.slice(0, 6).map((t) => {
                const TIcon = t.icon
                const ttc = typeColor(t.id)
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setType(t.id)}
                    className={clsx(
                      'flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition',
                      form.type === t.id
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300',
                    )}
                  >
                    <TIcon size={14} className={form.type === t.id ? '' : ttc.text} />
                    {t.shortLabel}
                  </button>
                )
              })}
            </div>
            <select
              className="mt-2 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              value={form.type}
              onChange={(e) => setType(e.target.value)}
            >
              {PERMISSION_REQUEST_TYPES.map((t) => <option key={t.id} value={t.id}>{t.id}</option>)}
            </select>
          </div>

          {/* Date fields */}
          {meta.showDateRange ? (
            <div className="grid grid-cols-2 gap-3">
              <FormField label="From">
                <input type="date" className={fieldCls} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value, dateEnd: f.dateEnd < e.target.value ? e.target.value : f.dateEnd }))} required />
              </FormField>
              <FormField label="To">
                <input type="date" className={fieldCls} value={form.dateEnd} min={form.date} onChange={(e) => setForm((f) => ({ ...f, dateEnd: e.target.value }))} required />
              </FormField>
            </div>
          ) : (
            <FormField label="Date">
              <input type="date" className={fieldCls} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value, dateEnd: e.target.value }))} required />
            </FormField>
          )}

          {/* Time */}
          {meta.showTime && (
            <div className="grid grid-cols-2 gap-3">
              <FormField label="From Time">
                <input type="time" className={fieldCls} value={form.time || ''} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))} />
              </FormField>
              <FormField label="To Time">
                <input type="time" className={fieldCls} value={form.timeTo || ''} onChange={(e) => setForm((f) => ({ ...f, timeTo: e.target.value }))} />
              </FormField>
            </div>
          )}

          {/* Reason */}
          <FormField label="Reason">
            <textarea
              className={clsx(fieldCls, 'min-h-24 py-3')}
              placeholder={meta.reasonPlaceholder}
              value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
              maxLength={200}
              required
            />
            <p className="mt-1 text-right text-[11px] text-slate-400">{(form.reason || '').length}/200</p>
          </FormField>

          {/* Attachments placeholder */}
          <div className="rounded-xl border-2 border-dashed border-slate-200 px-4 py-3 dark:border-slate-700">
            <div className="flex items-center gap-3 text-slate-400">
              <Paperclip size={16} />
              <span className="text-xs font-semibold">Attachments (Optional)</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 flex gap-3 border-t border-slate-100 bg-white/95 px-5 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
          <button type="button" onClick={onClose} className="flex-1 h-12 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200" disabled={submitting}>Cancel</button>
          <button type="submit" className="flex-1 h-12 rounded-xl bg-emerald-600 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60" disabled={submitting}>
            {submitting ? (isEdit ? 'Saving…' : 'Submitting…') : (isEdit ? 'Save Changes' : '+ Submit Request')}
          </button>
        </div>
      </form>
    </div>
  )
}

// ─── Shared sub-components ───────────────────────────────────────────────────

function ActionBtn({ label, onClick, danger, success, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={clsx(
        'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition',
        danger && 'border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:hover:bg-rose-950/30',
        success && 'border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900/60 dark:text-emerald-300 dark:hover:bg-emerald-950/30',
        !danger && !success && 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800',
      )}
    >
      {children}
    </button>
  )
}

function FilterSelect({ label, value, onChange, children }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-slate-500">{label}</p>
      <select
        className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
    </div>
  )
}

function IconPickerInput({ type = 'date', className, ...props }) {
  const Icon = type === 'time' ? Clock : CalendarDays
  return (
    <div className="flex h-11 w-full items-center overflow-hidden rounded-xl border border-slate-200 bg-white transition focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950">
      <span className="grid h-full shrink-0 place-items-center pl-3 text-slate-400">
        <Icon size={15} />
      </span>
      <input
        type={type}
        className={clsx('h-full min-w-0 flex-1 bg-transparent px-2.5 text-sm font-medium text-slate-900 outline-none dark:text-white', className)}
        {...props}
      />
    </div>
  )
}

function FormField({ label, children }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</label>
      {children}
    </div>
  )
}

const filterInputCls = 'h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white'
const fieldCls = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white'
const mobileInputCls = 'h-11 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white'
const desktopDateCls = 'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white'
const mobileDateCls = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white'
