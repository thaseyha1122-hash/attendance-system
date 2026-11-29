import { useState } from 'react'
import {
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  CircleDollarSign,
  Clock,
  FileText,
  Hammer,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import clsx from 'clsx'

// ── Colour palette ────────────────────────────────────────────────────────────
export const PERM_COLORS = [
  { id: 'red',    hex: '#ef4444' },
  { id: 'blue',   hex: '#3b82f6' },
  { id: 'green',  hex: '#22c55e' },
  { id: 'amber',  hex: '#f59e0b' },
  { id: 'purple', hex: '#a855f7' },
  { id: 'teal',   hex: '#14b8a6' },
  { id: 'gray',   hex: '#9ca3af' },
]

export const EMPTY_PERM_FORM = {
  name: '',
  allowedTimes: 1,
  limitType: 'per_month',
  durationControl: 'any',
  maxHours: '',
  deductionAmount: 0,
  overLimitAction: 'block',
  color: '#f59e0b',
  description: '',
  isActive: true,
  employeeIds: [],
  scheduleIds: [],
  rules: [],
}

// ── Shared field: icon-left + optional right badge ────────────────────────────
function IconField({ icon: Icon, badge, children }) {
  return (
    <div className="flex h-10 items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 transition focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 px-3">
        <Icon size={15} className="shrink-0 text-emerald-500" />
        {children}
      </div>
      {badge && (
        <div className="flex h-full shrink-0 items-center border-l border-slate-200 bg-slate-100/80 px-3 dark:border-slate-700 dark:bg-slate-800">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-300">{badge}</span>
        </div>
      )}
    </div>
  )
}

// ── Helper text ───────────────────────────────────────────────────────────────
function Helper({ text }) {
  return <p className="mt-1.5 text-xs text-slate-400">{text}</p>
}

function TargetCheckboxDropdown({ targetType, options, selectedIds, onToggle, onSelectAll, onClear }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const labelOf = (item) => (
    targetType === 'employee'
      ? (`${item.first_name || ''} ${item.last_name || ''}`.trim() || item.employee_code || `Employee #${item.id}`)
      : targetType === 'department'
        ? (item.name || `Department #${item.id}`)
        : `${item.schedule_name || item.name || 'Schedule'}${item.is_default ? ' (Default)' : ''}`
  )

  const targetNoun = targetType === 'employee' ? 'employees' : targetType === 'department' ? 'departments' : 'schedules'

  const filtered = options.filter((item) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return `${labelOf(item)} ${item.employee_code || ''}`.toLowerCase().includes(q)
  })

  const selectedItems = options.filter((item) => selectedIds.includes(Number(item.id)))
  const summary = selectedItems.length === 0
    ? `Select ${targetNoun}...`
    : selectedItems.length === 1
      ? labelOf(selectedItems[0])
      : `${selectedItems.length} ${targetNoun} selected`

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 text-left text-xs font-semibold text-slate-800 outline-none transition hover:border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
      >
        <span className={clsx('truncate', selectedItems.length === 0 && 'text-slate-400')}>
          {summary}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {selectedItems.length > 0 && (
            <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              {selectedItems.length}
            </span>
          )}
          <ChevronDown size={14} className={clsx('text-slate-400 transition', open && 'rotate-180')} />
        </span>
      </button>

      {open && (
        <>
          <button type="button" aria-label="Close" className="fixed inset-0 z-20 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 p-2 dark:border-slate-800">
              {options.length > 5 ? (
                <div className="relative flex-1">
                  <Search size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`Search ${targetNoun}...`}
                    className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-7 pr-2.5 text-xs font-medium outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              ) : (
                <span className="px-1 text-[11px] font-bold text-slate-400">
                  {selectedIds.length} selected
                </span>
              )}
              <div className="flex shrink-0 items-center gap-2 px-1">
                <button
                  type="button"
                  onClick={() => onSelectAll(filtered.map((o) => Number(o.id)))}
                  className="text-[11px] font-bold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={onClear}
                  className="text-[11px] font-bold text-slate-400 hover:text-slate-600 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
              {filtered.length === 0 ? (
                <p className="py-3 text-center text-xs text-slate-400">No matches</p>
              ) : (
                filtered.map((item) => {
                  const itemId = Number(item.id)
                  const checked = selectedIds.includes(itemId)
                  return (
                    <label
                      key={itemId}
                      className={clsx(
                        'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition select-none',
                        checked
                          ? 'bg-emerald-50/80 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
                          : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggle(itemId)}
                        className="sr-only"
                      />
                      <span
                        className={clsx(
                          'grid h-4 w-4 shrink-0 place-items-center rounded border transition',
                          checked
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-950',
                        )}
                      >
                        {checked && <Check size={10} />}
                      </span>
                      <span className="truncate">{labelOf(item)}</span>
                    </label>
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

// ── Main modal ────────────────────────────────────────────────────────────────
function normalizeIds(value) {
  if (!Array.isArray(value)) return []
  return value.map((id) => Number(id)).filter(Boolean)
}

function normalizeRules(value) {
  if (!Array.isArray(value)) return []
  return value.map((rule, index) => {
    const targetType = rule.targetType || rule.target_type || (rule.employee_id ? 'employee' : (rule.department_id ? 'department' : 'schedule'))
    const targetId = Number(rule.targetId ?? rule.target_id ?? rule.employee_id ?? rule.department_id ?? rule.work_schedule_id ?? 0)
    const targetIds = Array.isArray(rule.targetIds)
      ? normalizeIds(rule.targetIds)
      : (targetId ? [targetId] : [])
    const deductionAmount = rule.deductionAmount ?? rule.deduction_amount ?? 0
    const overLimitAction = rule.overLimitAction ?? rule.over_limit_action ?? (Number(deductionAmount) > 0 ? 'deduct' : 'block')
    return {
      id: rule.id || `rule-${index}-${Date.now()}`,
      targetType,
      targetId,
      targetIds,
      allowedTimes: rule.allowedTimes ?? rule.allowed_times ?? 1,
      limitType: rule.limitType ?? rule.limit_type ?? 'per_month',
      durationControl: rule.durationControl ?? rule.duration_control ?? 'any',
      maxHours: rule.maxHours ?? rule.max_hours ?? '',
      deductionAmount,
      overLimitAction,
      isActive: rule.isActive ?? rule.is_active ?? true,
    }
  }).filter((rule) => rule.targetIds.length > 0)
}

function isCheckInOutType(name) {
  return ['Late Check In', 'Early Check Out'].includes(name)
}

export default function AssignPermissionTypeModal({ onClose, onSave, initialData = null, employees = [], workSchedules = [], departments = [] }) {
  const isFixedType = Boolean(initialData)
  const initialDeduction = initialData?.deductionAmount ?? initialData?.deduction_amount ?? 0
  const [form, setForm] = useState(
    initialData ? {
      name:             initialData.name             || '',
      allowedTimes:     initialData.allowedTimes     ?? initialData.allowed_times     ?? 1,
      limitType:        initialData.limitType        ?? initialData.limit_type        ?? 'per_month',
      durationControl:  initialData.durationControl  ?? initialData.duration_control  ?? 'any',
      maxHours:         initialData.maxHours         ?? initialData.max_hours         ?? '',
      deductionAmount:  initialDeduction,
      overLimitAction:  initialData.overLimitAction  ?? initialData.over_limit_action  ?? (Number(initialDeduction) > 0 ? 'deduct' : 'block'),
      color:            initialData.color            || '#f59e0b',
      description:      initialData.description      || '',
      isActive:         initialData.isActive         ?? initialData.is_active         ?? true,
      employeeIds:      normalizeIds(initialData.employeeIds ?? initialData.employee_ids),
      scheduleIds:      normalizeIds(initialData.scheduleIds ?? initialData.schedule_ids),
      rules:            normalizeRules(initialData.rules),
    } : EMPTY_PERM_FORM,
  )
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  const set = (key, val) => {
    setForm((f) => ({ ...f, [key]: val }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: null }))
  }

  const optionsForType = (targetType) => {
    if (targetType === 'employee') return employees
    if (targetType === 'department') return departments
    return workSchedules
  }

  const addRule = (targetType) => {
    const options = optionsForType(targetType)
    const firstId = Number(options[0]?.id || 0)
    if (!firstId) return
    set('rules', [
      ...(form.rules || []),
      {
        id: `new-${targetType}-${Date.now()}`,
        targetType,
        targetId: firstId,
        targetIds: [firstId],
        allowedTimes: form.allowedTimes,
        limitType: form.limitType,
        durationControl: form.durationControl,
        maxHours: form.maxHours,
        deductionAmount: form.deductionAmount,
        overLimitAction: form.overLimitAction || 'block',
        isActive: true,
      },
    ])
  }

  const updateRule = (id, patch) => {
    set('rules', (form.rules || []).map((rule) => rule.id === id ? { ...rule, ...patch } : rule))
    if (errors.rules) setErrors((e) => ({ ...e, rules: null }))
  }

  const toggleRuleTarget = (ruleId, itemId) => {
    set('rules', (form.rules || []).map((rule) => {
      if (rule.id !== ruleId) return rule
      const current = Array.isArray(rule.targetIds) ? rule.targetIds : (rule.targetId ? [rule.targetId] : [])
      const exists = current.includes(itemId)
      const nextIds = exists ? current.filter((id) => id !== itemId) : [...current, itemId]
      return { ...rule, targetIds: nextIds, targetId: nextIds[0] || 0 }
    }))
    if (errors.rules) setErrors((e) => ({ ...e, rules: null }))
  }

  const removeRule = (id) => {
    set('rules', (form.rules || []).filter((rule) => rule.id !== id))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.name.trim()) errs.name = 'Name is required'
    if (isCheckInOutType(form.name) && (!form.maxHours || Number(form.maxHours) <= 0)) {
      errs.maxHours = 'Max hours is required'
    }
    ;(form.rules || []).forEach((rule, index) => {
      const ids = Array.isArray(rule.targetIds) ? rule.targetIds : (rule.targetId ? [rule.targetId] : [])
      if (ids.length === 0) errs.rules = `Rule ${index + 1} needs at least one ${rule.targetType}`
      if (isCheckInOutType(form.name) && (!rule.maxHours || Number(rule.maxHours) <= 0)) {
        errs.rules = `Rule ${index + 1} needs max hours`
      }
    })
    if (Object.keys(errs).length) { setErrors(errs); return }
    setSaving(true)

    const flatRulesMap = new Map()
    ;(form.rules || []).forEach((rule) => {
      const ids = Array.isArray(rule.targetIds) ? rule.targetIds : (rule.targetId ? [rule.targetId] : [])
      const ruleAction = rule.overLimitAction || (Number(rule.deductionAmount) > 0 ? 'deduct' : 'block')
      ids.forEach((tid) => {
        const key = `${rule.targetType}:${tid}`
        flatRulesMap.set(key, {
          targetType: rule.targetType,
          targetId: Number(tid),
          allowedTimes: Number(rule.allowedTimes ?? 0),
          limitType: rule.limitType || 'per_month',
          durationControl: isCheckInOutType(form.name) ? 'hours' : (rule.durationControl || form.durationControl || 'any'),
          maxHours: isCheckInOutType(form.name) ? Number(rule.maxHours) : (rule.maxHours ? Number(rule.maxHours) : null),
          deductionAmount: ruleAction === 'deduct' ? Number(rule.deductionAmount ?? 0) : 0,
          overLimitAction: ruleAction,
          isActive: rule.isActive !== false,
        })
      })
    })
    const expandedRules = Array.from(flatRulesMap.values())

    const defaultAction = form.overLimitAction || (Number(form.deductionAmount) > 0 ? 'deduct' : 'block')
    const basePayload = {
      ...form,
      overLimitAction: defaultAction,
      deductionAmount: defaultAction === 'deduct' ? Number(form.deductionAmount ?? 0) : 0,
      rules: expandedRules,
    }
    const payload = isCheckInOutType(form.name)
      ? { ...basePayload, durationControl: 'hours', maxHours: Number(form.maxHours) }
      : basePayload
    try { await onSave?.(payload); onClose?.() }
    catch { /* parent handles */ }
    finally { setSaving(false) }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-slate-200/90 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Sticky Modal Header ───────────────────────────────────────── */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
          <div className="flex items-center gap-3.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-md shadow-emerald-600/20">
              <Hammer size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-extrabold text-slate-950 dark:text-white sm:text-lg">
                Edit Request Type Settings
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                Configure limits, duration rules, color, and custom overrides.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-400 transition hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Close"
          >
            <X size={17} />
          </button>
        </div>

        {/* ── Form ──────────────────────────────────────────────────────── */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/50 p-4 dark:bg-slate-950 sm:p-6">

            {/* Card 1: General & Appearance */}
            <section className="space-y-4 rounded-2xl border border-slate-200/85 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">General &amp; Appearance</p>
                <button
                  type="button"
                  onClick={() => set('isActive', !form.isActive)}
                  className="inline-flex items-center gap-2.5 rounded-full border border-slate-200 bg-slate-50/70 py-1 pl-3 pr-1.5 text-xs font-bold transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800"
                >
                  <span className={form.isActive ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'}>
                    {form.isActive ? 'Active' : 'Disabled'}
                  </span>
                  <span className={clsx('relative h-5 w-9 rounded-full transition', form.isActive ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600')}>
                    <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition', form.isActive ? 'left-4.5' : 'left-0.5')} />
                  </span>
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Permission Type Name <span className="text-rose-500">*</span>
                  </label>
                  <div className={clsx(
                    'flex h-10 items-center gap-2.5 rounded-xl border px-3',
                    errors.name ? 'border-rose-400 bg-rose-50/40 dark:border-rose-700' : 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-950',
                  )}>
                    <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: form.color || '#9ca3af' }} />
                    <input
                      type="text"
                      placeholder="e.g. Late Check In"
                      value={form.name}
                      onChange={(e) => set('name', e.target.value)}
                      readOnly={isFixedType}
                      className="flex-1 bg-transparent text-sm font-bold text-slate-800 outline-none placeholder:text-slate-400 read-only:cursor-not-allowed read-only:text-slate-600 dark:text-white dark:read-only:text-slate-300"
                    />
                  </div>
                  {errors.name && <p className="mt-1 text-xs font-semibold text-rose-500">{errors.name}</p>}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Badge Color <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex h-10 items-center gap-2">
                    {PERM_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => set('color', c.hex)}
                        className={clsx(
                          'grid h-9 w-9 place-items-center rounded-xl border transition active:scale-95',
                          form.color === c.hex
                            ? 'border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/20 dark:border-emerald-400'
                            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900',
                        )}
                      >
                        <span className="grid h-5 w-5 place-items-center rounded-full" style={{ backgroundColor: c.hex }}>
                          {form.color === c.hex && <Check size={12} strokeWidth={3} className="text-white" />}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Description</label>
                    <span className="text-[11px] font-semibold tabular-nums text-slate-400">{(form.description || '').length}/500</span>
                  </div>
                  <div className="flex gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950">
                    <FileText size={15} className="mt-0.5 shrink-0 text-emerald-500" />
                    <textarea
                      placeholder="Describe how this permission type works..."
                      value={form.description}
                      onChange={(e) => set('description', e.target.value)}
                      maxLength={500}
                      rows={2}
                      className="flex-1 resize-none bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Card 2: Default Allowance & Deduction */}
            <section className="space-y-4 rounded-2xl border border-slate-200/85 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <p className="border-b border-slate-100 pb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800">
                Default Allowance &amp; Deduction
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Allowed Times <span className="text-rose-500">*</span>
                  </label>
                  <IconField icon={Clock} badge="Time(s)">
                    <input
                      type="number"
                      min="0"
                      value={form.allowedTimes}
                      onChange={(e) => set('allowedTimes', Number(e.target.value))}
                      className="flex-1 bg-transparent text-sm font-semibold text-slate-800 outline-none dark:text-white"
                    />
                  </IconField>
                  <Helper text="Free requests allowed before deduction applies." />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    When Over Limit <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100/80 p-1 dark:bg-slate-800/70">
                    {[
                      { id: 'block', label: 'Block' },
                      { id: 'allow', label: 'Allow Free' },
                      { id: 'deduct', label: 'Deduct ($)' },
                    ].map((opt) => {
                      const sel = (form.overLimitAction || 'block') === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            set('overLimitAction', opt.id)
                            if (opt.id !== 'deduct') set('deductionAmount', 0)
                          }}
                          className={clsx(
                            'h-8 rounded-lg px-2 text-xs font-bold transition',
                            sel
                              ? 'bg-white text-emerald-700 shadow-2xs ring-1 ring-emerald-500/20 dark:bg-slate-900 dark:text-emerald-300'
                              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200',
                          )}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                  <Helper
                    text={
                      form.overLimitAction === 'allow'
                        ? 'Employees can still submit requests without deduction.'
                        : form.overLimitAction === 'deduct'
                          ? 'Extra requests are allowed with salary deduction.'
                          : 'Employees cannot submit once the limit is reached.'
                    }
                  />
                </div>

                {form.overLimitAction === 'deduct' && (
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Deduction Amount <span className="text-rose-500">*</span>
                    </label>
                    <IconField icon={CircleDollarSign} badge="$">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.deductionAmount}
                        onChange={(e) => set('deductionAmount', Number(e.target.value))}
                        className="flex-1 bg-transparent text-sm font-semibold text-slate-800 outline-none dark:text-white"
                      />
                    </IconField>
                    <Helper text="Salary deduction per request when usage exceeds the free limit." />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Reset Period (Limit Type) <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { id: 'per_day',   label: 'Per Day'   },
                      { id: 'per_month', label: 'Per Month' },
                      { id: 'per_year',  label: 'Per Year'  },
                    ].map((opt) => {
                      const sel = form.limitType === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => set('limitType', opt.id)}
                          className={clsx(
                            'flex h-10 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold transition sm:text-sm',
                            sel
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-700 shadow-2xs dark:border-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : 'border-slate-200 bg-slate-50/60 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300',
                          )}
                        >
                          <CalendarDays size={15} className={sel ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'} />
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {isCheckInOutType(form.name) && (
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Duration Rule (Max Hours) <span className="text-rose-500">*</span>
                    </label>
                    <IconField icon={Clock} badge="Hour(s)">
                      <input
                        type="number"
                        min="0.25"
                        max="24"
                        step="0.25"
                        value={form.maxHours}
                        onChange={(e) => set('maxHours', e.target.value)}
                        className="flex-1 bg-transparent text-sm font-semibold text-slate-800 outline-none dark:text-white"
                        placeholder="e.g. 2"
                      />
                    </IconField>
                    {errors.maxHours
                      ? <p className="mt-1 text-xs font-semibold text-rose-500">{errors.maxHours}</p>
                      : <Helper text={form.name === 'Late Check In' ? 'Maximum hours allowed after scheduled check-in.' : 'Maximum hours allowed before scheduled check-out.'} />
                    }
                  </div>
                )}
              </div>
            </section>

            {/* Card 3: Custom Rules */}
            <section className="space-y-3 rounded-2xl border border-slate-200/85 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Custom Overrides</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Employee rules override department, schedule, and default rules.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => addRule('schedule')} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Plus size={14} /> Schedule Rule
                  </button>
                  <button type="button" onClick={() => addRule('department')} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Plus size={14} /> Department Rule
                  </button>
                  <button type="button" onClick={() => addRule('employee')} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Plus size={14} /> Employee Rule
                  </button>
                </div>
              </div>

              {(form.rules || []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-center text-xs font-semibold text-slate-400 dark:border-slate-700 dark:bg-slate-950">
                  No custom overrides. Everyone uses the default rule above.
                </div>
              ) : (
                <div className="space-y-3">
                  {(form.rules || []).map((rule) => {
                    const options = optionsForType(rule.targetType)
                    const selectedIds = Array.isArray(rule.targetIds) ? rule.targetIds : (rule.targetId ? [rule.targetId] : [])
                    const ruleAction = rule.overLimitAction || (Number(rule.deductionAmount) > 0 ? 'deduct' : 'block')

                    return (
                      <div key={rule.id} className="space-y-2.5 rounded-xl border border-slate-200/85 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-950/60">
                        {/* Rule header: Target Type segmented toggle + Active + Remove */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-grid grid-cols-3 gap-1 rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
                            {[
                              { id: 'schedule', label: 'Schedule', Icon: CalendarDays },
                              { id: 'department', label: 'Department', Icon: Building2 },
                              { id: 'employee', label: 'Employee', Icon: Users },
                            ].map(({ id: tId, label, Icon: TIcon }) => {
                              const activeType = rule.targetType === tId
                              return (
                                <button
                                  key={tId}
                                  type="button"
                                  onClick={() => {
                                    if (rule.targetType === tId) return
                                    const nextOpts = optionsForType(tId)
                                    const firstId = Number(nextOpts[0]?.id || 0)
                                    updateRule(rule.id, { targetType: tId, targetId: firstId, targetIds: firstId ? [firstId] : [] })
                                  }}
                                  className={clsx(
                                    'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-bold transition',
                                    activeType
                                      ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-900 dark:text-emerald-300'
                                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400',
                                  )}
                                >
                                  <TIcon size={13} />
                                  {label}
                                </button>
                              )
                            })}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => updateRule(rule.id, { isActive: !rule.isActive })}
                              className={clsx(
                                'h-7 rounded-lg border px-2.5 text-[11px] font-bold transition',
                                rule.isActive
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                                  : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900',
                              )}
                            >
                              {rule.isActive ? 'Active' : 'Off'}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeRule(rule.id)}
                              className="grid h-7 w-7 place-items-center rounded-lg border border-rose-200 bg-white text-rose-500 transition hover:bg-rose-50 dark:border-rose-900/50 dark:bg-slate-900"
                              aria-label="Remove rule"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {/* Checkbox dropdown target selector */}
                        <div>
                          <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                            {rule.targetType === 'employee' ? 'Employees' : rule.targetType === 'department' ? 'Departments' : 'Schedules'}
                          </label>
                          <TargetCheckboxDropdown
                            targetType={rule.targetType}
                            options={options}
                            selectedIds={selectedIds}
                            onToggle={(itemId) => toggleRuleTarget(rule.id, itemId)}
                            onSelectAll={(allIds) => updateRule(rule.id, { targetIds: allIds, targetId: allIds[0] || 0 })}
                            onClear={() => updateRule(rule.id, { targetIds: [], targetId: 0 })}
                          />
                        </div>

                        {/* Rule numeric settings */}
                        <div className={clsx('grid gap-2', isCheckInOutType(form.name) ? 'sm:grid-cols-5' : 'sm:grid-cols-4')}>
                          <div>
                            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">Allowed Times</label>
                            <input type="number" min="0" value={rule.allowedTimes} onChange={(e) => updateRule(rule.id, { allowedTimes: Number(e.target.value) })} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" placeholder="Times" />
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">Reset Period</label>
                            <select value={rule.limitType} onChange={(e) => updateRule(rule.id, { limitType: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                              <option value="per_day">Per Day</option>
                              <option value="per_month">Per Month</option>
                              <option value="per_year">Per Year</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">Over Limit</label>
                            <select
                              value={ruleAction}
                              onChange={(e) => {
                                const nextAction = e.target.value
                                updateRule(rule.id, {
                                  overLimitAction: nextAction,
                                  deductionAmount: nextAction === 'deduct' ? rule.deductionAmount : 0,
                                })
                              }}
                              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            >
                              <option value="block">Block</option>
                              <option value="allow">Allow Free</option>
                              <option value="deduct">Deduct ($)</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">Deduction ($)</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={ruleAction !== 'deduct'}
                              value={ruleAction === 'deduct' ? rule.deductionAmount : 0}
                              onChange={(e) => updateRule(rule.id, { deductionAmount: Number(e.target.value) })}
                              placeholder="0.00"
                              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold outline-none focus:border-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-800"
                            />
                          </div>
                          {isCheckInOutType(form.name) && (
                            <div>
                              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">Max Hours</label>
                              <input type="number" min="0.25" max="24" step="0.25" value={rule.maxHours} onChange={(e) => updateRule(rule.id, { maxHours: e.target.value })} placeholder="e.g. 2" className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  {errors.rules && <p className="text-xs font-semibold text-rose-500">{errors.rules}</p>}
                </div>
              )}
            </section>
          </div>

          {/* ── Sticky Footer ─────────────────────────────────────────────── */}
          <div className="shrink-0 border-t border-slate-100 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
              >
                <Check size={16} />
                {saving ? 'Saving…' : 'Save Settings'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
