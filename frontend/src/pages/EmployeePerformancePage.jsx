import { useEffect, useMemo, useState } from 'react'
import {
  Award, CheckCircle2, Clock3, FileSpreadsheet, Printer,
  RotateCcw, Search, TrendingUp, Users, X,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'
import { canAccess, employeeFullName } from '../utils/format'
import { openCertificatePrintWindow } from '../components/certificates/CertificateCanvas'

const VIEW_FILTERS = [
  { id: 'top', label: 'Top Performers' },
  { id: 'best_attendance', label: 'Best Attendance' },
  { id: 'most_punctual', label: 'Most Punctual' },
  { id: 'most_late', label: 'Most Late' },
  { id: 'most_absent', label: 'Most Absent' },
  { id: 'most_overtime', label: 'Most Overtime' },
]

const REPORT_COPY = {
  en: {
    title: 'Employee Performance Report',
    period: 'Period',
    employees: 'Employees',
    rank: 'Rank',
    code: 'Employee Code',
    employee: 'Employee',
    department: 'Department',
    position: 'Position',
    attendance: 'Attendance %',
    onTime: 'On-Time %',
    workHours: 'Work Hours',
    overtime: 'Overtime',
    present: 'Present',
    late: 'Late',
    lateTime: 'Late Time',
    absent: 'Absent',
    visitsReports: 'Visits / Reports',
    score: 'Score',
    tier: 'Tier',
    tiers: { excellent: 'Excellent', good: 'Good', attention: 'Needs Attention' },
    signatures: ['Prepared By', 'Checked By', 'Approved By'],
  },
  km: {
    title: 'របាយការណ៍ការអនុវត្តការងារបុគ្គលិក',
    period: 'ប្រចាំខែ',
    employees: 'ចំនួនបុគ្គលិក',
    rank: 'ល.រ',
    code: 'លេខសម្គាល់',
    employee: 'បុគ្គលិក',
    department: 'ផ្នែក',
    position: 'តួនាទី',
    attendance: 'វត្តមាន %',
    onTime: 'ទាន់ពេល %',
    workHours: 'ម៉ោងធ្វើការ',
    overtime: 'ថែមម៉ោង',
    present: 'មកធ្វើការ',
    late: 'មកយឺត',
    lateTime: 'រយៈពេលយឺត',
    absent: 'អវត្តមាន',
    visitsReports: 'ចុះជួប / របាយការណ៍',
    score: 'ពិន្ទុ',
    tier: 'កម្រិត',
    tiers: { excellent: 'ល្អប្រសើរ', good: 'ល្អ', attention: 'ត្រូវយកចិត្តទុកដាក់' },
    signatures: ['រៀបចំដោយ', 'ត្រួតពិនិត្យដោយ', 'អនុម័តដោយ'],
  },
}

const currentMonthStr = () => new Date().toISOString().slice(0, 7)

function shiftMonth(ym, delta) {
  if (!ym) return currentMonthStr()
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function elapsedWorkingDaysInMonth(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return 0
  const [y, m] = ym.split('-').map(Number)
  const now = new Date()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const daysInMonth = new Date(y, m, 0).getDate()
  let count = 0
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    if (dateStr > todayStr) break
    const dow = new Date(y, m - 1, d).getDay()
    if (dow !== 0) count += 1 // Mon-Sat working days up to today
  }
  return count
}

function formatHours(minutes) {
  const mins = Math.max(0, Math.round(Number(minutes || 0)))
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${h}h ${String(m).padStart(2, '0')}m`
}

function getTier(score) {
  if (score >= 90) {
    return {
      key: 'excellent',
      label: 'Excellent',
      badge: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
      bar: 'bg-emerald-500',
    }
  }
  if (score >= 75) {
    return {
      key: 'good',
      label: 'Good',
      badge: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300',
      bar: 'bg-blue-500',
    }
  }
  return {
    key: 'attention',
    label: 'Needs Attention',
    badge: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
    bar: 'bg-amber-500',
  }
}

function KpiCard({ icon: Icon, barColor, iconTone, label, value, sub }) {
  return (
    <div className="relative flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl border border-slate-200/85 bg-white px-3.5 py-2.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
      <div className={clsx('absolute inset-y-2 left-0 w-1 rounded-r-full opacity-75', barColor)} />
      <div className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', iconTone)}>
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <p className="mt-0.5 truncate text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">{value}</p>
        {sub && <p className="truncate text-[10px] font-semibold text-slate-400">{sub}</p>}
      </div>
    </div>
  )
}

export default function EmployeePerformancePage({ user, appData }) {
  const canIssueCert = canAccess(user, ['certificates.manage'])
  const employees = appData?.employees || []
  const departments = appData?.departments || []
  const branches = appData?.branches || []
  const placeVisits = appData?.placeVisits || []
  const dailyReports = appData?.reports || []

  const [periodPreset, setPeriodPreset] = useState('current')
  const [month, setMonth] = useState(currentMonthStr)
  const [search, setSearch] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [attendanceTypeFilter, setAttendanceTypeFilter] = useState('')
  const [tierFilter, setTierFilter] = useState('')
  const [viewFilter, setViewFilter] = useState('top')
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedRow, setSelectedRow] = useState(null)
  const [certTemplates, setCertTemplates] = useState([])
  const [selectedCertTplId, setSelectedCertTplId] = useState('')
  const [certLang, setCertLang] = useState('en')
  const [issuingCert, setIssuingCert] = useState(false)
  const [issuedCert, setIssuedCert] = useState(null)
  const [certError, setCertError] = useState('')
  const [pendingAction, setPendingAction] = useState(null) // null | 'excel' | 'print'
  const [reportLang, setReportLang] = useState('en')
  const [includeSignature, setIncludeSignature] = useState(true)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const params = { month }
        if (departmentId) params.department_id = departmentId
        if (branchId) params.branch_id = branchId
        const res = await api.get('/attendance/reports/admin', { params })
        if (!cancelled) setRecords(res.data?.records || [])
      } catch (err) {
        if (!cancelled) {
          setRecords([])
          setError(err.response?.data?.message || 'Could not load performance data.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [month, departmentId, branchId])

  useEffect(() => {
    if (!selectedRow || !canIssueCert || certTemplates.length > 0) return
    api.get('/certificates/templates')
      .then((res) => {
        const list = res.data || []
        setCertTemplates(list)
        if (list.length > 0 && !selectedCertTplId) {
          setSelectedCertTplId(String(list[0].id))
        }
      })
      .catch(() => {})
  }, [selectedRow, canIssueCert, certTemplates.length, selectedCertTplId])

  const openEmployeeModal = (row) => {
    setSelectedRow(row)
    setIssuedCert(null)
    setCertError('')
  }

  const generateCertificateForEmployee = async () => {
    if (!selectedRow || !selectedCertTplId) return
    const tpl = certTemplates.find((t) => String(t.id) === String(selectedCertTplId))
    if (!tpl) return
    setIssuingCert(true)
    setCertError('')
    try {
      const isKm = certLang === 'km'
      const res = await api.post('/certificates/issue', {
        template_id: Number(tpl.id),
        employee_ids: [Number(selectedRow.id)],
        title: isKm ? 'វិញ្ញាបនបត្របញ្ជាក់ស្នាដៃ' : (tpl.config?.certificate_title || tpl.name),
        award_period: month,
        issue_date: new Date().toISOString().slice(0, 10),
        description: isKm
          ? 'វិញ្ញាបនបត្រនេះត្រូវបានប្រគល់ជូនលោក/លោកស្រី {{employee_name}} ({{employee_id}}) ផ្នែក {{department}} ចំពោះការខិតខំប្រឹងប្រែង និងស្នាដៃល្អប្រសើរក្នុងខែ {{award_period}}។'
          : (tpl.config?.award_description || ''),
        approved_by_name: user?.name || 'Management',
        approved_by_position: isKm ? 'នាយកគ្រប់គ្រង' : (tpl.config?.approved_by_position || 'Managing Director'),
        requires_approval: false,
        config_override: isKm
          ? {
              font_family: 'khmer',
              recipient_prefix: 'សូមប្រគល់ជូន',
              footer_note: 'លេខកូដវិញ្ញាបនបត្រ៖ {{certificate_id}} · ថ្ងៃចេញ៖ {{issue_date}}',
            }
          : {},
      })
      const created = Array.isArray(res.data) ? res.data[0] : res.data
      setIssuedCert(created || null)
    } catch (err) {
      setCertError(err.response?.data?.message || 'Could not generate certificate.')
    } finally {
      setIssuingCert(false)
    }
  }

  const handlePresetChange = (preset) => {
    setPeriodPreset(preset)
    if (preset === 'current') setMonth(currentMonthStr())
    else if (preset === 'last') setMonth(shiftMonth(currentMonthStr(), -1))
  }

  const handleReset = () => {
    setPeriodPreset('current')
    setMonth(currentMonthStr())
    setSearch('')
    setDepartmentId('')
    setBranchId('')
    setAttendanceTypeFilter('')
    setTierFilter('')
    setViewFilter('top')
  }

  const attendanceTypes = useMemo(
    () => [...new Set(employees.map((emp) => emp.employment_type).filter(Boolean))],
    [employees],
  )

  const rows = useMemo(() => {
    const attendanceByEmp = new Map()
    records.forEach((rec) => {
      const empId = String(rec.employee_id || rec.employee?.id || '')
      if (!empId) return
      if (!attendanceByEmp.has(empId)) {
        attendanceByEmp.set(empId, {
          total: 0, present: 0, late: 0, absent: 0, leave: 0,
          workMinutes: 0, overtimeMinutes: 0, lateMinutes: 0, deduction: 0,
        })
      }
      const bucket = attendanceByEmp.get(empId)
      const status = String(rec.status || '').toLowerCase()
      const worked = Number(rec.work_minutes || 0)
      bucket.total += 1
      bucket.workMinutes += worked
      bucket.overtimeMinutes += Math.max(0, worked - 480)
      bucket.lateMinutes += Number(rec.late_minutes || 0)
      bucket.deduction += Number(rec.deduction_amount || 0)
      if (status === 'present') bucket.present += 1
      else if (status === 'late') bucket.late += 1
      else if (status === 'absent') bucket.absent += 1
      else if (status === 'personal_request' || status === 'leave') bucket.leave += 1
    })

    const visitsByEmp = new Map()
    placeVisits.forEach((v) => {
      const dateStr = String(v.started_at || '').slice(0, 7)
      if (dateStr !== month) return
      const empId = String(v.employee_id || v.employee?.id || '')
      if (empId) visitsByEmp.set(empId, (visitsByEmp.get(empId) || 0) + 1)
    })

    const reportsByEmp = new Map()
    dailyReports.forEach((r) => {
      const dateStr = String(r.report_date || r.created_at || '').slice(0, 7)
      if (dateStr !== month) return
      const empId = String(r.employee_id || r.employee?.id || '')
      if (empId) reportsByEmp.set(empId, (reportsByEmp.get(empId) || 0) + 1)
    })

    const needle = search.trim().toLowerCase()
    const expectedDays = elapsedWorkingDaysInMonth(month)

    return employees
      .filter((emp) => {
        if (departmentId && String(emp.department_id) !== String(departmentId)) return false
        if (branchId && String(emp.branch_id) !== String(branchId)) return false
        if (attendanceTypeFilter && emp.employment_type !== attendanceTypeFilter) return false
        if (needle) {
          const name = employeeFullName(emp, '').toLowerCase()
          const code = String(emp.employee_code || '').toLowerCase()
          const dept = String(emp.department?.name || '').toLowerCase()
          if (!name.includes(needle) && !code.includes(needle) && !dept.includes(needle)) return false
        }
        return true
      })
      .map((emp) => {
        const empId = String(emp.id)
        const stats = attendanceByEmp.get(empId) || {
          total: 0, present: 0, late: 0, absent: 0, leave: 0,
          workMinutes: 0, overtimeMinutes: 0, lateMinutes: 0, deduction: 0,
        }
        const visits = visitsByEmp.get(empId) || 0
        const reportCount = reportsByEmp.get(empId) || 0
        const attended = stats.present + stats.late
        const recordedDays = stats.total
        const unrecordedWorkdays = Math.max(0, expectedDays - recordedDays)
        const totalAbsent = stats.absent + unrecordedWorkdays
        const effectiveTotal = Math.max(recordedDays, expectedDays)
        const effectiveStats = { ...stats, absent: totalAbsent, total: effectiveTotal }
        const attendanceRate = effectiveTotal ? (attended / effectiveTotal) * 100 : 0
        const punctualityRate = attended ? (stats.present / attended) * 100 : 0
        const activityScore = effectiveTotal ? Math.min(100, (stats.workMinutes / (effectiveTotal * 480)) * 100) : 0
        const score = effectiveTotal
          ? Math.round(attendanceRate * 0.5 + punctualityRate * 0.3 + activityScore * 0.2)
          : 0
        const tier = getTier(score)

        return {
          id: emp.id,
          name: employeeFullName(emp, 'Employee'),
          code: emp.employee_code || '-',
          department: emp.department?.name || '-',
          position: emp.position?.name || emp.position || '-',
          photoUrl: emp.photo_url || emp.user?.avatar_url || '',
          stats: effectiveStats,
          visits,
          reportCount,
          attendanceRate,
          punctualityRate,
          score,
          tier,
        }
      })
      .filter((row) => !tierFilter || row.tier.key === tierFilter)
      .filter((row) => {
        if (viewFilter === 'most_late') return row.stats.late > 0
        if (viewFilter === 'most_absent') return row.stats.absent > 0
        if (viewFilter === 'most_overtime') return row.stats.overtimeMinutes > 0
        if (viewFilter === 'most_punctual') return row.stats.total > 0
        return true
      })
      .sort((a, b) => {
        if (viewFilter === 'best_attendance') return b.attendanceRate - a.attendanceRate || b.score - a.score
        if (viewFilter === 'most_punctual') return b.punctualityRate - a.punctualityRate || a.stats.late - b.stats.late || b.score - a.score
        if (viewFilter === 'most_late') return b.stats.late - a.stats.late || b.stats.lateMinutes - a.stats.lateMinutes
        if (viewFilter === 'most_absent') return b.stats.absent - a.stats.absent || a.attendanceRate - b.attendanceRate
        if (viewFilter === 'most_overtime') return b.stats.overtimeMinutes - a.stats.overtimeMinutes || b.stats.workMinutes - a.stats.workMinutes
        return b.score - a.score || b.stats.workMinutes - a.stats.workMinutes
      })
  }, [employees, records, placeVisits, dailyReports, month, departmentId, branchId, attendanceTypeFilter, search, tierFilter, viewFilter])

  const summary = useMemo(() => {
    const active = rows.filter((r) => r.stats.total > 0)
    const avgScore = active.length ? Math.round(active.reduce((s, r) => s + r.score, 0) / active.length) : 0
    const avgPunctuality = active.length ? Math.round(active.reduce((s, r) => s + r.punctualityRate, 0) / active.length) : 0
    const totalMinutes = rows.reduce((s, r) => s + r.stats.workMinutes, 0)
    const top = active[0] || null
    return { avgScore, avgPunctuality, totalMinutes, top }
  }, [rows])

  const exportExcel = (lang = reportLang, withSign = includeSignature) => {
    const copy = REPORT_COPY[lang] || REPORT_COPY.en
    const header = [
      copy.rank, copy.code, copy.employee, copy.department, copy.position,
      copy.score, copy.tier, copy.attendance, copy.onTime, copy.workHours,
      copy.overtime, copy.present, copy.late, copy.lateTime, copy.absent, copy.visitsReports,
    ].map((h) => `"${h}"`).join(',') + '\n'

    const csvRows = rows.map((r, i) => [
      i + 1,
      r.code,
      r.name,
      r.department,
      r.position,
      `${r.score}%`,
      copy.tiers[r.tier.key] || r.tier.label,
      `${r.attendanceRate.toFixed(0)}%`,
      `${r.punctualityRate.toFixed(0)}%`,
      formatHours(r.stats.workMinutes),
      formatHours(r.stats.overtimeMinutes),
      r.stats.present,
      r.stats.late,
      formatHours(r.stats.lateMinutes),
      r.stats.absent,
      `${r.visits} / ${r.reportCount}`,
    ].map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\n')

    const signatureBlock = withSign
      ? `\n\n"${copy.signatures[0]}","","","${copy.signatures[1]}","","","${copy.signatures[2]}"\n"________________","","","________________","","","________________"`
      : ''

    const url = URL.createObjectURL(new Blob(['\uFEFF' + header + csvRows + signatureBlock], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `employee-performance-${month}-${lang}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const runPendingAction = () => {
    const action = pendingAction
    setPendingAction(null)
    if (action === 'excel') {
      exportExcel(reportLang, includeSignature)
    } else if (action === 'print') {
      setSelectedRow(null)
      window.setTimeout(() => window.print(), 80)
    }
  }

  const companyName = appData?.appSettings?.company_name || 'Attendance System'
  const companyLogoUrl = appData?.appSettings?.company_logo_url || ''
  const activeCopy = REPORT_COPY[reportLang] || REPORT_COPY.en
  const activeViewLabel = VIEW_FILTERS.find((v) => v.id === viewFilter)?.label || 'Top Performers'

  return (
    <div className="space-y-4 print:space-y-0">
      {/* Print-Only Sheet */}
      <div className={clsx('monthly-report-print-sheet hidden text-blue-950 print:block', reportLang === 'km' && 'monthly-report-print-km')}>
        <div className="mb-4 border-b-2 border-blue-950 pb-3 text-center">
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-600">{companyName}</p>
          <h1 className="mt-0.5 text-[18px] font-black uppercase tracking-wide text-blue-950">{activeCopy.title}</h1>
        </div>

        <div className="mb-3 flex items-center justify-between text-[11px] text-blue-950">
          <p><span className="font-bold">{activeCopy.period}:</span> {month} &nbsp;|&nbsp; <span className="font-bold">Filter:</span> {activeViewLabel}</p>
          <p><span className="font-bold">{activeCopy.employees}:</span> {rows.length}</p>
        </div>

        <table className="w-full border-collapse text-[11px] text-blue-950">
          <thead>
            <tr className="bg-[#F1F5F9]">
              <th className="border border-black px-2 py-2 text-center font-black">{activeCopy.rank}</th>
              <th className="border border-black px-2 py-2 text-left font-black">{activeCopy.employee}</th>
              <th className="border border-black px-2 py-2 text-left font-black">{activeCopy.department}</th>
              <th className="border border-black px-2 py-2 text-right font-black">{activeCopy.attendance}</th>
              <th className="border border-black px-2 py-2 text-right font-black">{activeCopy.onTime}</th>
              <th className="border border-black px-2 py-2 text-right font-black">{activeCopy.workHours}</th>
              <th className="border border-black px-2 py-2 text-right font-black">{activeCopy.overtime}</th>
              <th className="border border-black px-2 py-2 text-center font-black">{activeCopy.late}</th>
              <th className="border border-black px-2 py-2 text-right font-black">{activeCopy.lateTime}</th>
              <th className="border border-black px-2 py-2 text-center font-black">{activeCopy.absent}</th>
              <th className="border border-black px-2 py-2 text-right font-black">{activeCopy.score}</th>
              <th className="border border-black px-2 py-2 text-center font-black">{activeCopy.tier}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td className="border border-black px-2 py-1.5 text-center">{i + 1}</td>
                <td className="border border-black px-2 py-1.5">{r.name} ({r.code})</td>
                <td className="border border-black px-2 py-1.5">{r.department}</td>
                <td className="border border-black px-2 py-1.5 text-right tabular-nums">{r.attendanceRate.toFixed(0)}%</td>
                <td className="border border-black px-2 py-1.5 text-right tabular-nums">{r.punctualityRate.toFixed(0)}%</td>
                <td className="border border-black px-2 py-1.5 text-right tabular-nums">{formatHours(r.stats.workMinutes)}</td>
                <td className="border border-black px-2 py-1.5 text-right tabular-nums">{formatHours(r.stats.overtimeMinutes)}</td>
                <td className="border border-black px-2 py-1.5 text-center tabular-nums">{r.stats.late}</td>
                <td className="border border-black px-2 py-1.5 text-right tabular-nums">{formatHours(r.stats.lateMinutes)}</td>
                <td className="border border-black px-2 py-1.5 text-center tabular-nums">{r.stats.absent}</td>
                <td className="border border-black px-2 py-1.5 text-right font-bold tabular-nums">{r.score}%</td>
                <td className="border border-black px-2 py-1.5 text-center">{activeCopy.tiers[r.tier.key] || r.tier.label}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-[#F1F5F9] font-black">
              <td className="border border-black px-2 py-1.5 text-right" colSpan={5}>Total / Average</td>
              <td className="border border-black px-2 py-1.5 text-right tabular-nums">{formatHours(summary.totalMinutes)}</td>
              <td className="border border-black px-2 py-1.5 text-right tabular-nums">
                {formatHours(rows.reduce((s, r) => s + r.stats.overtimeMinutes, 0))}
              </td>
              <td className="border border-black px-2 py-1.5 text-center tabular-nums">
                {rows.reduce((s, r) => s + r.stats.late, 0)}
              </td>
              <td className="border border-black px-2 py-1.5 text-right tabular-nums">
                {formatHours(rows.reduce((s, r) => s + r.stats.lateMinutes, 0))}
              </td>
              <td className="border border-black px-2 py-1.5 text-center tabular-nums">
                {rows.reduce((s, r) => s + r.stats.absent, 0)}
              </td>
              <td className="border border-black px-2 py-1.5 text-right tabular-nums">{summary.avgScore}%</td>
              <td className="border border-black px-2 py-1.5" />
            </tr>
          </tfoot>
        </table>

        {includeSignature && (
          <div className="mt-12 grid grid-cols-3 gap-10 text-center text-xs text-blue-950">
            {activeCopy.signatures.map((sigLabel) => (
              <div key={sigLabel}>
                <p className="font-bold">{sigLabel}</p>
                <div className="mx-auto mt-14 w-44 border-t border-black pt-1 text-[11px] text-slate-600">
                  Name &amp; Date
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Screen Content */}
      <div className="space-y-4 print:hidden">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard
          icon={TrendingUp}
          barColor="bg-blue-500"
          iconTone="bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400"
          label="Avg Performance"
          value={`${summary.avgScore}%`}
          sub={`${rows.length} employees in scope`}
        />
        <KpiCard
          icon={Award}
          barColor="bg-emerald-500"
          iconTone="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400"
          label="Top Performer"
          value={summary.top ? summary.top.name : '-'}
          sub={summary.top ? `Score ${summary.top.score}%` : 'No records yet'}
        />
        <KpiCard
          icon={CheckCircle2}
          barColor="bg-violet-500"
          iconTone="bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400"
          label="Avg On-Time Rate"
          value={`${summary.avgPunctuality}%`}
          sub="Punctuality across attended days"
        />
        <KpiCard
          icon={Clock3}
          barColor="bg-amber-500"
          iconTone="bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400"
          label="Total Work Hours"
          value={formatHours(summary.totalMinutes)}
          sub={`Period ${month}`}
        />
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
          {error}
        </div>
      )}

      {/* Unified Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">Employee Performance</h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {rows.length}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw size={14} />
              Reset
            </button>
            <button
              type="button"
              onClick={() => setPendingAction('excel')}
              disabled={!rows.length}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileSpreadsheet size={14} />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => setPendingAction('print')}
              disabled={!rows.length}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Printer size={14} className="text-slate-400" />
              Print
            </button>
          </div>
        </div>

        {/* Compact Filter Bar */}
        <div className="space-y-2.5 border-b border-slate-100 bg-slate-50/40 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/30 print:hidden">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            <div className="inline-flex shrink-0 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
              {VIEW_FILTERS.map((view) => (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => setViewFilter(view.id)}
                  className={clsx(
                    'h-7 shrink-0 rounded-lg px-2.5 text-xs font-bold transition',
                    viewFilter === view.id
                      ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200',
                  )}
                >
                  {view.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
            <label className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee or ID..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Period"
                value={periodPreset}
                onChange={(e) => handlePresetChange(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="current">Current Month</option>
                <option value="last">Last Month</option>
                <option value="custom">Custom</option>
              </select>
              {periodPreset === 'custom' && (
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="h-9 w-36 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              )}
            </div>

            <select
              aria-label="Department"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">All Departments</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>

            <select
              aria-label="Branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">All Branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>

            <select
              aria-label="Attendance Type"
              value={attendanceTypeFilter}
              onChange={(e) => setAttendanceTypeFilter(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">All Attendance Types</option>
              {attendanceTypes.map((type) => (
                <option key={type} value={type}>
                  {type === 'full_time' ? 'Office (Full-Time)' : type === 'outdoor_sales' ? 'Outdoor Sales' : type.replaceAll('_', ' ')}
                </option>
              ))}
            </select>

            <select
              aria-label="Performance Tier"
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">All Tiers</option>
              <option value="excellent">Excellent (90%+)</option>
              <option value="good">Good (75–89%)</option>
              <option value="attention">Needs Attention (&lt;75%)</option>
            </select>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
          {loading ? (
            <div className="p-8 text-center text-xs font-semibold text-slate-500">Loading performance...</div>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center text-xs font-semibold text-slate-500">No employees match the selected filters.</div>
          ) : rows.map((row, index) => (
            <button
              key={row.id}
              type="button"
              onClick={() => setSelectedRow(row)}
              className="block w-full space-y-2.5 p-4 text-left transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{row.name}</p>
                    <p className="truncate text-xs text-slate-500">{[row.code, row.department].filter(Boolean).join(' · ')}</p>
                  </div>
                </div>
                <span className={clsx('shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold', row.tier.badge)}>
                  {row.score}% · {row.tier.label}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50/80 p-2.5 text-xs dark:bg-slate-800/40">
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-400">Attendance</p>
                  <p className="font-bold tabular-nums text-slate-900 dark:text-white">{row.attendanceRate.toFixed(0)}%</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-400">On-Time</p>
                  <p className="font-bold tabular-nums text-slate-900 dark:text-white">{row.punctualityRate.toFixed(0)}%</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-400">Work Hours</p>
                  <p className="font-bold tabular-nums text-slate-900 dark:text-white">{formatHours(row.stats.workMinutes)}</p>
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[960px] border-collapse text-xs">
            <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2.5 text-center">#</th>
                <th className="px-3 py-2.5 text-left">Employee</th>
                <th className="px-3 py-2.5 text-left">Department</th>
                <th className="px-3 py-2.5 text-right">Attendance</th>
                <th className="px-3 py-2.5 text-right">On-Time</th>
                <th className="px-3 py-2.5 text-right">Work Hours</th>
                <th className="px-3 py-2.5 text-right">Overtime</th>
                <th className="px-3 py-2.5 text-center">Late</th>
                <th className="px-3 py-2.5 text-right">Late Time</th>
                <th className="px-3 py-2.5 text-center">Absent</th>
                <th className="px-3 py-2.5 text-center">Visits / Reports</th>
                <th className="px-3 py-2.5 text-left">Score</th>
                <th className="px-3 py-2.5 text-center">Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={13} className="px-4 py-10 text-center text-sm text-slate-500">
                    Loading employee performance...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="px-4 py-10 text-center text-sm text-slate-500">
                    No employees match the selected filters.
                  </td>
                </tr>
              ) : rows.map((row, index) => (
                <tr
                  key={row.id}
                  onClick={() => openEmployeeModal(row)}
                  className="cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                >
                  <td className="px-3 py-2.5 text-center font-bold tabular-nums text-slate-500">{index + 1}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-200">
                        {row.photoUrl ? <img src={row.photoUrl} alt={row.name} className="h-full w-full object-cover" /> : row.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{row.name}</p>
                        <p className="text-[11px] text-slate-400">{row.code}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{row.department}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-200">{row.attendanceRate.toFixed(0)}%</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-200">{row.punctualityRate.toFixed(0)}%</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-200">{formatHours(row.stats.workMinutes)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-cyan-700 dark:text-cyan-400">{formatHours(row.stats.overtimeMinutes)}</td>
                  <td className="px-3 py-2.5 text-center font-semibold tabular-nums text-orange-600 dark:text-orange-400">{row.stats.late}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-orange-600/80 dark:text-orange-300">{formatHours(row.stats.lateMinutes)}</td>
                  <td className="px-3 py-2.5 text-center font-semibold tabular-nums text-rose-600 dark:text-rose-400">{row.stats.absent}</td>
                  <td className="px-3 py-2.5 text-center tabular-nums text-slate-600 dark:text-slate-300">
                    {row.visits} / {row.reportCount}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className={clsx('h-full rounded-full', row.tier.bar)} style={{ width: `${Math.min(100, row.score)}%` }} />
                      </div>
                      <span className="font-extrabold tabular-nums text-slate-900 dark:text-white">{row.score}%</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span className={clsx('inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold', row.tier.badge)}>
                      {row.tier.label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Detail Modal */}
      {selectedRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Users size={17} className="text-blue-600" />
                <h4 className="text-sm font-bold text-slate-950 dark:text-white">{selectedRow.name}</h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/50">
                <span className="font-semibold text-slate-500">Performance Score ({month})</span>
                <span className={clsx('rounded-full border px-2.5 py-0.5 font-bold', selectedRow.tier.badge)}>
                  {selectedRow.score}% · {selectedRow.tier.label}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  ['Present Days', selectedRow.stats.present],
                  ['Late Days', `${selectedRow.stats.late} (${selectedRow.stats.lateMinutes}m)`],
                  ['Absent Days', selectedRow.stats.absent],
                  ['Leave Days', selectedRow.stats.leave],
                  ['Work Hours', formatHours(selectedRow.stats.workMinutes)],
                  ['Place Visits / Reports', `${selectedRow.visits} / ${selectedRow.reportCount}`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                    <p className="text-[10px] font-bold uppercase text-slate-400">{k}</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-slate-900 dark:text-white">{v}</p>
                  </div>
                ))}
              </div>

              {canIssueCert && (
                <div className="space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <Award size={14} className="text-emerald-600" />
                      Generate Certificate
                    </p>
                    <div className="inline-grid grid-cols-2 gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                      {[
                        { id: 'en', label: 'EN' },
                        { id: 'km', label: 'ខ្មែរ' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCertLang(opt.id)}
                          className={clsx(
                            'h-6 rounded-md px-2 text-[11px] font-bold transition',
                            certLang === opt.id
                              ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-900 dark:text-emerald-300'
                              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400',
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {issuedCert ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                      <div>
                        <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Issued: {issuedCert.certificate_code}</p>
                        <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">{issuedCert.title}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openCertificatePrintWindow(issuedCert)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <Printer size={13} />
                        Print / PDF
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedCertTplId}
                        onChange={(e) => setSelectedCertTplId(e.target.value)}
                        className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        {certTemplates.length === 0 ? (
                          <option value="">Loading templates...</option>
                        ) : certTemplates.map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!selectedCertTplId || issuingCert}
                        onClick={generateCertificateForEmployee}
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <Award size={14} />
                        {issuingCert ? 'Generating...' : 'Generate'}
                      </button>
                    </div>
                  )}
                  {certError && <p className="text-[11px] font-semibold text-rose-600">{certError}</p>}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      </div>

      {/* Export / Print Options Dialog */}
      {pendingAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs print:hidden">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                {pendingAction === 'excel' ? (
                  <FileSpreadsheet size={17} className="text-emerald-600" />
                ) : (
                  <Printer size={17} className="text-blue-600" />
                )}
                <h4 className="text-sm font-bold text-slate-950 dark:text-white">
                  {pendingAction === 'excel' ? 'Export Excel Options' : 'Print Report Options'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">Report Language</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'en', label: 'English' },
                    { id: 'km', label: 'Khmer (ខ្មែរ)' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setReportLang(opt.id)}
                      className={clsx(
                        'h-9 rounded-lg border text-xs font-bold transition',
                        reportLang === opt.id
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                <input
                  type="checkbox"
                  checked={includeSignature}
                  onChange={(e) => setIncludeSignature(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Include signature section
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/40">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={runPendingAction}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700"
              >
                {pendingAction === 'excel' ? <FileSpreadsheet size={14} /> : <Printer size={14} />}
                {pendingAction === 'excel' ? 'Export Excel' : 'Print'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
