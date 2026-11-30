import { useMemo, useState } from 'react'
import { CheckCircle2, Clock, Download, FileText, Plus, Search, X } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'
import { StatusPill } from '../components/shared/UI'
import { ReportDetailModal, ReportRecordCard, ResponsiveReportTable } from '../components/reports/ResponsiveReportTable'
import { canAccess, employeeFullName, formatDate, formatTime, titleCase } from '../utils/format'

const reportTypes = [
  { value: '', label: 'All Types' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'visit', label: 'Visit' },
]

const statusOptions = [
  { value: '', label: 'All Status' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'reviewed', label: 'Reviewed' },
]

export default function ReportsPage({ appData, setModal, user }) {
  const currentMonth = useMemo(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  }, [])
  const [filters, setFilters] = useState({ month: currentMonth, date: '', type: '', status: '', search: '' })
  const [exporting, setExporting] = useState(false)
  const [detailReport, setDetailReport] = useState(null)

  const canSubmitReport   = canAccess(user, ['reports.create'])
  const canExportReports  = canAccess(user, ['reports.export'])
  const canViewAllReports = canAccess(user, ['reports.view_all'])

  const reports = appData.reports || []

  const filteredReports = useMemo(() => {
    const search = filters.search.trim().toLowerCase()

    return reports.filter((report) => {
      const rDate = report.report_date?.slice(0, 10) || ''
      if (filters.date) {
        if (rDate !== filters.date) return false
      } else if (filters.month) {
        if (!rDate.startsWith(filters.month)) return false
      }
      if (filters.type && report.type !== filters.type) return false
      if (filters.status && report.status !== filters.status) return false
      if (search) {
        const haystack = [
          report.title,
          report.content,
          report.type,
          report.status,
          employeeFullName(report.employee, ''),
          report.employee?.employee_code,
        ].join(' ').toLowerCase()
        if (!haystack.includes(search)) return false
      }
      return true
    })
  }, [reports, filters])

  const totals = useMemo(() => ({
    reports: filteredReports.length,
    submitted: filteredReports.filter((item) => item.status === 'submitted').length,
    orders: filteredReports.reduce((total, report) => total + Number(report.metrics?.orders_collected || 0), 0),
  }), [filteredReports])

  const resetFilters = () => setFilters({ month: currentMonth, date: '', type: '', status: '', search: '' })

  const exportReports = async () => {
    setExporting(true)
    try {
      const params = {}
      if (filters.date) params.date = filters.date
      if (filters.type) params.type = filters.type
      if (filters.status) params.status = filters.status

      const response = await api.get('/reports/export', { params, responseType: 'blob' })
      const url = URL.createObjectURL(response.data)
      const a = Object.assign(document.createElement('a'), {
        href: url,
        download: `reports-${filters.date || 'all'}.csv`,
      })
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2.5">
        {[
          { label: 'Reports', value: totals.reports, icon: FileText, bar: 'bg-emerald-500', iconCls: 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20 dark:bg-emerald-950/60 dark:text-emerald-400' },
          { label: 'Submitted', value: totals.submitted, icon: Clock, bar: 'bg-amber-500', iconCls: 'bg-amber-50 text-amber-600 ring-1 ring-amber-500/20 dark:bg-amber-950/60 dark:text-amber-400' },
          { label: 'Orders', value: totals.orders, icon: CheckCircle2, bar: 'bg-sky-500', iconCls: 'bg-sky-50 text-sky-600 ring-1 ring-sky-500/20 dark:bg-sky-950/60 dark:text-sky-400' },
        ].map((s) => (
          <div key={s.label} className="relative flex items-center gap-3 overflow-hidden rounded-2xl border border-slate-200/85 bg-white px-3.5 py-2.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <span className={clsx('absolute inset-y-2 left-0 w-1 rounded-r-full opacity-75', s.bar)} />
            <div className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', s.iconCls)}>
              <s.icon size={17} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold uppercase tracking-wide text-slate-400">{s.label}</p>
              <p className="text-xl font-extrabold leading-tight tabular-nums text-slate-950 dark:text-white">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">Report Submissions</h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {filteredReports.length}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canExportReports && (
              <button
                onClick={exportReports}
                disabled={exporting}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <Download size={14} />
                {exporting ? 'Exporting...' : 'Export CSV'}
              </button>
            )}
            {canSubmitReport && (
              <button
                onClick={() => setModal('report')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
              >
                <Plus size={14} />
                Add Report
              </button>
            )}
          </div>
        </div>

        {/* Compact Filter Bar */}
        <div className="border-b border-slate-100 bg-slate-50/40 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/30">
          <div className="grid gap-2.5 lg:grid-cols-[1fr_145px_145px_135px_135px_auto]">
            <label className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs font-medium outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                placeholder="Search employee, title, or content..."
                value={filters.search}
                onChange={(event) => setFilters({ ...filters, search: event.target.value })}
              />
            </label>
            <input
              type="month"
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              value={filters.month}
              onChange={(event) => setFilters({ ...filters, month: event.target.value, date: '' })}
            />
            <input
              type="date"
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              value={filters.date}
              onChange={(event) => setFilters({ ...filters, date: event.target.value })}
            />
            <select
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              value={filters.type}
              onChange={(event) => setFilters({ ...filters, type: event.target.value })}
            >
              {reportTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
            </select>
            <select
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              value={filters.status}
              onChange={(event) => setFilters({ ...filters, status: event.target.value })}
            >
              {statusOptions.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
            </select>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <X size={13} />
              Reset
            </button>
          </div>
        </div>

        <ResponsiveReportTable
          rows={filteredReports}
          emptyTitle="No reports found."
          minWidthClass="min-w-[760px] lg:min-w-[1060px]"
          onRowClick={(report) => setDetailReport(report)}
          columns={[
            {
              key: 'no',
              label: 'No.',
              align: 'center',
              nowrap: true,
              headerClass: 'w-12',
              render: (_report, idx) => <span className="font-mono text-xs text-slate-400">{idx + 1}</span>,
            },
            {
              key: 'date',
              label: 'Date',
              nowrap: true,
              render: (report) => <span className="font-semibold text-slate-700 dark:text-slate-200">{formatDate(report.report_date)}</span>,
            },
            {
              key: 'employee',
              label: 'Employee',
              render: (report) => (
                <div>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{employeeFullName(report.employee)}</p>
                  <p className="mt-0.5 whitespace-nowrap text-xs text-slate-400">{report.employee?.employee_code || '-'}</p>
                </div>
              ),
            },
            {
              key: 'type',
              label: 'Type',
              nowrap: true,
              render: (report) => (
                <span className={clsx('inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold', report.type === 'visit' ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300')}>
                  {titleCase(report.type)}
                </span>
              ),
            },
            {
              key: 'content',
              label: 'Title / Content',
              cellClass: 'max-w-[420px]',
              render: (report) => (
                <div>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{report.title}</p>
                  <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{report.content}</p>
                </div>
              ),
            },
            {
              key: 'orders',
              label: 'Orders',
              nowrap: true,
              desktopOnly: true,
              render: (report) => <span className="font-bold text-slate-800 dark:text-slate-100">{Number(report.metrics?.orders_collected || 0)}</span>,
            },
            {
              key: 'submitted',
              label: 'Submitted',
              nowrap: true,
              desktopOnly: true,
              render: (report) => <span className="text-slate-500 dark:text-slate-400">{formatTime(report.submitted_at)}</span>,
            },
            {
              key: 'status',
              label: 'Status',
              nowrap: true,
              render: (report) => <StatusPill status={titleCase(report.status)} />,
            },
          ]}
          renderMobileCard={(report) => (
            <ReportRecordCard
              title={report.title || 'Report'}
              subtitle={`${employeeFullName(report.employee)} · ${formatDate(report.report_date)}`}
              badge={<StatusPill status={titleCase(report.status)} />}
              meta={[
                { label: 'Type', value: titleCase(report.type) },
                { label: 'Orders', value: Number(report.metrics?.orders_collected || 0) },
                { label: 'Summary', value: report.content || '-', wide: true },
              ]}
              onDetails={() => setDetailReport(report)}
            />
          )}
        />
      </div>

      <ReportDetailModal
        open={Boolean(detailReport)}
        title={detailReport?.title || 'Report Details'}
        subtitle={detailReport ? `${employeeFullName(detailReport.employee)} (${detailReport.employee?.employee_code || '-'})` : ''}
        badge={detailReport ? <StatusPill status={titleCase(detailReport.status)} /> : null}
        onClose={() => setDetailReport(null)}
        fields={detailReport ? [
          { label: 'Date', value: formatDate(detailReport.report_date) },
          { label: 'Type', value: titleCase(detailReport.type) },
          { label: 'Submitted At', value: formatTime(detailReport.submitted_at) },
          { label: 'Orders Collected', value: Number(detailReport.metrics?.orders_collected || 0) },
          { label: 'Content', value: detailReport.content || '-', wide: true },
        ] : []}
      />
    </div>
  )
}
