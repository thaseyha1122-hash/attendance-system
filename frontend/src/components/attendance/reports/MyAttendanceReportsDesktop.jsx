import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle, Calendar, ChevronLeft, ChevronRight, Clock, Eye,
  FileSpreadsheet, Printer, Timer, UserMinus, Users,
} from 'lucide-react'
import clsx from 'clsx'
import { EmptyState, FloatingSpinner } from '../../shared/UI'
import {
  StatusBadge, SummaryCard, formatMobileDate,
  formatBranchName, formatPeriodLabel, formatWorkHours, inputCls,
} from './attendanceReportShared'
import { formatTime } from '../../../utils/format'

const PAGE_SIZE = 7

export default function MyAttendanceReportsDesktop({
  summary, records, allRecords = records, loading, month,
  period = 'this', customFrom = '', customTo = '', monthRange: propMonthRange,
  status = '', type = '', branch = '',
  onPeriodChange, onCustomFromChange, onCustomToChange,
  onStatusChange, onTypeChange, onBranchChange,
  onReset, onView, canExport, exporting, exportCsv, onPrint,
  openPermissionRequest,
}) {
  const [page, setPage] = useState(1)

  const monthRange = useMemo(() => propMonthRange || getMonthRange(month), [propMonthRange, month])
  const daysInMonth = useMemo(() => {
    const start = new Date(`${monthRange.from}T12:00:00`)
    const end = new Date(`${monthRange.to}T12:00:00`)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 30
    return Math.max(1, Math.round((end - start) / 86400000) + 1)
  }, [monthRange])

  useEffect(() => {
    // Reset pagination when the report rows change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPage(1)
  }, [records, month])

  const totalPages = Math.max(1, Math.ceil(records.length / PAGE_SIZE))
  const paged = records.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const pct = (n) => {
    const val = (((n ?? 0) / Math.max(daysInMonth, 1)) * 100)
    return val === 0 ? '0%' : `${val.toFixed(1)}%`
  }

  const statCards = [
    { label: 'Present Days', value: summary.present ?? 0, pct: pct(summary.present), filterStatus: 'present', icon: Users, tone: 'emerald' },
    { label: 'Late Check In', value: summary.late ?? 0, pct: pct(summary.late), filterStatus: 'late', icon: Clock, tone: 'orange' },
    { label: 'Absent Days', value: summary.absent ?? 0, pct: pct(summary.absent), filterStatus: 'absent', icon: UserMinus, tone: 'rose' },
    { label: 'Early Check Out', value: summary.early_checkout ?? 0, pct: pct(summary.early_checkout), filterStatus: 'early_checkout', icon: AlertCircle, tone: 'yellow' },
    { label: 'Day Off', value: summary.day_off ?? 0, pct: pct(summary.day_off), filterStatus: 'day_off', icon: Calendar, tone: 'sky' },
    { label: 'Missing Check In', value: summary.missing_checkin ?? summary.missing_attendance ?? 0, pct: pct(summary.missing_checkin ?? summary.missing_attendance), filterStatus: 'missing_checkin', icon: AlertCircle, tone: 'violet' },
    { label: 'Missing Check Out', value: summary.missing_checkout ?? 0, pct: pct(summary.missing_checkout), filterStatus: 'missing_checkout', icon: AlertCircle, tone: 'fuchsia' },
    { label: 'Personal Leave', value: summary.personal_request ?? summary.on_leave ?? 0, pct: pct(summary.personal_request ?? summary.on_leave), filterStatus: 'personal_request', icon: AlertCircle, tone: 'blue' },
    { label: 'Half Day', value: summary.half_day ?? 0, pct: pct(summary.half_day), filterStatus: 'half_day', icon: Clock, tone: 'amber' },
    { label: 'Total Working Hours', value: formatWorkHours(summary.total_work_minutes), pct: null, trend: `${summary.total_records ?? 0} days logged`, icon: Timer, tone: 'sky' },
  ]

  const calendarCells = useMemo(() => buildCalendarCells(month), [month])

  return (
    <div className="space-y-6 pb-8">
      {/* Header actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 text-sm shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <Calendar size={15} className="text-emerald-500" />
          <span className="font-semibold text-slate-700 dark:text-slate-200">{formatPeriodLabel(monthRange.from, monthRange.to)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canExport && (
            <button
              type="button"
              onClick={exportCsv}
              disabled={exporting}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <FileSpreadsheet size={16} />
              {exporting ? 'Exporting…' : 'Export Excel'}
            </button>
          )}
          <button
            type="button"
            onClick={() => (onPrint ? onPrint() : window.print())}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Printer size={16} />
            Print
          </button>
        </div>
      </div>

      {/* Stat cards — compact 5-column grid (2 slim rows of 5) & clickable status filter */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {statCards.map((c) => (
          <SummaryCard
            key={c.label}
            {...c}
            active={Boolean(c.filterStatus && status === c.filterStatus)}
            onClick={c.filterStatus ? () => onStatusChange?.(status === c.filterStatus ? '' : c.filterStatus) : undefined}
          />
        ))}
      </div>

      {/* Filters (Auto-filter on change) */}
      <div className="rounded-xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className={clsx('grid gap-3', period === 'custom' ? 'lg:grid-cols-4 xl:grid-cols-7' : 'lg:grid-cols-5')}>
          <FilterSelect label="Period Date">
            <select className={inputCls} value={period} onChange={(e) => onPeriodChange?.(e.target.value)}>
              <option value="this">This Month</option>
              <option value="last">Last Month</option>
              <option value="custom">Custom</option>
            </select>
          </FilterSelect>
          {period === 'custom' && (
            <>
              <FilterSelect label="From Date">
                <input
                  type="date"
                  className={inputCls}
                  value={customFrom}
                  max={customTo || undefined}
                  onChange={(e) => onCustomFromChange?.(e.target.value)}
                />
              </FilterSelect>
              <FilterSelect label="To Date">
                <input
                  type="date"
                  className={inputCls}
                  value={customTo}
                  min={customFrom || undefined}
                  onChange={(e) => onCustomToChange?.(e.target.value)}
                />
              </FilterSelect>
            </>
          )}
          <FilterSelect label="Status">
            <select className={inputCls} value={status} onChange={(e) => onStatusChange(e.target.value)}>
              <option value="">All Status</option>
              <option value="present">Present</option>
              <option value="late">Late Check In</option>
              <option value="early_checkout">Early Check Out</option>
              <option value="day_off">Day Off</option>
              <option value="missing_checkin">Missing Check In</option>
              <option value="missing_checkout">Missing Check Out</option>
              <option value="personal_request">Personal Leave</option>
              <option value="half_day">Half Day</option>
              <option value="absent">Absent</option>
            </select>
          </FilterSelect>
          <FilterSelect label="Attendance Type">
            <select className={inputCls} value={type} onChange={(e) => onTypeChange(e.target.value)}>
              <option value="">All Types</option>
              <option value="office">Office</option>
              <option value="outdoor">Outdoor</option>
            </select>
          </FilterSelect>
          <FilterSelect label="Work Location">
            <select className={inputCls} value={branch} onChange={(e) => onBranchChange(e.target.value)}>
              <option value="">All Locations</option>
              {[...new Set(allRecords.map((r) => formatBranchName(r.branch)).filter(Boolean))].map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </FilterSelect>
          <div className="flex items-end">
            <button type="button" onClick={onReset} className="h-11 w-full rounded-xl border border-slate-200 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700">Reset Filters</button>
          </div>
        </div>
      </div>

      {/* Attendance History table (full width) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <Calendar size={16} />
            </span>
            <h3 className="text-base font-extrabold tracking-tight text-slate-950 dark:text-white">Attendance History</h3>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {records.length} {records.length === 1 ? 'record' : 'records'}
          </span>
        </div>
        {loading ? (
          <div className="py-12"><FloatingSpinner /></div>
        ) : records.length === 0 ? (
          <div className="p-6"><EmptyState title="No attendance records" description="No data for this period." /></div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    {['No.', 'Date', 'Check In', 'Check Out', 'Working Hours', 'Late', 'Status', 'Action'].map((h, idx) => (
                      <th key={h} className={clsx('whitespace-nowrap px-4 py-3.5', idx === 0 && 'w-14 text-center', idx === 7 && 'text-right')}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {records.map((row, idx) => {
                    const rowNum = idx + 1
                    const isLate = Number(row.late_minutes) > 0
                    return (
                      <tr
                        key={row.id}
                        className="group cursor-pointer transition-colors hover:bg-emerald-50/40 dark:hover:bg-slate-800/40"
                        onClick={() => onView(row)}
                      >
                        <td className="whitespace-nowrap px-4 py-3.5 text-center font-mono text-xs font-semibold text-slate-400">
                          {rowNum}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span className="font-bold text-slate-900 dark:text-white">{formatMobileDate(row.attendance_date)}</span>
                          <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            {formatDayShort(row.attendance_date)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                          {row.check_in_at ? (
                            <span className="inline-flex items-center gap-2">
                              <span className={clsx('h-1.5 w-1.5 rounded-full', isLate ? 'bg-amber-500' : 'bg-emerald-500')} />
                              {formatTime(row.check_in_at)}
                            </span>
                          ) : <span className="text-slate-400">–</span>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                          {row.check_out_at ? formatTime(row.check_out_at) : <span className="text-slate-400">–</span>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatWorkHours(row.work_minutes)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                          {isLate ? (
                            <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
                              {row.late_minutes}m
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-slate-400">–</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <StatusBadge status={row.display_status || row.status} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => onView(row)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
                          >
                            <Eye size={13} /> Details
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t border-slate-100 px-5 py-3 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Showing all {records.length} {records.length === 1 ? 'entry' : 'entries'}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function ReportStatCard({ label, value, pct, trend, trendUp, icon: Icon, tone }) {
  const tones = {
    emerald: 'bg-emerald-100 text-emerald-600',
    amber: 'bg-amber-100 text-amber-600',
    orange: 'bg-orange-100 text-orange-600',
    yellow: 'bg-yellow-100 text-yellow-700',
    rose: 'bg-rose-100 text-rose-600',
    sky: 'bg-sky-100 text-sky-600',
    violet: 'bg-violet-100 text-violet-600',
    fuchsia: 'bg-fuchsia-100 text-fuchsia-600',
    blue: 'bg-blue-100 text-blue-600',
  }
  return (
    <div className="rounded-xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className={clsx('grid h-10 w-10 place-items-center rounded-xl', tones[tone])}>
        <Icon size={20} />
      </div>
      <p className="mt-3 text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">
        {value}
        {pct != null && <span className="ml-1 text-sm font-semibold text-slate-400">{pct}</span>}
      </p>
      {trend && (
        <p className={clsx('mt-1 flex items-center gap-1 text-xs font-semibold', trendUp ? 'text-emerald-600' : 'text-rose-500')}>
          {trendUp ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
          {trend}
        </p>
      )}
    </div>
  )
}

function FilterSelect({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-500">{label}</span>
      {children}
    </label>
  )
}

function DetailCell({ label, value }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/50">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-bold text-slate-900 dark:text-white">{value}</dd>
    </div>
  )
}

function LegendDot({ color, label }) {
  return (
    <span className="flex items-center gap-1">
      <span className={clsx('h-1.5 w-1.5 rounded-full', color)} />
      {label}
    </span>
  )
}

function TablePagination({ page, totalPages, total, onPage }) {
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)
  const pages = useMemo(() => {
    const items = []
    let start = Math.max(1, page - 2)
    let end = Math.min(totalPages, start + 4)
    start = Math.max(1, end - 4)
    for (let i = start; i <= end; i += 1) items.push(i)
    return items
  }, [page, totalPages])

  return (
    <div className="flex flex-col gap-3 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-slate-500">Showing {from} to {to} of {total} entries</p>
      <div className="flex items-center gap-1">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="grid h-8 w-8 place-items-center rounded-lg border disabled:opacity-40">
          <ChevronLeft size={16} />
        </button>
        {pages.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onPage(n)}
            className={clsx(
              'grid h-8 min-w-[2rem] place-items-center rounded-lg px-2 text-sm font-semibold',
              n === page ? 'bg-emerald-600 text-white' : 'border hover:bg-slate-50',
            )}
          >
            {n}
          </button>
        ))}
        <button type="button" disabled={page >= totalPages} onClick={() => onPage(page + 1)} className="grid h-8 w-8 place-items-center rounded-lg border disabled:opacity-40">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}

function getMonthRange(monthStr) {
  const [y, m] = monthStr.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  return {
    from: `${monthStr}-01`,
    to: `${monthStr}-${String(lastDay).padStart(2, '0')}`,
  }
}

function buildCalendarCells(monthStr) {
  const [y, m] = monthStr.split('-').map(Number)
  const firstDow = new Date(y, m - 1, 1).getDay()
  const days = new Date(y, m, 0).getDate()
  const cells = Array(firstDow).fill(null)
  for (let d = 1; d <= days; d += 1) {
    cells.push(`${monthStr}-${String(d).padStart(2, '0')}`)
  }
  return cells
}

function formatDayShort(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(`${dateStr}T12:00:00`)
  return d.toLocaleDateString(undefined, { weekday: 'short' })
}

function statusDotClass(row) {
  const s = row.display_status || row.status
  if (s === 'late') return 'bg-orange-500'
  if (s === 'early_checkout') return 'bg-yellow-500'
  if (s === 'absent') return 'bg-rose-500'
  if (s === 'day_off') return 'bg-sky-500'
  if (s === 'missing_checkin' || s === 'missing_attendance') return 'bg-violet-500'
  if (s === 'missing_checkout') return 'bg-fuchsia-500'
  if (s === 'half_day') return 'bg-amber-500'
  if (s === 'personal_request' || s === 'on_leave' || s === 'leave') return 'bg-blue-500'
  return 'bg-emerald-500'
}

function shiftMonth(monthStr, delta, onChange) {
  const [y, m] = monthStr.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  onChange(next)
}
