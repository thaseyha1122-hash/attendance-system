import { CheckCircle2, Clock, ShoppingBag } from 'lucide-react'
import clsx from 'clsx'
import { DataPanel } from '../components/shared/UI'
import { employeeFullName, titleCase } from '../utils/format'
import { RouteCard } from './DashboardPage'

function FieldStatCard({ icon: Icon, label, value, tone = 'emerald' }) {
  const tones = {
    emerald: { icon: 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20 dark:bg-emerald-950/60 dark:text-emerald-400', bar: 'bg-emerald-500' },
    amber:   { icon: 'bg-amber-50 text-amber-600 ring-1 ring-amber-500/20 dark:bg-amber-950/60 dark:text-amber-400', bar: 'bg-amber-500' },
    sky:     { icon: 'bg-sky-50 text-sky-600 ring-1 ring-sky-500/20 dark:bg-sky-950/60 dark:text-sky-400', bar: 'bg-sky-500' },
  }
  const t = tones[tone] || tones.emerald

  return (
    <div className="relative flex items-center gap-3 overflow-hidden rounded-2xl border border-slate-200/85 bg-white px-4 py-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
      <span className={clsx('absolute inset-y-2.5 left-0 w-1 rounded-r-full opacity-75', t.bar)} />
      <div className={clsx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', t.icon)}>
        <Icon size={18} strokeWidth={2.1} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
        <p className="mt-0.5 text-2xl font-extrabold leading-tight tabular-nums text-slate-950 dark:text-white">{value}</p>
      </div>
    </div>
  )
}

export default function OutdoorSalesPage({ appData, isLoaded, setModal }) {
  const visits = appData.visits || []
  const rows = visits.map((visit) => [
    employeeFullName(visit.employee),
    visit.customer_name,
    visit.store_name || '-',
    titleCase(visit.status),
    visit.duration_minutes ? `${visit.duration_minutes} min` : '-',
  ])

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <FieldStatCard icon={ShoppingBag} label="Total Visits" value={visits.length} tone="emerald" />
        <FieldStatCard icon={Clock} label="Open Visits" value={visits.filter((item) => item.status === 'open').length} tone="amber" />
        <FieldStatCard icon={CheckCircle2} label="Closed Visits" value={visits.filter((item) => item.status === 'closed').length} tone="sky" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <DataPanel
          title="Customer Visit History"
          subtitle="Recent outdoor sales visits."
          columns={['Sales', 'Customer', 'Store', 'Status', 'Duration']}
          rows={rows}
          actionLabel="Add Visit"
          onAction={() => setModal('visit')}
        />
        <RouteCard isLoaded={isLoaded} locations={appData.dashboard?.live_locations || []} />
      </div>
    </div>
  )
}
