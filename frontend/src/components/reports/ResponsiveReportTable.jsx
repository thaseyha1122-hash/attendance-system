import { ChevronRight, Eye, X } from 'lucide-react'
import clsx from 'clsx'
import { EmptyState, FloatingSpinner } from '../shared/UI'

/**
 * Reusable responsive report table:
 * - Mobile (< md): compact record cards with primary fields + Details trigger
 * - Tablet (md..lg): prioritized columns (columns with `desktopOnly: true` hidden)
 * - Desktop (lg+): full professional data table
 *
 * Column shape:
 * {
 *   key: string,
 *   label: string,
 *   align?: 'left' | 'center' | 'right',
 *   nowrap?: boolean,        // prevents wrapping on IDs, dates, times, numbers, statuses
 *   desktopOnly?: boolean,   // hidden on tablet (< lg), shown on desktop (lg+)
 *   headerClass?: string,
 *   cellClass?: string,
 *   render: (row, index) => ReactNode,
 * }
 */
export function ResponsiveReportTable({
  columns = [],
  rows = [],
  rowKey = (row, index) => row?.id ?? index,
  loading = false,
  loadingText = 'Loading records...',
  emptyTitle = 'No records found',
  emptyDescription,
  onRowClick,
  selectedRowKey,
  renderMobileCard,
  minWidthClass = 'min-w-[720px] lg:min-w-[1000px]',
  tableOnMobile = false,
  footer,
  rowClassName,
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <FloatingSpinner message={loadingText} />
      </div>
    )
  }

  if (!rows || rows.length === 0) {
    return (
      <div className="p-6">
        <EmptyState title={emptyTitle} text={emptyDescription || emptyTitle} description={emptyDescription} />
      </div>
    )
  }

  const alignClass = (align) =>
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'

  return (
    <>
      {/* Mobile (< md): Clean compact record cards */}
      {!tableOnMobile && (
        <div className="space-y-3 p-3.5 md:hidden">
          {rows.map((row, index) => {
            const key = rowKey(row, index)
            if (renderMobileCard) {
              return <div key={key}>{renderMobileCard(row, index)}</div>
            }
            return (
              <DefaultMobileCard
                key={key}
                columns={columns}
                row={row}
                index={index}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              />
            )
          })}
        </div>
      )}

      {/* Tablet (md..lg) & Desktop (lg+): Responsive data table */}
      <div className={clsx('overflow-x-auto', !tableOnMobile && 'hidden md:block')}>
        <table className={clsx('w-full text-left text-sm', minWidthClass)}>
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={clsx(
                    'whitespace-nowrap px-4 py-3.5',
                    alignClass(col.align),
                    col.desktopOnly && 'hidden lg:table-cell',
                    col.headerClass,
                  )}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row, index) => {
              const key = rowKey(row, index)
              const isSelected = selectedRowKey != null && selectedRowKey === key
              return (
                <tr
                  key={key}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={clsx(
                    'transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40',
                    onRowClick && 'cursor-pointer',
                    isSelected && 'bg-emerald-50/60 dark:bg-emerald-950/20',
                    typeof rowClassName === 'function' ? rowClassName(row, index) : rowClassName,
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={clsx(
                        'px-4 py-3.5 align-middle text-slate-700 dark:text-slate-200',
                        alignClass(col.align),
                        col.nowrap && 'whitespace-nowrap tabular-nums',
                        col.desktopOnly && 'hidden lg:table-cell',
                        col.cellClass,
                      )}
                    >
                      {col.render(row, index)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
          {footer}
        </table>
      </div>
    </>
  )
}

function DefaultMobileCard({ columns, row, index, onClick }) {
  const primary = columns.slice(0, 4)
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === 'Enter' && onClick() : undefined}
      className={clsx(
        'rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition dark:border-slate-800 dark:bg-slate-900',
        onClick && 'cursor-pointer active:scale-[0.99]',
      )}
    >
      <div className="space-y-2">
        {primary.map((col) => (
          <div key={col.key} className="flex items-start justify-between gap-3 text-sm">
            <span className="shrink-0 text-xs font-semibold text-slate-400">{col.label}</span>
            <div className="min-w-0 text-right font-semibold text-slate-800 dark:text-slate-100">
              {col.render(row, index)}
            </div>
          </div>
        ))}
      </div>
      {onClick && (
        <div className="mt-3 flex items-center justify-end border-t border-slate-100 pt-2.5 text-xs font-bold text-emerald-600 dark:border-slate-800 dark:text-emerald-400">
          <Eye size={13} className="mr-1" />
          Details
          <ChevronRight size={14} className="ml-0.5" />
        </div>
      )}
    </div>
  )
}

export function ReportRecordCard({
  title,
  subtitle,
  avatar,
  badge,
  meta = [],
  onDetails,
  detailsLabel = 'Details',
  actions,
}) {
  return (
    <article
      onClick={onDetails}
      role={onDetails ? 'button' : undefined}
      tabIndex={onDetails ? 0 : undefined}
      onKeyDown={onDetails ? (e) => e.key === 'Enter' && onDetails() : undefined}
      className={clsx(
        'rounded-2xl border border-slate-200/85 bg-white p-4 shadow-2xs transition dark:border-slate-800 dark:bg-slate-900',
        onDetails && 'cursor-pointer active:scale-[0.99]',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {avatar}
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-slate-950 dark:text-white">{title}</div>
            {subtitle && <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</div>}
          </div>
        </div>
        {badge && <div className="shrink-0">{badge}</div>}
      </div>

      {meta.length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          {meta.map((item) => (
            <div key={item.label} className={clsx('min-w-0', item.wide && 'col-span-2')}>
              <dt className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">{item.label}</dt>
              <dd className="mt-0.5 truncate text-xs font-bold tabular-nums text-slate-800 dark:text-slate-100">
                {item.value ?? '–'}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {(onDetails || actions) && (
        <div
          className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2">{actions}</div>
          {onDetails && (
            <button
              type="button"
              onClick={onDetails}
              className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-emerald-600 transition hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
            >
              <Eye size={13} />
              {detailsLabel}
              <ChevronRight size={13} />
            </button>
          )}
        </div>
      )}
    </article>
  )
}

export function ReportDetailModal({ open, title, subtitle, badge, fields = [], onClose, footer }) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200/85 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-slate-950 dark:text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 truncate text-xs font-medium text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {badge}
            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-xl border border-slate-200/80 bg-white text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Close details"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {fields.map((field) => (
              <div
                key={field.label}
                className={clsx(
                  'min-w-0 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800/80 dark:bg-slate-950/40',
                  field.wide && 'sm:col-span-2',
                )}
              >
                <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {field.label}
                </dt>
                <dd className="mt-1 break-words text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {field.value ?? '–'}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/40 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/30">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
