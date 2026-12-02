import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarCheck, Check, ChevronDown, ChevronLeft, ChevronRight, Clock,
  Download, Eye, Image, LogOut, MapPin, Pencil, RefreshCw,
  Search, UserMinus, Users, X,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'
import { ReportDetailModal, ReportRecordCard, ResponsiveReportTable } from '../components/reports/ResponsiveReportTable'
import { attendanceLocationMapUrl, canAccess, employeeFullName, initials } from '../utils/format'
import EditAttendanceModal from '../components/attendance/EditAttendanceModal'

const STATUS_STYLE = {
  present:  { label: 'Present',     dot: 'bg-emerald-500', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400' },
  late:     { label: 'Late',        dot: 'bg-amber-400',   cls: 'bg-amber-100  text-amber-700  dark:bg-amber-950/60  dark:text-amber-400'  },
  absent:   { label: 'Absent',      dot: 'bg-rose-500',    cls: 'bg-rose-100   text-rose-700   dark:bg-rose-950/60   dark:text-rose-400'   },
  day_off:  { label: 'Day Off',     dot: 'bg-sky-400',     cls: 'bg-sky-100    text-sky-700    dark:bg-sky-950/60    dark:text-sky-400'    },
  half_day: { label: 'Half Day',    dot: 'bg-sky-400',     cls: 'bg-sky-100    text-sky-700    dark:bg-sky-950/60    dark:text-sky-400'    },
  on_leave: { label: 'On Leave',    dot: 'bg-sky-400',     cls: 'bg-sky-100    text-sky-700    dark:bg-sky-950/60    dark:text-sky-400'    },
}

const TYPE_STYLE = {
  office:  { label: 'Office',  cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400' },
  outdoor: { label: 'Outdoor', cls: 'bg-sky-100     text-sky-600     dark:bg-sky-950/60     dark:text-sky-400'     },
}

function formatWorkHours(minutes) {
  if (minutes == null || minutes === '') return '–'
  const h = Math.floor(Number(minutes) / 60)
  const m = Number(minutes) % 60
  return `${h}h ${String(m).padStart(2, '0')}m`
}

function localDateString(value = new Date()) {
  const dateValue = value instanceof Date ? value : new Date(value)
  const year = dateValue.getFullYear()
  const month = String(dateValue.getMonth() + 1).padStart(2, '0')
  const day = String(dateValue.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function localMonthString(value = new Date()) {
  const dateValue = value instanceof Date ? value : new Date(value)
  const year = dateValue.getFullYear()
  const month = String(dateValue.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

function shiftMonthString(monthStr, delta) {
  const [y, m] = monthStr.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return localMonthString(d)
}

function monthEndString(monthStr) {
  const [y, m] = monthStr.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  return `${monthStr}-${String(lastDay).padStart(2, '0')}`
}

export default function AttendanceHistoryPage({ user, appData, isLoaded, viewMode = 'all' }) {
  const currentMonth = useMemo(() => localMonthString(), [])
  const prevMonth = useMemo(() => shiftMonthString(currentMonth, -1), [currentMonth])
  const [rows, setRows]                   = useState([])
  const [schedules, setSchedules]         = useState([])
  const [scheduleByEmp, setScheduleByEmp] = useState({})
  const [loading, setLoading]             = useState(true)
  const [period, setPeriod]               = useState('this')
  const [fromDate, setFromDate]           = useState(() => `${localMonthString()}-01`)
  const [toDate, setToDate]               = useState(() => localDateString())
  const [department, setDept]             = useState('')
  const [position, setPosition]           = useState('')
  const [branch, setBranch]               = useState('')
  const [employeeId, setEmployeeId]       = useState('')
  const [status, setStatus]               = useState('')
  const [type, setType]                   = useState('')
  const [page, setPage]                   = useState(1)
  const [perPage, setPerPage]             = useState(25)
  const [editingAttendance, setEditing]   = useState(null)
  const [photoPreview, setPhotoPreview]   = useState(null)
  const [detailItem, setDetailItem]       = useState(null)
  const loadAbortRef                      = useRef(null)

  const todayStr = localDateString()
  const yesterdayStr = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    return localDateString(d)
  }, [])
  const singleDate = period === 'today'
    ? todayStr
    : period === 'yesterday'
      ? yesterdayStr
      : (period === 'custom' && fromDate && toDate && fromDate === toDate ? fromDate : '')

  const load = useCallback(async () => {
    loadAbortRef.current?.abort()
    const controller = new AbortController()
    loadAbortRef.current = controller
    setLoading(true)
    try {
      const params = { per_page: period === 'latest' && !status ? 100 : 300 }
      const effectiveDate = singleDate || (status === 'absent' ? todayStr : '')
      if (effectiveDate) {
        params.date = effectiveDate
      } else if (period === 'this') {
        params.from = `${currentMonth}-01`
        params.to = monthEndString(currentMonth)
      } else if (period === 'last') {
        params.from = `${prevMonth}-01`
        params.to = monthEndString(prevMonth)
      } else if (period === 'custom' && fromDate && toDate && toDate >= fromDate) {
        params.from = fromDate
        params.to = toDate
      }
      // Absence is derived from employees who have no attendance record.
      // Load every record for the target date before calculating that list.
      if (status && status !== 'absent') params.status = status
      const res = await api.get('/attendance', { params, signal: controller.signal })
      setRows(res.data.data || res.data || [])
      setPage(1)
    } catch (ex) {
      if (ex?.name === 'CanceledError' || ex?.code === 'ERR_CANCELED') return
      setRows([])
    } finally {
      if (loadAbortRef.current === controller) setLoading(false)
    }
  }, [singleDate, todayStr, status, period, currentMonth, prevMonth, fromDate, toDate])

  useEffect(() => {
    load()
    return () => loadAbortRef.current?.abort()
  }, [load])

  useEffect(() => {
    let active = true
    Promise.all([
      api.get('/work-schedules').catch(() => ({ data: { data: [] } })),
      api.get('/work-schedules/assignments').catch(() => ({ data: { data: [] } })),
    ]).then(([schedRes, assignRes]) => {
      if (!active) return
      const schedList = schedRes?.data?.data || schedRes?.data || []
      const assignList = assignRes?.data?.data || assignRes?.data || []
      setSchedules(Array.isArray(schedList) ? schedList : [])
      const map = {}
      if (Array.isArray(assignList)) {
        assignList.forEach((item) => {
          const empId = item.employee_id ?? item.id
          const sched = item.work_schedule || schedList.find((s) => Number(s.id) === Number(item.work_schedule_id))
          if (empId && sched) map[Number(empId)] = sched
        })
      }
      setScheduleByEmp(map)
    })
    return () => { active = false }
  }, [])

  /* ── Derived filter options ───────────────────────────────────── */
  const employees    = appData?.employees || []
  const departments  = useMemo(() => [...new Set(employees.map((e) => e.department?.name).filter(Boolean))].sort(), [employees])
  const positions    = useMemo(() => [...new Set(employees.map((e) => e.position?.name).filter(Boolean))].sort(),   [employees])
  const branches     = useMemo(() => [...new Set(employees.map((e) => e.branch?.name).filter(Boolean))].sort(),     [employees])
  const displayRows = useMemo(() => {
    const canSynthesize = viewMode === 'all' && (!status || status === 'absent' || status === 'day_off')
    if (!canSynthesize) return rows

    let synthFrom = ''
    let synthTo = ''
    if (singleDate) {
      synthFrom = singleDate
      synthTo = singleDate
    } else if (period === 'this') {
      synthFrom = `${currentMonth}-01`
      synthTo = todayStr
    } else if (period === 'last') {
      const [y, m] = prevMonth.split('-').map(Number)
      const lastDay = new Date(y, m, 0).getDate()
      synthFrom = `${prevMonth}-01`
      synthTo = `${prevMonth}-${String(lastDay).padStart(2, '0')}`
    } else if (period === 'custom' && fromDate && toDate && toDate >= fromDate) {
      synthFrom = fromDate
      synthTo = toDate > todayStr ? todayStr : toDate
    } else if (period === 'latest') {
      synthFrom = todayStr
      synthTo = todayStr
    }

    if (!synthFrom || !synthTo || synthFrom > synthTo) return rows
    if (synthTo > todayStr) synthTo = todayStr

    // Build date list (cap at 31 days to keep client synthesis fast)
    const dates = []
    const cursor = new Date(`${synthTo}T00:00:00`)
    const minDate = new Date(`${synthFrom}T00:00:00`)
    while (cursor >= minDate && dates.length < 31) {
      dates.push(localDateString(cursor))
      cursor.setDate(cursor.getDate() - 1)
    }

    const existingKeys = new Set(
      rows.map((row) => {
        const d = (row.attendance_date || row.date || row.check_in_at || '').slice(0, 10)
        const eid = Number(row.employee_id ?? row.employee?.id)
        return `${eid}:${d}`
      }),
    )

    const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    const defaultSchedule = schedules.find((s) => s.is_default) || schedules[0] || null
    const approvedReqs = (appData?.requests || appData?.permissionRequests || []).filter(
      (r) => String(r.status || '').toLowerCase() === 'approved' && (r.type === 'Day Off' || r.type === 'Personal Leave'),
    )
    const reqsByEmp = new Map()
    for (const r of approvedReqs) {
      const eid = Number(r.employee_id)
      const list = reqsByEmp.get(eid)
      if (list) list.push(r)
      else reqsByEmp.set(eid, [r])
    }

    const targetEmployees = employees
      .filter((emp) => (emp.status || 'active') === 'active')
      .filter((emp) => !employeeId || String(emp.id) === String(employeeId))

    const syntheticRows = []
    for (const dateStr of dates) {
      const dayOfWeek = new Date(`${dateStr}T00:00:00`).getDay()
      const dayKey = DAY_KEYS[dayOfWeek]
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6

      for (const emp of targetEmployees) {
        const hireDate = emp.hire_date ? String(emp.hire_date).slice(0, 10) : ''
        if (hireDate && dateStr < hireDate) continue
        if (existingKeys.has(`${emp.id}:${dateStr}`)) continue

        const empReqs = reqsByEmp.get(Number(emp.id))
        const matchedReq = empReqs?.find((r) => {
          const start = String(r.request_date || '').slice(0, 10)
          const end = String(r.request_date_end || start).slice(0, 10)
          return start && dateStr >= start && dateStr <= end
        })

        let derivedStatus = 'absent'
        if (matchedReq?.type === 'Day Off') {
          derivedStatus = 'day_off'
        } else if (matchedReq?.type === 'Personal Leave') {
          derivedStatus = 'on_leave'
        } else {
          const empSchedule = scheduleByEmp[Number(emp.id)] || emp.work_schedule || defaultSchedule
          const isWorkingDay = empSchedule ? Boolean(empSchedule[`${dayKey}_start`]) : !isWeekend
          derivedStatus = isWorkingDay ? 'absent' : 'day_off'
        }

        if (status && derivedStatus !== status) continue

        syntheticRows.push({
          id: `${derivedStatus}-${dateStr}-${emp.id}`,
          employee_id: emp.id,
          employee: emp,
          attendance_date: dateStr,
          date: dateStr,
          check_in_at: null,
          check_out_at: null,
          work_minutes: null,
          status: derivedStatus,
          type: emp.employment_type === 'outdoor_sales' ? 'outdoor' : 'office',
          check_in_address: '',
          check_out_address: '',
          synthetic_absent: derivedStatus === 'absent',
        })
      }
    }

    return [...rows, ...syntheticRows]
  }, [rows, employees, employeeId, appData, schedules, scheduleByEmp, singleDate, todayStr, status, viewMode, period, currentMonth, prevMonth, fromDate, toDate])

  /* ── Client-side filtering (sorted latest record first) ───────── */
  const filtered = useMemo(() => {
    const targetMonth = period === 'this' ? currentMonth : period === 'last' ? prevMonth : ''
    const hasCustomRange = period === 'custom' && fromDate && toDate && toDate >= fromDate

    return displayRows
      .filter((item) => {
        if (viewMode === 'missing_checkout' && (!item.check_in_at || item.check_out_at || item.status === 'absent')) return false
        const itemDate = (item.attendance_date || item.date || item.check_in_at || item.created_at || '').slice(0, 10)
        if (singleDate) {
          if (itemDate && itemDate !== singleDate) return false
        } else if (hasCustomRange) {
          if (itemDate && (itemDate < fromDate || itemDate > toDate)) return false
        } else if (targetMonth) {
          if (itemDate && !itemDate.startsWith(targetMonth)) return false
        }
        if (employeeId && String(item.employee_id ?? item.employee?.id) !== String(employeeId)) return false
        if (department && item.employee?.department?.name !== department) return false
        if (position   && item.employee?.position?.name   !== position)   return false
        if (branch     && item.employee?.branch?.name     !== branch)     return false
        if (type       && item.type !== type)                              return false
        if (status && item.status !== status)                              return false
        return true
      })
      .sort((a, b) => {
        const ta = a.check_in_at || a.attendance_date || a.date || a.created_at || ''
        const tb = b.check_in_at || b.attendance_date || b.date || b.created_at || ''
        return tb > ta ? 1 : tb < ta ? -1 : 0
      })
  }, [displayRows, employeeId, department, position, branch, type, status, viewMode, period, singleDate, currentMonth, prevMonth, fromDate, toDate])

  /* ── Stats (from displayed records) ──────────── */
  const stats = useMemo(() => {
    const total = filtered.length
    const count = (fn) => filtered.filter(fn).length
    const pct   = (n)  => total ? ((n / total) * 100).toFixed(2) + '% of total' : '0%'
    const present     = count((r) => r.status === 'present')
    const late        = count((r) => r.status === 'late')
    const absent      = count((r) => r.status === 'absent')
    const onLeave     = count((r) => r.status === 'on_leave' || r.status === 'half_day')
    const missingOut  = count((r) => r.check_in_at && !r.check_out_at && r.status !== 'absent')
    return [
      { label: 'Present Records',    value: present,    pct: pct(present),   icon: Users,        tone: 'emerald' },
      { label: 'Late Records',       value: late,       pct: pct(late),      icon: Clock,        tone: 'amber'   },
      { label: 'Absent Records',     value: absent,     pct: pct(absent),    icon: UserMinus,    tone: 'rose'    },
      { label: 'On Leave',           value: onLeave,    pct: pct(onLeave),   icon: CalendarCheck,tone: 'sky'     },
      { label: 'Missing Check Out',  value: missingOut, pct: pct(missingOut),icon: LogOut,       tone: 'violet'  },
    ]
  }, [filtered])

  /* ── Pagination ───────────────────────────────────────────────── */
  const effectivePerPage = perPage === 'all' ? Math.max(1, filtered.length) : perPage
  const totalPages  = Math.max(1, Math.ceil(filtered.length / effectivePerPage))
  const safePage    = Math.min(page, totalPages)
  const paginated   = perPage === 'all' ? filtered : filtered.slice((safePage - 1) * effectivePerPage, safePage * effectivePerPage)

  const reset = () => {
    setPeriod('this')
    setFromDate(`${currentMonth}-01`)
    setToDate(localDateString())
    setDept('')
    setPosition('')
    setBranch('')
    setEmployeeId('')
    setStatus('')
    setType('')
    setPage(1)
  }

  /* ── CSV export ───────────────────────────────────────────────── */
  const exportCsv = () => {
    const headers = ['#', 'Code', 'Employee', 'Department', 'Position', 'Check In', 'Check Out', 'Work Hours', 'Status', 'Type', 'Check In Location', 'Check Out Location']
    const csvData = filtered.map((item, i) => [
      i + 1,
      item.employee?.employee_code || '',
      employeeFullName(item.employee),
      item.employee?.department?.name || '',
      item.employee?.position?.name || '',
      item.check_in_at  ? new Date(item.check_in_at).toLocaleString()  : '',
      item.check_out_at ? new Date(item.check_out_at).toLocaleString() : '',
      formatWorkHours(item.work_minutes),
      item.status || '',
      item.type   || '',
      item.check_in_address  || '',
      item.check_out_address || '',
    ])
    const csv  = [headers, ...csvData].map((r) => r.map((v) => `"${v}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const exportLabel = singleDate || (period === 'custom' && fromDate && toDate ? `${fromDate}-to-${toDate}` : (period === 'last' ? prevMonth : period === 'this' ? currentMonth : 'latest'))
    const a    = Object.assign(document.createElement('a'), { href: url, download: `attendance-${exportLabel}.csv` })
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      {/* ── Actions Bar ───────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
        >
          <Download size={14} />
          Export CSV
        </button>
        <button
          type="button"
          onClick={load}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin text-emerald-500' : ''} />
          Refresh
        </button>
      </div>

      {/* ── Stats row ───────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
        {stats.map((stat) => <StatCard key={stat.label} {...stat} />)}
      </div>

      {/* ── Unified Filter + Table Card ─────────────────────────── */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* Compact Filter Bar */}
        <div className="border-b border-slate-100 bg-slate-50/40 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/30">
          <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
            {/* Period Date */}
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">Period</label>
              <select
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                value={period}
                onChange={(e) => { setPeriod(e.target.value); setPage(1) }}
              >
                <option value="latest">Latest Data</option>
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="this">This Month</option>
                <option value="last">Last Month</option>
                <option value="custom">Custom</option>
              </select>
            </div>

            {period === 'custom' && (
              <>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">From</label>
                  <input
                    type="date"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    value={fromDate}
                    max={toDate || undefined}
                    onChange={(e) => { setFromDate(e.target.value); setPage(1) }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">To</label>
                  <input
                    type="date"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    value={toDate}
                    min={fromDate || undefined}
                    onChange={(e) => { setToDate(e.target.value); setPage(1) }}
                  />
                </div>
              </>
            )}

            {/* Employee searchable dropdown */}
            <EmployeeFilterDropdown
              employees={employees}
              value={employeeId}
              onChange={(id) => { setEmployeeId(id); setPage(1) }}
            />

            {/* Department */}
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">Department</label>
              <select
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                value={department}
                onChange={(e) => { setDept(e.target.value); setPage(1) }}
              >
                <option value="">All Departments</option>
                {departments.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>

            {/* Position */}
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">Position</label>
              <select
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                value={position}
                onChange={(e) => { setPosition(e.target.value); setPage(1) }}
              >
                <option value="">All Positions</option>
                {positions.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>

            {/* Branch */}
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">Branch</label>
              <select
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                value={branch}
                onChange={(e) => { setBranch(e.target.value); setPage(1) }}
              >
                <option value="">All Branches</option>
                {branches.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>

            {/* Status */}
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">Status</label>
              <select
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">All Status</option>
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="absent">Absent</option>
                <option value="day_off">Day Off</option>
                <option value="half_day">Half Day</option>
                <option value="on_leave">On Leave</option>
              </select>
            </div>

            {/* Attendance Type + Reset */}
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">Type</label>
                <select
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  value={type}
                  onChange={(e) => { setType(e.target.value); setPage(1) }}
                >
                  <option value="">All Types</option>
                  <option value="office">Office</option>
                  <option value="outdoor">Outdoor</option>
                </select>
              </div>
              {[period !== 'this', department, position, branch, employeeId, status, type].some(Boolean) && (
                <button
                  type="button"
                  onClick={reset}
                  title="Reset filters"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ── Table ───────────────────────────────────────────────── */}
        <ResponsiveReportTable
          loading={loading}
          loadingText="Loading attendance records..."
          emptyTitle="No attendance records found."
          rows={paginated}
          tableOnMobile
          minWidthClass="min-w-[780px] lg:min-w-[1320px]"
          onRowClick={(item) => setDetailItem(item)}
          columns={[
            {
              key: 'no',
              label: '#',
              align: 'center',
              nowrap: true,
              render: (_item, idx) => <span className="text-slate-400">{(safePage - 1) * effectivePerPage + idx + 1}</span>,
            },
            {
              key: 'employee',
              label: 'Employee',
              render: (item) => {
                const fullName = employeeFullName(item.employee)
                const photo = item.employee?.photo_url
                return (
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100 text-xs font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                      {photo ? <img src={photo} alt={fullName} loading="lazy" decoding="async" className="h-full w-full object-cover" /> : initials(fullName)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-slate-100">{fullName || '–'}</p>
                      <p className="whitespace-nowrap text-[11px] text-slate-400">{item.employee?.employee_code || '–'}</p>
                    </div>
                  </div>
                )
              },
            },
            {
              key: 'date',
              label: 'Date',
              nowrap: true,
              render: (item) => {
                const raw = (item.attendance_date || item.date || item.check_in_at || '').slice(0, 10)
                if (!raw) return <span className="text-slate-400">–</span>
                const d = new Date(`${raw}T00:00:00`)
                const label = Number.isNaN(d.getTime())
                  ? raw
                  : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
                const dayShort = Number.isNaN(d.getTime())
                  ? ''
                  : d.toLocaleDateString([], { weekday: 'short' })
                return (
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{label}</span>
                    {dayShort && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {dayShort}
                      </span>
                    )}
                  </div>
                )
              },
            },
            {
              key: 'department',
              label: 'Department',
              desktopOnly: true,
              render: (item) => <span className="text-slate-600 dark:text-slate-300">{item.employee?.department?.name || '–'}</span>,
            },
            {
              key: 'position',
              label: 'Position',
              nowrap: true,
              desktopOnly: true,
              render: (item) => <span className="text-slate-600 dark:text-slate-300">{item.employee?.position?.name || '–'}</span>,
            },
            {
              key: 'check_in',
              label: 'Check In',
              nowrap: true,
              render: (item) =>
                item.synthetic_absent
                  ? <AbsentDayCell date={item.attendance_date} />
                  : <TimeCell datetime={item.check_in_at} isLate={item.status === 'late'} />,
            },
            {
              key: 'check_out',
              label: 'Check Out',
              nowrap: true,
              render: (item) =>
                item.check_out_at
                  ? <TimeCell datetime={item.check_out_at} isLate={false} />
                  : (
                    <div>
                      <span className="text-slate-400">–</span>
                      {Boolean(item.check_in_at) && <p className="text-[11px] text-amber-500">Not yet</p>}
                    </div>
                  ),
            },
            {
              key: 'work_hours',
              label: 'Working Hours',
              nowrap: true,
              render: (item) => (
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {item.work_minutes ? formatWorkHours(item.work_minutes) : '–'}
                </span>
              ),
            },
            {
              key: 'status',
              label: 'Status',
              nowrap: true,
              render: (item) => {
                const statusInfo = STATUS_STYLE[item.status] || { label: item.status, cls: 'bg-slate-100 text-slate-600' }
                return (
                  <span className={clsx('inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold', statusInfo.cls)}>
                    {statusInfo.label}
                  </span>
                )
              },
            },
            {
              key: 'type',
              label: 'Type',
              nowrap: true,
              desktopOnly: true,
              render: (item) => {
                const typeInfo = TYPE_STYLE[item.type] || { label: item.type, cls: 'bg-slate-100 text-slate-600' }
                return item.type ? (
                  <span className={clsx('inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold', typeInfo.cls)}>
                    {typeInfo.label}
                  </span>
                ) : '–'
              },
            },
            {
              key: 'check_in_location',
              label: 'Check In Location',
              desktopOnly: true,
              cellClass: 'max-w-[160px]',
              render: (item) => <LocationCell item={item} type="check_in" />,
            },
            {
              key: 'check_out_location',
              label: 'Check Out Location',
              desktopOnly: true,
              cellClass: 'max-w-[160px]',
              render: (item) => <LocationCell item={item} type="check_out" />,
            },
            {
              key: 'photo',
              label: 'Photo',
              desktopOnly: true,
              render: (item) => (
                <div onClick={(e) => e.stopPropagation()}>
                  <PhotoButton item={item} onView={setPhotoPreview} />
                </div>
              ),
            },
            {
              key: 'action',
              label: 'Action',
              nowrap: true,
              render: (item) => {
                const mapUrl = attendanceLocationMapUrl(item, 'check_in')
                return (
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <ActionBtn icon={Eye} label="View" tone="slate" onClick={() => setDetailItem(item)} />
                    <ActionBtn icon={Pencil} label="Edit" tone="sky" onClick={() => setEditing(item)} />
                    {mapUrl && (
                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="grid h-8 w-8 place-items-center rounded-lg border border-emerald-200 text-emerald-600 transition hover:bg-emerald-50 dark:border-emerald-900/60 dark:hover:bg-emerald-950/30"
                        title="View on map"
                      >
                        <MapPin size={14} />
                      </a>
                    )}
                  </div>
                )
              },
            },
          ]}
          renderMobileCard={(item) => {
            const fullName = employeeFullName(item.employee)
            const photo = item.employee?.photo_url
            const statusInfo = STATUS_STYLE[item.status] || { label: item.status, cls: 'bg-slate-100 text-slate-600' }
            const checkInStr = item.check_in_at
              ? new Date(item.check_in_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
              : '–'
            const checkOutStr = item.check_out_at
              ? new Date(item.check_out_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
              : (item.check_in_at ? 'Not yet' : '–')
            return (
              <ReportRecordCard
                title={fullName || '–'}
                subtitle={`${item.employee?.employee_code || '–'} · ${item.employee?.position?.name || item.employee?.department?.name || '–'}`}
                avatar={
                  <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100 text-xs font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                    {photo ? <img src={photo} alt={fullName} className="h-full w-full object-cover" /> : initials(fullName)}
                  </div>
                }
                badge={
                  <span className={clsx('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold', statusInfo.cls)}>
                    {statusInfo.label}
                  </span>
                }
                meta={[
                  { label: 'Check In', value: item.synthetic_absent ? item.attendance_date : checkInStr },
                  { label: 'Check Out', value: checkOutStr },
                  { label: 'Working Hours', value: item.work_minutes ? formatWorkHours(item.work_minutes) : '–' },
                  { label: 'Type', value: item.type ? (TYPE_STYLE[item.type]?.label || item.type) : '–' },
                ]}
                actions={
                  <button
                    type="button"
                    onClick={() => setEditing(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-300"
                  >
                    <Pencil size={12} />
                    Edit
                  </button>
                }
                onDetails={() => setDetailItem(item)}
              />
            )
          }}
        />

        {/* ── Footer / Pagination ───────────────────────────────── */}
        {!loading && filtered.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Showing {(safePage - 1) * effectivePerPage + 1} to {Math.min(safePage * effectivePerPage, filtered.length)} of {filtered.length} entries
            </p>
            <div className="flex items-center gap-2">
              {totalPages > 1 && <Pagination page={safePage} totalPages={totalPages} onChange={setPage} />}
              {/* Per page */}
              <select
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                value={perPage}
                onChange={(e) => {
                  const val = e.target.value
                  setPerPage(val === 'all' ? 'all' : Number(val))
                  setPage(1)
                }}
              >
                <option value="all">All</option>
                {[10, 25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} / page</option>)}
              </select>
            </div>
          </div>
        )}
      </div>

      {editingAttendance && (
        <EditAttendanceModal
          attendance={editingAttendance}
          isLoaded={isLoaded}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load() }}
        />
      )}

      {photoPreview && (
        <PhotoPreviewModal preview={photoPreview} onClose={() => setPhotoPreview(null)} />
      )}

      <ReportDetailModal
        open={Boolean(detailItem)}
        title={detailItem ? (employeeFullName(detailItem.employee) || 'Attendance Detail') : ''}
        subtitle={detailItem ? `${detailItem.employee?.employee_code || '–'} · ${detailItem.employee?.department?.name || '–'}` : ''}
        badge={detailItem ? (
          <span className={clsx('inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold', (STATUS_STYLE[detailItem.status] || {}).cls || 'bg-slate-100 text-slate-600')}>
            {(STATUS_STYLE[detailItem.status] || {}).label || detailItem.status}
          </span>
        ) : null}
        onClose={() => setDetailItem(null)}
        fields={detailItem ? [
          { label: 'Date', value: detailItem.attendance_date || '–' },
          { label: 'Position', value: detailItem.employee?.position?.name || '–' },
          { label: 'Type', value: detailItem.type ? (TYPE_STYLE[detailItem.type]?.label || detailItem.type) : '–' },
          { label: 'Check In', value: detailItem.check_in_at ? <TimeCell datetime={detailItem.check_in_at} isLate={detailItem.status === 'late'} /> : '–' },
          { label: 'Check Out', value: detailItem.check_out_at ? <TimeCell datetime={detailItem.check_out_at} isLate={false} /> : '–' },
          { label: 'Working Hours', value: detailItem.work_minutes ? formatWorkHours(detailItem.work_minutes) : '–' },
          { label: 'Late Minutes', value: detailItem.late_minutes > 0 ? `${detailItem.late_minutes} min` : '0 min' },
          { label: 'Check In Location', value: <LocationCell item={detailItem} type="check_in" />, wide: true },
          { label: 'Check Out Location', value: <LocationCell item={detailItem} type="check_out" />, wide: true },
          { label: 'Photo', value: <PhotoButton item={detailItem} onView={setPhotoPreview} /> },
        ] : []}
        footer={detailItem ? (
          <button
            type="button"
            onClick={() => { const row = detailItem; setDetailItem(null); setEditing(row) }}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700"
          >
            <Pencil size={14} /> Edit Attendance
          </button>
        ) : null}
      />
    </div>
  )
}

/* ── Sub-components ──────────────────────────────────────────────── */

function EmployeeFilterDropdown({ employees = [], value, onChange }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const selected = useMemo(
    () => employees.find((e) => String(e.id) === String(value)) || null,
    [employees, value],
  )

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return employees
    return employees.filter((e) => {
      const name = employeeFullName(e).toLowerCase()
      const code = (e.employee_code || '').toLowerCase()
      return name.includes(q) || code.includes(q)
    })
  }, [employees, query])

  const pick = (id) => {
    onChange(id)
    setOpen(false)
    setQuery('')
  }

  return (
    <div className="relative">
      <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">Employee</label>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-left text-xs font-semibold text-slate-800 outline-none transition hover:border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="truncate">
          {selected ? `${employeeFullName(selected)}${selected.employee_code ? ` (${selected.employee_code})` : ''}` : 'All Employees'}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {selected && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear employee"
              onClick={(e) => { e.stopPropagation(); pick('') }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <X size={13} />
            </span>
          )}
          <ChevronDown size={15} className={clsx('text-slate-400 transition', open && 'rotate-180')} />
        </span>
      </button>

      {open && (
        <>
          <button type="button" aria-label="Close" className="fixed inset-0 z-30 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute left-0 right-0 top-[calc(100%+0.4rem)] z-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-slate-100 p-2 dark:border-slate-800">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name or ID..."
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>
            <div className="max-h-56 overflow-y-auto p-1" role="listbox">
              <button
                type="button"
                onClick={() => pick('')}
                className={clsx(
                  'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition',
                  !value ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800',
                )}
              >
                <span>All Employees</span>
                {!value && <Check size={14} />}
              </button>
              {matches.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-slate-400">No employees found</p>
              ) : (
                matches.map((emp) => {
                  const active = String(emp.id) === String(value)
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => pick(String(emp.id))}
                      className={clsx(
                        'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition',
                        active ? 'bg-emerald-50 font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800',
                      )}
                    >
                      <span className="truncate">{employeeFullName(emp)}</span>
                      <span className="shrink-0 font-mono text-[11px] text-slate-400">{emp.employee_code || ''}</span>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function StatCard({ label, value, pct, icon: Icon, tone }) {
  const tones = {
    emerald: {
      icon: 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20 dark:bg-emerald-950/60 dark:text-emerald-400',
      badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
      bar: 'bg-emerald-500',
    },
    amber: {
      icon: 'bg-amber-50 text-amber-600 ring-1 ring-amber-500/20 dark:bg-amber-950/60 dark:text-amber-400',
      badge: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
      bar: 'bg-amber-500',
    },
    rose: {
      icon: 'bg-rose-50 text-rose-600 ring-1 ring-rose-500/20 dark:bg-rose-950/60 dark:text-rose-400',
      badge: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
      bar: 'bg-rose-500',
    },
    sky: {
      icon: 'bg-sky-50 text-sky-600 ring-1 ring-sky-500/20 dark:bg-sky-950/60 dark:text-sky-400',
      badge: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
      bar: 'bg-sky-500',
    },
    violet: {
      icon: 'bg-violet-50 text-violet-600 ring-1 ring-violet-500/20 dark:bg-violet-950/60 dark:text-violet-400',
      badge: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
      bar: 'bg-violet-500',
    },
  }
  const t = tones[tone] || tones.emerald

  return (
    <div className="group relative flex items-center gap-3 overflow-hidden rounded-2xl border border-slate-200/85 bg-white px-3.5 py-2.5 shadow-2xs transition-all duration-150 hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <span className={clsx('absolute inset-y-2 left-0 w-1 rounded-r-full opacity-75', t.bar)} />
      <div className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-lg', t.icon)}>
        <Icon size={17} strokeWidth={2.1} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>
        <div className="mt-0.5 flex items-baseline justify-between gap-1.5">
          <p className="truncate text-lg font-extrabold leading-tight tracking-tight tabular-nums text-slate-950 dark:text-white">
            {value}
          </p>
          {pct && (
            <span className={clsx('shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums', t.badge)}>
              {pct.replace(' of total', '')}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

function TimeCell({ datetime, isLate }) {
  if (!datetime) return <span className="text-slate-400">–</span>
  const d    = new Date(datetime)
  const time = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
  const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  return (
    <div className="flex items-start gap-2">
      <span className={clsx('mt-[5px] h-2 w-2 shrink-0 rounded-full', isLate ? 'bg-amber-400' : 'bg-emerald-500')} />
      <div>
        <p className="font-semibold text-slate-900 dark:text-slate-100">{time}</p>
        <p className="text-[11px] text-slate-400">{date}</p>
      </div>
    </div>
  )
}

function AbsentDayCell({ date }) {
  const d = new Date(`${date}T00:00:00`)
  const label = Number.isNaN(d.getTime())
    ? date
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

  return (
    <div className="flex items-start gap-2">
      <span className="mt-[5px] h-2 w-2 shrink-0 rounded-full bg-rose-500" />
      <div>
        <p className="font-semibold text-rose-700 dark:text-rose-300">Absent Day</p>
        <p className="text-[11px] text-slate-400">{label}</p>
      </div>
    </div>
  )
}

function LocationCell({ item, type = 'check_in' }) {
  const address = type === 'check_in' ? item.check_in_address  : item.check_out_address
  const lat     = type === 'check_in' ? item.check_in_latitude : item.check_out_latitude
  const mapUrl  = attendanceLocationMapUrl(item, type)

  if (!address && !lat) return <span className="text-slate-400">–</span>

  const lng   = type === 'check_in' ? item.check_in_longitude : item.check_out_longitude
  const label = address || `${parseFloat(lat).toFixed(4)}, ${parseFloat(lng).toFixed(4)}`
  const Inner = (
    <>
      <MapPin size={13} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">{label}</p>
        {lat && <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">GPS Verified</p>}
      </div>
    </>
  )

  if (mapUrl) {
    return (
      <a href={mapUrl} target="_blank" rel="noreferrer" className="flex items-start gap-1.5 hover:opacity-80">
        {Inner}
      </a>
    )
  }
  return <div className="flex items-start gap-1.5">{Inner}</div>
}

function ActionBtn({ icon: Icon, label, tone, onClick }) {
  const tones = {
    slate: 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800',
    sky:   'border-sky-200   text-sky-600   hover:bg-sky-50   dark:border-sky-900/60 dark:hover:bg-sky-950/30',
  }
  return (
    <button
      onClick={onClick}
      title={label}
      className={clsx('grid h-8 w-8 place-items-center rounded-lg border transition', tones[tone])}
    >
      <Icon size={14} />
    </button>
  )
}

function attendancePhotoItems(item) {
  return [
    { label: 'Check In', url: item.check_in_photo_url || item.photo_url },
    { label: 'Check Out', url: item.check_out_photo_url },
  ].filter((photo) => photo.url)
}

function PhotoButton({ item, onView }) {
  const photos = attendancePhotoItems(item)

  if (photos.length === 0) {
    return <span className="text-slate-400">-</span>
  }

  return (
    <button
      type="button"
      onClick={() => onView({ item, photos })}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 px-2.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-900/60 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
      title="View photo"
    >
      <Image size={14} />
      View
    </button>
  )
}

function PhotoPreviewModal({ preview, onClose }) {
  const [activeUrl, setActiveUrl] = useState(preview.photos[0]?.url || null)
  const activePhoto = preview.photos.find((photo) => photo.url === activeUrl) || preview.photos[0]
  const employeeName = employeeFullName(preview.item.employee)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600">Attendance Photo</p>
            <h3 className="mt-1 text-lg font-bold text-slate-950 dark:text-white">{employeeName || '-'}</h3>
            <p className="text-sm text-slate-500">{preview.item.employee?.employee_code || '-'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close photo preview"
          >
            <X size={18} />
          </button>
        </div>

        {preview.photos.length > 1 && (
          <div className="flex gap-2 px-5 pt-4">
            {preview.photos.map((photo) => (
              <button
                key={photo.label}
                type="button"
                onClick={() => setActiveUrl(photo.url)}
                className={clsx(
                  'h-9 rounded-lg px-3 text-xs font-bold transition',
                  activePhoto?.url === photo.url
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800',
                )}
              >
                {photo.label}
              </button>
            ))}
          </div>
        )}

        <div className="p-5">
          {activePhoto?.url ? (
            <img
              src={activePhoto.url}
              alt={`${activePhoto.label} attendance photo for ${employeeName}`}
              className="max-h-[70vh] w-full rounded-xl border border-slate-100 object-contain dark:border-slate-800"
            />
          ) : (
            <div className="grid h-64 place-items-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400 dark:border-slate-700">
              No photo available.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Pagination({ page, totalPages, onChange }) {
  const pages = []
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i)
  } else {
    pages.push(1)
    if (page > 3)              pages.push('…')
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i)
    if (page < totalPages - 2) pages.push('…')
    pages.push(totalPages)
  }

  return (
    <div className="flex items-center gap-1">
      <PageBtn disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={15} />
      </PageBtn>
      {pages.map((p, i) =>
        p === '…'
          ? <span key={`ellipsis-${i}`} className="px-1 text-slate-400">...</span>
          : (
            <PageBtn key={p} active={p === page} onClick={() => onChange(p)}>
              {p}
            </PageBtn>
          )
      )}
      <PageBtn disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        <ChevronRight size={15} />
      </PageBtn>
    </div>
  )
}

function PageBtn({ children, active, disabled, onClick }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        'grid h-9 min-w-[2.25rem] place-items-center rounded-lg border px-2 text-sm font-semibold transition',
        active
          ? 'border-emerald-600 bg-emerald-600 text-white'
          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
      )}
    >
      {children}
    </button>
  )
}
