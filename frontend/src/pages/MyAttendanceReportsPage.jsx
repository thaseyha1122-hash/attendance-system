import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft, Calendar, Check, ChevronDown, ChevronRight, Clock,
  ClipboardList, Download, FileSpreadsheet, Filter, Printer, MapPin, RotateCcw, Timer, UserMinus, Users, X,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'
import { EmptyState, FloatingSpinner } from '../components/shared/UI'
import AttendanceDetailModal from '../components/attendance/reports/AttendanceDetailModal'
import MyAttendanceReportsDesktop from '../components/attendance/reports/MyAttendanceReportsDesktop'
import {
  StatusBadge, formatHoursCompact,
  formatBranchName,
  formatMobileDate, formatMonthLabel, formatPeriodLabel, formatWorkHours,
} from '../components/attendance/reports/attendanceReportShared'
import { apiError, canAccess } from '../utils/format'

export default function MyAttendanceReportsPage({ user, openPermissionRequest }) {
  const [month, setMonth] = useState(currentMonth())
  const [customOpen, setCustomOpen] = useState(false)
  const [customFrom, setCustomFrom] = useState(firstOfMonth())
  const [customTo, setCustomTo] = useState(todayStr())
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [branch, setBranch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [data, setData] = useState({ employee: null, summary: {}, records: [] })
  const [detail, setDetail] = useState(null)
  const [mobileFullOpen, setMobileFullOpen] = useState(false)
  const [mobileFullTab, setMobileFullTab] = useState('history')
  const [reportModal, setReportModal] = useState(null)
  const [reportLang, setReportLang] = useState('en')
  const [includeSignature, setIncludeSignature] = useState(true)

  const canExport = canAccess(user, ['reports.attendance.export', 'reports.attendance.view_own', 'attendance.view_own'])

  const useRange = customOpen && Boolean(customFrom) && Boolean(customTo) && customTo >= customFrom
  const periodParams = useCallback(() => (useRange ? { from: customFrom, to: customTo } : { month }), [useRange, customFrom, customTo, month])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = periodParams()
      if (status) params.status = status
      if (type) params.type = type
      const res = await api.get('/attendance/reports/employee', { params })
      setData(res.data)
    } catch (ex) {
      setError(apiError(ex))
      setData({ employee: null, summary: {}, records: [] })
    } finally {
      setLoading(false)
    }
  }, [periodParams, status, type])

  useEffect(() => {
    // Reload report data whenever the selected report filters change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const summary = data.summary || {}
  const records = useMemo(() => {
    const list = data.records || []
    if (!branch) return list
    return list.filter((record) => formatBranchName(record.branch) === branch)
  }, [data.records, branch])
  const monthRange = useMemo(() => (useRange ? { from: customFrom, to: customTo } : getMonthRange(month)), [useRange, customFrom, customTo, month])
  const viewMonth = useRange ? customFrom.slice(0, 7) : month
  const changeViewMonth = (value) => { setCustomOpen(false); setMonth(value) }
  const mobileRecords = records.slice(0, 4)

  useEffect(() => {
    // Reset the full mobile view when report filters change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileFullOpen(false)
    setMobileFullTab('history')
  }, [month, customOpen, customFrom, customTo, status, type, branch])

  const period = customOpen ? 'custom' : month === currentMonth() ? 'this' : month === shiftMonthValue(currentMonth(), -1) ? 'last' : 'custom'
  const changePeriod = (value) => {
    if (value === 'this') { setCustomOpen(false); setMonth(currentMonth()) }
    else if (value === 'last') { setCustomOpen(false); setMonth(shiftMonthValue(currentMonth(), -1)) }
    else setCustomOpen(true)
  }

  const REPORT_COPY = {
    en: {
      title: 'EMPLOYEE ATTENDANCE REPORT',
      employeeInfo: 'Employee Information',
      employeeName: 'Employee',
      employeeId: 'Employee ID',
      department: 'Department',
      position: 'Position',
      branch: 'Branch',
      period: 'Report Period',
      workingHours: 'Working Hours',
      attendanceSummary: 'Attendance Summary',
      work: 'Work',
      absence: 'Absent',
      qty: 'Qty',
      total: 'Total',
      present: 'Present',
      late: 'Late',
      earlyCheckout: 'Early Check Out',
      missingOut: 'Missing Check Out',
      absent: 'Absent',
      missingCheckin: 'Missing Check In',
      dayOff: 'Day Off',
      leave: 'Personal Leave',
      halfDay: 'Half Day',
      no: 'No.',
      date: 'Date',
      day: 'Day',
      checkIn: 'Check In',
      checkOut: 'Check Out',
      lateCol: 'Late',
      status: 'Status',
      empty: 'No attendance records for this period.',
      preparedBy: 'Prepared By',
      hrDepartment: 'HR Department',
      reviewedBy: 'Reviewed By',
      departmentManager: 'Department Manager',
      approvedBy: 'Approved By',
      authorizedSignature: 'Authorized Signature',
      company: 'NEXORA Digital Technology',
      statuses: {
        present: 'Present',
        late: 'Late',
        absent: 'Absent',
        day_off: 'Day Off',
        missing_checkout: 'Missing Check Out',
        missing_checkin: 'Missing Check In',
        early_checkout: 'Early Check Out',
        personal_request: 'Personal Leave',
        on_leave: 'On Leave',
        half_day: 'Half Day',
      },
    },
    km: {
      title: 'របាយការណ៍វត្តមានបុគ្គលិក',
      employeeInfo: 'ព័ត៌មានបុគ្គលិក',
      employeeName: 'ឈ្មោះបុគ្គលិក',
      employeeId: 'អត្តលេខបុគ្គលិក',
      department: 'ផ្នែក',
      position: 'តួនាទី',
      branch: 'សាខា',
      period: 'រយៈពេលរបាយការណ៍',
      workingHours: 'ម៉ោងធ្វើការ',
      attendanceSummary: 'សង្ខេបវត្តមាន',
      work: 'ការងារ',
      absence: 'អវត្តមាន',
      qty: 'ចំនួន',
      total: 'សរុប',
      present: 'វត្តមាន',
      late: 'មកយឺត',
      earlyCheckout: 'ចេញមុនម៉ោង',
      missingOut: 'ភ្លេចស្កេនចេញ',
      absent: 'អវត្តមាន',
      missingCheckin: 'ភ្លេចស្កេនចូល',
      dayOff: 'ថ្ងៃឈប់សម្រាក',
      leave: 'ច្បាប់ឈប់ផ្ទាល់ខ្លួន',
      halfDay: 'កន្លះថ្ងៃ',
      no: 'ល.រ',
      date: 'កាលបរិច្ឆេទ',
      day: 'ថ្ងៃ',
      checkIn: 'ស្កេនចូល',
      checkOut: 'ស្កេនចេញ',
      lateCol: 'យឺត',
      status: 'ស្ថានភាព',
      empty: 'មិនមានទិន្នន័យវត្តមានសម្រាប់រយៈពេលនេះទេ។',
      preparedBy: 'រៀបចំដោយ',
      hrDepartment: 'ផ្នែកធនធានមនុស្ស',
      reviewedBy: 'ត្រួតពិនិត្យដោយ',
      departmentManager: 'ប្រធានផ្នែក',
      approvedBy: 'អនុម័តដោយ',
      authorizedSignature: 'ហត្ថលេខាអនុញ្ញាត',
      company: 'NEXORA Digital Technology',
      statuses: {
        present: 'វត្តមាន',
        late: 'មកយឺត',
        absent: 'អវត្តមាន',
        day_off: 'ថ្ងៃឈប់សម្រាក',
        missing_checkout: 'ភ្លេចស្កេនចេញ',
        missing_checkin: 'ភ្លេចស្កេនចូល',
        early_checkout: 'ចេញមុនម៉ោង',
        personal_request: 'ច្បាប់ឈប់ផ្ទាល់ខ្លួន',
        on_leave: 'ច្បាប់ឈប់',
        half_day: 'កន្លះថ្ងៃ',
      },
    },
  }

  const printReport = ({ lang = reportLang, withSignature = includeSignature } = {}) => {
    const t = REPORT_COPY[lang] || REPORT_COPY.en
    const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]))
    const emp = data.employee || user?.employee || {}
    const empName = emp.full_name || [emp.first_name, emp.last_name].filter(Boolean).join(' ') || user?.name || '-'
    const empCode = emp.employee_code || '-'
    const empDept = emp.department?.name || emp.department || '-'
    const empPos = emp.position?.name || emp.position || '-'
    const periodText = formatPeriodLabel(monthRange.from, monthRange.to)

    const workRows = [
      [t.present, summary.present ?? 0, '#047857'],
      [t.late, summary.late ?? 0, '#b45309'],
      [t.earlyCheckout, summary.early_checkout ?? 0, '#b45309'],
      [t.missingOut, summary.missing_checkout ?? 0, '#7c3aed'],
    ]
    const absenceRows = [
      [t.absent, summary.absent ?? 0, '#be123c'],
      [t.missingCheckin, summary.missing_checkin ?? summary.missing_attendance ?? 0, '#7c3aed'],
      [t.dayOff, summary.day_off ?? 0, '#0369a1'],
      [t.leave, summary.personal_request ?? summary.on_leave ?? 0, '#1d4ed8'],
      [t.halfDay, summary.half_day ?? 0, '#b45309'],
    ]
    const workTotal = workRows.reduce((s, [, v]) => s + Number(v || 0), 0)
    const absenceTotal = absenceRows.reduce((s, [, v]) => s + Number(v || 0), 0)
    const summaryRowCount = Math.max(workRows.length, absenceRows.length) + 1

    const summaryBody = Array.from({ length: summaryRowCount }).map((_, idx) => {
      const isTotal = idx === summaryRowCount - 1
      const [wLabel = '', wVal = '', wColor = '#0f172a'] = isTotal ? [t.total, workTotal, '#0f172a'] : (workRows[idx] || [])
      const [aLabel = '', aVal = '', aColor = '#0f172a'] = isTotal ? [t.total, absenceTotal, '#0f172a'] : (absenceRows[idx] || [])
      const bg = idx % 2 === 0 ? '#ffffff' : '#f9fafb'
      const fw = isTotal ? '900' : '700'
      return `<tr style="background:${bg}">
        <td style="border:1px solid #000;padding:4px 8px;text-align:center;color:${wColor};font-weight:${fw}">${esc(wLabel)}</td>
        <td style="border:1px solid #000;padding:4px 8px;text-align:center;color:${wColor};font-weight:${fw}">${esc(wVal)}</td>
        <td style="border:1px solid #000;padding:4px 8px;text-align:center;color:${aColor};font-weight:${fw}">${esc(aLabel)}</td>
        <td style="border:1px solid #000;padding:4px 8px;text-align:center;color:${aColor};font-weight:${fw}">${esc(aVal)}</td>
      </tr>`
    }).join('')

    const totalWorkMins = records.reduce((s, r) => s + Number(r.work_minutes || 0), 0)
    const totalLateMins = records.reduce((s, r) => s + Number(r.late_minutes || 0), 0)

    const statusText = (raw) => {
      const key = String(raw || '').toLowerCase()
      const label = t.statuses[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) || '-'
      const color = key === 'present' ? '#047857'
        : key === 'late' ? '#b45309'
        : key === 'absent' ? '#be123c'
        : key === 'day_off' ? '#0369a1'
        : '#334155'
      return `<span style="color:${color};font-weight:700">${esc(label)}</span>`
    }

    const detailRows = records.map((r, idx) => {
      const d = r.attendance_date ? new Date(`${r.attendance_date}T00:00:00`) : null
      const dayName = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(lang === 'km' ? 'km-KH' : undefined, { weekday: 'short' }) : '-'
      const bg = idx % 2 === 0 ? '#ffffff' : '#f9fafb'
      return `<tr style="background:${bg}">
        <td style="text-align:center">${idx + 1}</td>
        <td>${esc(r.attendance_date || '-')}</td>
        <td style="text-align:center">${esc(dayName)}</td>
        <td style="text-align:center">${esc(shortTime(r.check_in_at) || '–')}</td>
        <td style="text-align:center">${esc(shortTime(r.check_out_at) || '–')}</td>
        <td style="text-align:center">${esc(formatWorkHours(r.work_minutes))}</td>
        <td style="text-align:center">${esc(r.late_minutes > 0 ? `${r.late_minutes}m` : '–')}</td>
        <td style="text-align:center">${statusText(r.display_status || r.status)}</td>
      </tr>`
    }).join('')

    const signatureHtml = withSignature ? `
    <div class="signatures">
      ${[
        [t.preparedBy, t.hrDepartment],
        [t.reviewedBy, t.departmentManager],
        [t.approvedBy, t.authorizedSignature],
      ].map(([title, role]) => `
        <div class="sig-col">
          <div class="sig-title">${esc(title)}</div>
          <div class="sig-line"></div>
          <div class="sig-role">${esc(role)}</div>
        </div>
      `).join('')}
    </div>` : ''

    const win = window.open('', '_blank')
    if (!win) { window.alert('Please allow pop-ups to print.'); return }
    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(t.title)} - ${esc(empName)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Noto Sans Khmer', 'Khmer OS Siemreap', 'Segoe UI', system-ui, sans-serif; color: #000000; margin: 0; padding: 0; font-size: 11px; line-height: 1.45; }
    .title-bar { border-bottom: 2px solid #000000; padding-bottom: 12px; margin-bottom: 20px; text-align: center; }
    .title-bar h1 { margin: 0; font-size: 19px; font-weight: 900; letter-spacing: 0.04em; color: #000000; }
    .top-grid { display: grid; grid-template-columns: 0.72fr 1.28fr; gap: 24px; align-items: start; margin-bottom: 20px; }
    .emp-info h2 { margin: 0 0 12px; font-size: 13px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.04em; color: #000000; }
    .emp-rows { display: grid; grid-template-columns: 120px 1fr; gap: 8px 10px; font-size: 11.5px; }
    .emp-rows .lbl { font-weight: 700; }
    .sum-table { width: 100%; border-collapse: collapse; font-size: 11.5px; color: #000000; }
    .sum-table th { border: 1px solid #000000; padding: 5px 8px; font-weight: 900; background: #fff; }
    .detail-table { width: 100%; border-collapse: collapse; font-size: 11px; color: #000000; }
    .detail-table th { border: 1px solid #000000; padding: 6px 8px; background: #f8fafc; font-weight: 800; text-align: center; color: #000000; }
    .detail-table td { border: 1px solid #000000; padding: 5px 8px; }
    .detail-table tfoot td { border: 1px solid #000000; padding: 6px 8px; font-weight: 900; background: #f8fafc; }
    .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 32px; margin-top: 38px; text-align: center; page-break-inside: avoid; }
    .sig-title { font-weight: 700; font-size: 11.5px; color: #000000; }
    .sig-line { margin: 52px auto 0; width: 160px; border-bottom: 1px dotted #000000; }
    .sig-role { margin-top: 8px; font-weight: 600; font-size: 11px; color: #000000; }
    .doc-footer { margin-top: 32px; border-top: 2px solid #000000; padding-top: 10px; text-align: center; font-size: 10px; font-weight: 600; color: #334155; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="title-bar">
    <h1>${esc(t.title)}</h1>
  </div>

  <div class="top-grid">
    <div class="emp-info">
      <h2>${esc(t.employeeInfo)}</h2>
      <div class="emp-rows">
        <div class="lbl">${esc(t.employeeName)}:</div><div>${esc(empName)}</div>
        <div class="lbl">${esc(t.employeeId)}:</div><div>${esc(empCode)}</div>
        <div class="lbl">${esc(t.position)}:</div><div>${esc(empPos)}</div>
        <div class="lbl">${esc(t.department)}:</div><div>${esc(empDept)}</div>
        <div class="lbl">${esc(t.period)}:</div><div>${esc(periodText)}</div>
        <div class="lbl">${esc(t.workingHours)}:</div><div>${esc(formatWorkHours(totalWorkMins))}</div>
      </div>
    </div>

    <table class="sum-table">
      <thead>
        <tr><th colspan="4" style="text-align:left">${esc(t.attendanceSummary)}</th></tr>
        <tr>
          <th>${esc(t.work)}</th>
          <th style="width:52px">${esc(t.qty)}</th>
          <th>${esc(t.absence)}</th>
          <th style="width:52px">${esc(t.qty)}</th>
        </tr>
      </thead>
      <tbody>${summaryBody}</tbody>
    </table>
  </div>

  <table class="detail-table">
    <thead>
      <tr>
        <th style="width:40px">${esc(t.no)}</th>
        <th>${esc(t.date)}</th>
        <th>${esc(t.day)}</th>
        <th>${esc(t.checkIn)}</th>
        <th>${esc(t.checkOut)}</th>
        <th>${esc(t.workingHours)}</th>
        <th>${esc(t.lateCol)}</th>
        <th>${esc(t.status)}</th>
      </tr>
    </thead>
    <tbody>${detailRows || `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:18px">${esc(t.empty)}</td></tr>`}</tbody>
    <tfoot>
      <tr>
        <td colspan="5" style="text-align:right">${esc(t.total)} (${records.length})</td>
        <td style="text-align:center">${esc(formatWorkHours(totalWorkMins))}</td>
        <td style="text-align:center">${totalLateMins > 0 ? `${totalLateMins}m` : '–'}</td>
        <td></td>
      </tr>
    </tfoot>
  </table>

  ${signatureHtml}

  <div class="doc-footer">${esc(t.company)}</div>
</body>
</html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 200)
  }
  const resetMobileFilters = () => {
    setMonth(currentMonth())
    setCustomOpen(false)
    setCustomFrom(firstOfMonth())
    setCustomTo(todayStr())
    setStatus('')
    setType('')
    setBranch('')
  }

  const exportCsv = async ({ lang = reportLang, withSignature = includeSignature } = {}) => {
    setExporting(true)
    try {
      const t = REPORT_COPY[lang] || REPORT_COPY.en
      const emp = data.employee || user?.employee || {}
      const empName = emp.full_name || [emp.first_name, emp.last_name].filter(Boolean).join(' ') || user?.name || 'Employee'
      const empCode = emp.employee_code || '-'
      const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`

      const lines = [
        [t.title, formatPeriodLabel(monthRange.from, monthRange.to)],
        [t.employeeName, empName, t.employeeId, empCode],
        [],
        [t.no, t.date, t.day, t.checkIn, t.checkOut, t.workingHours, t.late, t.status],
      ]

      records.forEach((r, idx) => {
        const d = r.attendance_date ? new Date(`${r.attendance_date}T00:00:00`) : null
        const dayName = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(lang === 'km' ? 'km-KH' : undefined, { weekday: 'short' }) : '-'
        const statusKey = String(r.display_status || r.status || '').toLowerCase()
        const statusLabel = t.statuses[statusKey] || statusKey.replace(/_/g, ' ')
        lines.push([
          idx + 1,
          r.attendance_date || '-',
          dayName,
          shortTime(r.check_in_at) || '-',
          shortTime(r.check_out_at) || '-',
          formatWorkHours(r.work_minutes),
          r.late_minutes > 0 ? `${r.late_minutes}m` : '0m',
          statusLabel,
        ])
      })

      if (withSignature) {
        lines.push([], [t.empSig, empName], [t.mgrSig, t.sigDate])
      }

      const csv = '\uFEFF' + lines.map((row) => row.map(csvCell).join(',')).join('\n')
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `my-attendance-${lang}-${monthRange.from}-to-${monthRange.to}.csv`
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      window.alert('Export failed.')
    } finally {
      setExporting(false)
    }
  }

  if (!loading && error) {
    return (
      <div className="mx-auto max-w-2xl py-16">
        <EmptyState title="Cannot load attendance reports" description={error} />
      </div>
    )
  }

  return (
    <>
      <div className="w-full space-y-3.5 pb-24 lg:hidden">
        <>
            <MobileFilters
              period={period}
              customFrom={customFrom}
              customTo={customTo}
              monthRange={monthRange}
              status={status}
              type={type}
              branch={branch}
              onPeriodChange={changePeriod}
              onCustomFromChange={setCustomFrom}
              onCustomToChange={setCustomTo}
              onStatusChange={setStatus}
              onTypeChange={setType}
              onBranchChange={setBranch}
              allRecords={data.records || []}
              onReset={resetMobileFilters}
            />

            <MobileReportActions
              canExport={canExport}
              exporting={exporting}
              onExport={() => setReportModal('excel')}
              onPrint={() => setReportModal('print')}
              onCorrection={() => openPermissionRequest?.('Missing Check In')}
            />
            <section>
              <h3 className="mb-3 text-base font-extrabold text-slate-950 dark:text-white">This Month</h3>
              <MobileStatsGrid summary={summary} loading={loading} />
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Calendar size={18} className="text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
                    Attendance History
                    {!loading && records.length > 0 && (
                      <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {records.length}
                      </span>
                    )}
                  </h3>
                </div>
                {records.length > 0 && (
                  <button
                    type="button"
                    className="flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400"
                    onClick={() => { setMobileFullTab('timeline'); setMobileFullOpen(true) }}
                  >
                    Timeline <ChevronRight size={15} />
                  </button>
                )}
              </div>

              {loading ? (
                <div className="py-16"><FloatingSpinner /></div>
              ) : records.length === 0 ? (
                <EmptyState title="No attendance records" description="No data for this period." />
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {records.map((row) => (
                    <MobileDayCard key={row.id} row={row} onTap={() => setDetail(row)} />
                  ))}
                </div>
              )}
            </section>
          </>
      </div>

      {mobileFullOpen && !detail && (
        <MobileFullAttendanceView
          activeTab={mobileFullTab}
          setActiveTab={setMobileFullTab}
          records={records}
          month={viewMonth}
          summary={summary}
          onBack={() => setMobileFullOpen(false)}
          onMonthChange={changeViewMonth}
          onSelectDate={(row) => row && setDetail(row)}
        />
      )}

      {detail && (
        <MobileAttendanceDetail
          record={detail}
          onBack={() => setDetail(null)}
        />
      )}

      <div className="hidden lg:block">
        <MyAttendanceReportsDesktop
          summary={summary}
          records={records}
          allRecords={data.records || []}
          loading={loading}
          month={viewMonth}
          period={period}
          customFrom={customFrom}
          customTo={customTo}
          monthRange={monthRange}
          status={status}
          type={type}
          branch={branch}
          onMonthChange={changeViewMonth}
          onPeriodChange={changePeriod}
          onCustomFromChange={setCustomFrom}
          onCustomToChange={setCustomTo}
          onStatusChange={setStatus}
          onTypeChange={setType}
          onBranchChange={setBranch}
          onReset={resetMobileFilters}
          onView={setDetail}
          canExport={canExport}
          exporting={exporting}
          exportCsv={() => setReportModal('excel')}
          onPrint={() => setReportModal('print')}
          openPermissionRequest={openPermissionRequest}
        />
      </div>

      {detail && (
        <div className="hidden lg:block">
        <AttendanceDetailModal record={detail} onClose={() => setDetail(null)} canEdit={false} />
        </div>
      )}

      {reportModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setReportModal(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-t-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                  {reportModal === 'print' ? <Printer size={19} /> : <FileSpreadsheet size={19} />}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-950 dark:text-white">
                    {reportModal === 'print' ? 'Print Report Options' : 'Export Excel Options'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose report language and signature option
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReportModal(null)}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Report Language
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'en', title: 'English', sub: 'Standard English' },
                    { id: 'km', title: 'ភាសាខ្មែរ', sub: 'Khmer Report' },
                  ].map((opt) => {
                    const active = reportLang === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setReportLang(opt.id)}
                        className={clsx(
                          'rounded-xl border p-3 text-left transition',
                          active
                            ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/15 dark:border-emerald-500 dark:bg-emerald-950/30'
                            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900',
                        )}
                      >
                        <p className="text-sm font-bold text-slate-900 dark:text-white">{opt.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{opt.sub}</p>
                      </button>
                    )
                  })}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200/85 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Include Signature</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Show Employee &amp; Manager / HR signature lines
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={includeSignature}
                  onChange={(e) => setIncludeSignature(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-slate-100 px-5 py-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setReportModal(null)}
                className="h-10 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const mode = reportModal
                  setReportModal(null)
                  if (mode === 'print') {
                    printReport({ lang: reportLang, withSignature: includeSignature })
                  } else {
                    exportCsv({ lang: reportLang, withSignature: includeSignature })
                  }
                }}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
              >
                {reportModal === 'print' ? <Printer size={15} /> : <FileSpreadsheet size={15} />}
                {reportModal === 'print' ? 'Print Report' : 'Export Excel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function MobileReportActions({ canExport, exporting, onExport, onPrint }) {
  const [open, setOpen] = useState(false)
  if (!canExport) return null

  return (
    <section className="flex items-center gap-2">
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          disabled={exporting}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-xs transition active:scale-[0.99] disabled:opacity-60"
        >
          <Download size={14} />
          {exporting ? 'Exporting...' : 'Export'}
          <ChevronDown size={14} className={clsx('transition', open && 'rotate-180')} />
        </button>
        {open && (
          <>
            <button type="button" aria-label="Close menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)} />
            <div className="absolute left-0 top-[calc(100%+0.4rem)] z-20 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <button type="button" onClick={() => { setOpen(false); onExport() }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                <FileSpreadsheet size={15} className="text-emerald-600" /> Excel (.csv)
              </button>
              <button type="button" onClick={() => { setOpen(false); onPrint() }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                <Printer size={15} className="text-slate-500" /> Print
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
function MobileStatsGrid({ summary, loading }) {
  const stats = [
    { label: 'Present Days', value: loading ? '-' : (summary.present ?? 0), icon: Users, tone: 'emerald' },
    { label: 'Late Check In', value: loading ? '-' : (summary.late ?? 0), icon: Clock, tone: 'orange' },
    { label: 'Absent Days', value: loading ? '-' : (summary.absent ?? 0), icon: UserMinus, tone: 'rose' },
    { label: 'Early Check Out', value: loading ? '-' : (summary.early_checkout ?? 0), icon: Timer, tone: 'yellow' },
    { label: 'Day Off', value: loading ? '-' : (summary.day_off ?? 0), icon: Calendar, tone: 'sky' },
    { label: 'Missing Check In', value: loading ? '-' : (summary.missing_checkin ?? summary.missing_attendance ?? 0), icon: ClipboardList, tone: 'violet' },
    { label: 'Missing Check Out', value: loading ? '-' : (summary.missing_checkout ?? 0), icon: ClipboardList, tone: 'fuchsia' },
    { label: 'Personal Leave', value: loading ? '-' : (summary.personal_request ?? summary.on_leave ?? 0), icon: ClipboardList, tone: 'blue' },
    { label: 'Total Working Hours', value: loading ? '-' : formatHoursCompact(summary.total_work_minutes), icon: Timer, tone: 'sky' },
    { label: 'Overtime Hours', value: loading ? '-' : formatHoursCompact(summary.overtime_minutes), icon: Clock, tone: 'violet' },
  ]
  const primary = stats.slice(0, 3)
  const hours = stats.slice(8, 10)
  const others = stats.slice(3, 8)
  const big = {
    emerald: 'text-emerald-600 dark:text-emerald-400',
    orange: 'text-orange-500',
    rose: 'text-rose-500',
  }

  return (
    <section className="space-y-2.5">
      <article className="overflow-hidden rounded-xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-3 divide-x divide-slate-100 dark:divide-slate-800">
          {primary.map((item) => (
            <div key={item.label} className="px-2 py-3 text-center">
              <p className={clsx('text-2xl font-extrabold tabular-nums leading-none', big[item.tone])}>{item.value}</p>
              <p className="mt-1.5 text-[11px] font-semibold leading-tight text-slate-500 dark:text-slate-400">{item.label}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/60 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/30">
          {hours.map((item) => (
            <div key={item.label} className="flex items-center gap-2 px-3 py-2.5">
              <item.icon size={15} className="shrink-0 text-slate-400" />
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold text-slate-500 dark:text-slate-400">{item.label}</p>
                <p className="text-xs font-extrabold text-slate-950 dark:text-white">{item.value}</p>
              </div>
            </div>
          ))}
        </div>
      </article>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {others.map((item) => <MobileStatTile key={item.label} {...item} />)}
      </div>
    </section>
  )
}

function MobileStatTile({ label, value, icon: Icon, tone }) {
  const tones = {
    yellow: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-950/50 dark:text-yellow-300',
    sky: 'bg-sky-100 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300',
    violet: 'bg-violet-100 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300',
    fuchsia: 'bg-fuchsia-100 text-fuchsia-600 dark:bg-fuchsia-950/50 dark:text-fuchsia-300',
    blue: 'bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300',
  }

  return (
    <article className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
      <span className={clsx('grid h-8 w-8 shrink-0 place-items-center rounded-lg', tones[tone] || tones.sky)}>
        <Icon size={15} />
      </span>
      <div className="min-w-0">
        <p className="text-base font-extrabold leading-none tabular-nums text-slate-950 dark:text-white">{value}</p>
        <p className="mt-1 truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
      </div>
    </article>
  )
}
function MobileFilters({
  period, customFrom, customTo, monthRange, status, type, branch,
  onPeriodChange, onCustomFromChange, onCustomToChange, onStatusChange, onTypeChange, onBranchChange,
  allRecords, onReset,
}) {
  const [expanded, setExpanded] = useState(false)
  const locations = useMemo(() => [...new Set(allRecords.map((record) => formatBranchName(record.branch)).filter(Boolean))], [allRecords])
  const field = 'h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100'

  return (
    <section className="rounded-xl border border-slate-200/90 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
          <Filter size={14} className="text-emerald-500" />
          Filters
        </span>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setExpanded((v) => !v)} className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
            {expanded ? 'Less' : 'More'}
          </button>
          <button type="button" onClick={onReset} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-600 dark:text-slate-400">
            <RotateCcw size={12} />
            Reset
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <MobileFilterField label="Period">
          <select className={field} value={period} onChange={(event) => onPeriodChange(event.target.value)}>
            <option value="this">This Month</option>
            <option value="last">Last Month</option>
            <option value="custom">Custom</option>
          </select>
        </MobileFilterField>
        <MobileFilterField label="Status">
          <select className={field} value={status} onChange={(event) => onStatusChange(event.target.value)}>
            <option value="">All Status</option>
            <option value="present">Present</option>
            <option value="late">Late Check In</option>
            <option value="early_checkout">Early Check Out</option>
            <option value="day_off">Day Off</option>
            <option value="missing_checkin">Missing Check In</option>
            <option value="missing_checkout">Missing Check Out</option>
            <option value="personal_request">Personal Leave</option>
            <option value="absent">Absent</option>
          </select>
        </MobileFilterField>
        {period === 'custom' && (
          <div className="col-span-2 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/40 md:col-span-4">
            <MobileFilterField label="From">
              <input className={field} type="date" value={customFrom} max={customTo || undefined} onChange={(event) => onCustomFromChange(event.target.value)} />
            </MobileFilterField>
            <MobileFilterField label="To">
              <input className={field} type="date" value={customTo} min={customFrom || undefined} onChange={(event) => onCustomToChange(event.target.value)} />
            </MobileFilterField>
          </div>
        )}
        {(expanded || type || branch) && (
          <>
            <MobileFilterField label="Type">
              <select className={field} value={type} onChange={(event) => onTypeChange(event.target.value)}>
                <option value="">All Types</option>
                <option value="office">Office</option>
                <option value="outdoor">Outdoor</option>
              </select>
            </MobileFilterField>
            <MobileFilterField label="Location">
              <select className={field} value={branch} onChange={(event) => onBranchChange(event.target.value)}>
                <option value="">All Locations</option>
                {locations.map((location) => <option key={location} value={location}>{location}</option>)}
              </select>
            </MobileFilterField>
          </>
        )}
      </div>
      <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
        <Calendar size={12} />
        {formatPeriodLabel(monthRange.from, monthRange.to)}
      </p>
    </section>
  )
}
function MobileFilterField({ label, children }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</span>
      {children}
    </label>
  )
}

function MobileDayCard({ row, onTap }) {
  const displayStatus = row.display_status || row.status
  const statusTone = mobileStatusTone(displayStatus)

  return (
    <article
      className="relative overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
      onClick={onTap}
      onKeyDown={(event) => event.key === 'Enter' && onTap()}
      role="button"
      tabIndex={0}
    >
      <span className={clsx('absolute inset-y-0 left-0 w-1.5', {
        'bg-emerald-500': statusTone === 'green',
        'bg-amber-500': statusTone === 'orange',
        'bg-yellow-500': statusTone === 'yellow',
        'bg-rose-500': statusTone === 'red',
        'bg-sky-500': statusTone === 'sky',
        'bg-violet-500': statusTone === 'violet',
        'bg-fuchsia-500': statusTone === 'fuchsia',
        'bg-blue-500': statusTone === 'blue',
      })} />
      <div className="flex items-center gap-3 px-3.5 py-3 pl-4">
        <div className={clsx('grid h-13 w-13 shrink-0 place-items-center rounded-xl text-center', {
          'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40': statusTone === 'green',
          'bg-amber-50 text-amber-700 dark:bg-amber-950/40': statusTone === 'orange',
          'bg-yellow-50 text-yellow-700 dark:bg-yellow-950/40': statusTone === 'yellow',
          'bg-rose-50 text-rose-700 dark:bg-rose-950/40': statusTone === 'red',
          'bg-sky-50 text-sky-700 dark:bg-sky-950/40': statusTone === 'sky',
          'bg-violet-50 text-violet-700 dark:bg-violet-950/40': statusTone === 'violet',
          'bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-950/40': statusTone === 'fuchsia',
          'bg-blue-50 text-blue-700 dark:bg-blue-950/40': statusTone === 'blue',
        })}>
          <div>
            <p className="text-[10px] font-bold uppercase">{monthShort(row.attendance_date)}</p>
            <p className="text-lg font-extrabold leading-none">{dayNumber(row.attendance_date)}</p>
            <p className="mt-0.5 text-[10px] font-semibold">{formatDayShort(row.attendance_date)}</p>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="break-words text-sm font-extrabold leading-snug text-slate-950 dark:text-white">{timeRange(row)}</p>
            <StatusBadge status={displayStatus} />
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div>
              <p className="text-[10px] font-semibold text-slate-400">Working Hours</p>
              <p className="font-bold text-slate-900 dark:text-white">{formatWorkHours(row.work_minutes)}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold text-slate-400">Late Check In</p>
              <p className={clsx('font-bold', row.late_minutes > 0 ? 'text-rose-500' : 'text-slate-900 dark:text-white')}>
                {row.late_minutes > 0 ? `${row.late_minutes}m` : '0m'}
              </p>
            </div>
          </div>
        </div>
        <ChevronRight size={22} className="shrink-0 text-slate-800 dark:text-slate-200" />
      </div>
    </article>
  )
}

function MobileCalendar({ month, records, selectedDate, onMonthChange, onSelectDate }) {
  const recordByDate = useMemo(() => {
    const map = {}
    records.forEach((record) => { map[record.attendance_date] = record })
    return map
  }, [records])
  const cells = useMemo(() => buildCalendarCells(month), [month])

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Calendar size={20} className="text-emerald-500" />
          <h3 className="text-xl font-extrabold text-slate-950 dark:text-white">Calendar</h3>
        </div>
        <div className="flex items-center gap-2">
          <p className="mr-2 text-sm font-bold text-slate-800 dark:text-slate-100">{formatMonthLabel(month)}</p>
          <button type="button" className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 dark:border-slate-700" onClick={() => shiftMonth(month, -1, onMonthChange)} aria-label="Previous month">
            <ChevronRight size={18} className="rotate-180" />
          </button>
          <button type="button" className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 dark:border-slate-700" onClick={() => shiftMonth(month, 1, onMonthChange)} aria-label="Next month">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-500">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <span key={day}>{day}</span>)}
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center">
        {cells.map((date, index) => {
          if (!date) return <span key={`blank-${index}`} className="h-9" />
          const record = recordByDate[date]
          const active = selectedDate === date
          return (
            <button
              key={date}
              type="button"
              onClick={() => onSelectDate(record)}
              className={clsx(
                'relative grid h-9 place-items-center rounded-full text-sm font-bold',
                active ? 'bg-emerald-600 text-white' : record ? 'text-slate-900 hover:bg-slate-100 dark:text-white dark:hover:bg-slate-800' : 'text-slate-400',
              )}
            >
              {dayNumber(date)}
              {record && <span className={clsx('absolute bottom-1 h-1 w-1 rounded-full', statusDotClass(record), active && 'bg-white')} />}
            </button>
          )
        })}
      </div>
    </section>
  )
}

function MobileFullAttendanceView({
  activeTab, setActiveTab, records, month, summary, onBack, onMonthChange, onSelectDate,
}) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-50 dark:bg-slate-950 lg:hidden">
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <button
          type="button"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xs transition active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          onClick={onBack}
          aria-label="Back"
        >
          <ArrowLeft size={19} />
        </button>
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-slate-950 dark:text-white">My Attendance History</h2>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {formatMonthLabel(month)} · {records.length} {records.length === 1 ? 'record' : 'records'}
          </p>
        </div>
      </div>

      <div className="space-y-4 p-4 pb-10">
        <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-white p-1 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          {['history', 'timeline'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={clsx(
                'h-11 rounded-xl text-sm font-bold capitalize transition',
                activeTab === tab ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300',
              )}
            >
              {tab}
            </button>
          ))}
        </div>

      {activeTab === 'history' && (
        records.length === 0 ? (
          <EmptyState title="No attendance records" description="No data for this period." />
        ) : (
          <section className="grid gap-3 md:grid-cols-2">
            {records.map((row) => (
              <MobileDayCard key={row.id} row={row} onTap={() => onSelectDate(row)} />
            ))}
          </section>
        )
      )}

      {activeTab === 'calendar' && (
        <>
          <MobileCalendar
            month={month}
            records={records}
            selectedDate=""
            onMonthChange={onMonthChange}
            onSelectDate={onSelectDate}
          />
          <MobileAttendanceSummary summary={summary} />
        </>
      )}

      {activeTab === 'timeline' && (
        records.length === 0 ? (
          <EmptyState title="No attendance records" description="No data for this period." />
        ) : (
          <section className="space-y-3">
            {records.map((record) => (
              <article key={record.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-base font-extrabold text-slate-950 dark:text-white">{formatMobileDate(record.attendance_date)}</p>
                    <p className="text-sm font-semibold text-slate-500">{formatDayShort(record.attendance_date)}</p>
                  </div>
                  <StatusBadge status={record.display_status || record.status} />
                </div>
                <TimelineList record={record} timeline={record.timeline || []} compact />
              </article>
            ))}
          </section>
        )
      )}
      </div>
    </div>
  )
}

function MobileAttendanceDetail({ record, onBack }) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-50 dark:bg-slate-950 lg:hidden">
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <button
          type="button"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xs transition active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          onClick={onBack}
          aria-label="Back"
        >
          <ArrowLeft size={19} />
        </button>
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-slate-950 dark:text-white">{formatMobileDate(record.attendance_date)}</h2>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{formatDayShort(record.attendance_date)}</p>
        </div>
      </div>
      <div className="p-4 pb-10">
        <MobileDetailCard record={record} />
      </div>
    </div>
  )
}

function MobileDetailCard({ record }) {
  const timeline = record.timeline || []
  const displayStatus = record.display_status || record.status

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className={clsx('flex items-center justify-between px-5 py-4', displayStatus === 'late' ? 'bg-amber-50 dark:bg-amber-950/30' : displayStatus === 'absent' ? 'bg-rose-50 dark:bg-rose-950/30' : 'bg-emerald-50 dark:bg-emerald-950/30')}>
        <span className="grid h-12 w-12 place-items-center rounded-full bg-emerald-600 text-white">
          <Check size={24} />
        </span>
        <StatusBadge status={displayStatus} />
      </div>
      <div className="p-5">
        <TimelineList record={record} timeline={timeline} compact />
        <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-slate-100 pt-5 dark:border-slate-800">
          <DetailMetric label="Working Hours" value={formatWorkHours(record.work_minutes)} />
          <DetailMetric label="Overtime Hours" value={formatWorkHours(Math.max(0, record.overtime_minutes ?? ((record.work_minutes || 0) - 480)))} />
          <DetailMetric label="Late Check In Minutes" value={`${record.late_minutes ?? 0}m`} />
          <DetailMetric label="Attendance Type" value={record.type === 'outdoor' ? 'Outdoor' : 'Office'} />
        </div>
      </div>
    </section>
  )
}

function TimelineList({ record, timeline, compact = false }) {
  const branchName = formatBranchName(record.branch)

  return (
    <div className="relative border-l-2 border-slate-100 pl-6 dark:border-slate-800">
      {timeline.map((event) => (
        <div key={event.key} className={clsx('relative', compact ? 'pb-5 last:pb-0' : 'pb-7 last:pb-0')}>
          <span className={clsx(
            'absolute -left-[2.05rem] top-0 grid h-8 w-8 place-items-center rounded-full border-4 border-white text-white shadow-sm dark:border-slate-900',
            event.tone === 'orange' ? 'bg-amber-500' : event.tone === 'blue' ? 'bg-blue-500' : event.tone === 'red' ? 'bg-rose-500' : 'bg-emerald-600',
          )}>
            <Clock size={14} />
          </span>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-extrabold text-slate-950 dark:text-white">{event.label}</p>
              {event.note && <p className="mt-0.5 text-sm font-medium text-slate-500">{event.note}</p>}
              {(event.key === 'check_in' || event.key === 'check_out') && (branchName || record.location) && (
                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <MapPin size={12} />
                  {branchName || record.location}
                </p>
              )}
            </div>
            <p className="shrink-0 font-extrabold tabular-nums text-slate-950 dark:text-white">{event.time}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

function DetailMetric({ label, value }) {
  return (
    <div>
      <p className="text-sm font-semibold text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-extrabold text-slate-950 dark:text-white">{value}</p>
    </div>
  )
}

function MobileAttendanceSummary({ summary }) {
  const rows = [
    { label: 'Total Present Days', value: summary.present ?? 0, icon: Users, tone: 'emerald' },
    { label: 'Total Late Check In', value: summary.late ?? 0, icon: Clock, tone: 'orange' },
    { label: 'Total Absent Days', value: summary.absent ?? 0, icon: UserMinus, tone: 'rose' },
    { label: 'Total Early Check Out', value: summary.early_checkout ?? 0, icon: Timer, tone: 'yellow' },
    { label: 'Total Day Off', value: summary.day_off ?? 0, icon: Calendar, tone: 'sky' },
    { label: 'Total Missing Check In', value: summary.missing_checkin ?? summary.missing_attendance ?? 0, icon: ClipboardList, tone: 'violet' },
    { label: 'Total Missing Check Out', value: summary.missing_checkout ?? 0, icon: ClipboardList, tone: 'fuchsia' },
    { label: 'Total Personal Leave', value: summary.personal_request ?? summary.on_leave ?? 0, icon: ClipboardList, tone: 'blue' },
    { label: 'Total Working Hours', value: formatHoursCompact(summary.total_work_minutes), icon: Timer, tone: 'sky' },
    { label: 'Overtime Hours', value: formatHoursCompact(summary.overtime_minutes), icon: Clock, tone: 'violet' },
  ]

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h3 className="border-b border-slate-100 px-5 py-4 text-xl font-extrabold text-slate-950 dark:border-slate-800 dark:text-white">Attendance Summary</h3>
      <div className="divide-y divide-slate-100 px-5 dark:divide-slate-800">
        {rows.map((row) => <SummaryRow key={row.label} {...row} />)}
      </div>
    </section>
  )
}

function SummaryRow({ label, value, icon: Icon, tone }) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="flex items-center gap-3">
        <SummaryIcon Icon={Icon} tone={tone} />
        <span className="font-bold text-slate-800 dark:text-slate-100">{label}</span>
      </div>
      <span className="text-lg font-extrabold text-slate-950 dark:text-white">{value}</span>
    </div>
  )
}

function SummaryIcon({ Icon, tone }) {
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
    <span className={clsx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', tones[tone] || tones.emerald)}>
      <Icon size={20} />
    </span>
  )
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

function todayStr() {
  const d = new Date()
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
}

function firstOfMonth() {
  return todayStr().slice(0, 8) + '01'
}

function currentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function shiftMonthValue(monthStr, delta) {
  const [y, m] = monthStr.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function getMonthRange(monthStr) {
  const [year, month] = monthStr.split('-').map(Number)
  const lastDay = new Date(year, month, 0).getDate()
  return {
    from: `${monthStr}-01`,
    to: `${monthStr}-${String(lastDay).padStart(2, '0')}`,
  }
}

function buildCalendarCells(monthStr) {
  const [year, month] = monthStr.split('-').map(Number)
  const firstDow = new Date(year, month - 1, 1).getDay()
  const days = new Date(year, month, 0).getDate()
  const cells = Array(firstDow).fill(null)
  for (let day = 1; day <= days; day += 1) {
    cells.push(`${monthStr}-${String(day).padStart(2, '0')}`)
  }
  return cells
}

function dayNumber(dateStr) {
  if (!dateStr) return ''
  return Number(dateStr.split('-')[2])
}

function monthShort(dateStr) {
  if (!dateStr) return ''
  const date = new Date(`${dateStr}T12:00:00`)
  return date.toLocaleDateString(undefined, { month: 'short' })
}

function formatDayShort(dateStr) {
  if (!dateStr) return ''
  const date = new Date(`${dateStr}T12:00:00`)
  return date.toLocaleDateString(undefined, { weekday: 'short' })
}

function timeRange(row) {
  const checkIn = shortTime(row.check_in_at)
  const checkOut = shortTime(row.check_out_at)
  if (!checkIn && !checkOut) return '-'
  return `${checkIn || '-'} - ${checkOut || '-'}`
}

function shortTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function statusDotClass(row) {
  const status = row.display_status || row.status
  if (status === 'late') return 'bg-orange-500'
  if (status === 'early_checkout') return 'bg-yellow-500'
  if (status === 'absent') return 'bg-rose-500'
  if (status === 'day_off') return 'bg-sky-500'
  if (status === 'missing_checkin' || status === 'missing_attendance') return 'bg-violet-500'
  if (status === 'missing_checkout') return 'bg-fuchsia-500'
  if (status === 'half_day') return 'bg-amber-500'
  if (status === 'personal_request' || status === 'on_leave' || status === 'leave') return 'bg-blue-500'
  return 'bg-emerald-500'
}

function mobileStatusTone(status) {
  if (status === 'late') return 'orange'
  if (status === 'early_checkout') return 'yellow'
  if (status === 'absent') return 'red'
  if (status === 'day_off') return 'sky'
  if (status === 'missing_checkin' || status === 'missing_attendance') return 'violet'
  if (status === 'missing_checkout') return 'fuchsia'
  if (status === 'half_day') return 'amber'
  if (status === 'personal_request' || status === 'on_leave' || status === 'leave') return 'blue'
  return 'green'
}

function shiftMonth(monthStr, delta, onChange) {
  const [year, month] = monthStr.split('-').map(Number)
  const date = new Date(year, month - 1 + delta, 1)
  onChange(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
}
