import { useMemo, useState } from 'react'
import {
  Building2, CalendarDays, Check, ChevronDown, Clock,
  Pencil, Search, Sparkles, Star, Trash2, UserCheck, Users, X,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../../services/api'

const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

function getEmployeeName(e) {
  return e?.full_name || [e?.first_name, e?.last_name].filter(Boolean).join(' ') || e?.employee_code || 'Unnamed'
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function summarizeSchedule(schedule) {
  const active = DAY_KEYS.filter((k) => Boolean(schedule[`${k}_start`]))
  if (active.length === 0) return 'No working days'
  const first = active[0]
  const start = schedule[`${first}_start`]?.slice(0, 5)
  const end = schedule[`${first}_end`]?.slice(0, 5)
  return `${active.length}d · ${start || ''}–${end || ''}`
}

function EmployeeAvatar({ src, name }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        {getInitials(name)}
      </div>
    )
  }
  return (
    <img
      src={src}
      alt={name}
      onError={() => setFailed(true)}
      className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700"
    />
  )
}

function EmployeeCheckboxPicker({
  employees,
  assignmentByEmployee,
  resolvedScheduleId,
  selectedIds,
  onToggleEmployee,
  onToggleSelectAllVisible,
  onClearSelection,
  maxHeightClass = 'max-h-[420px]',
}) {
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'unassigned' | 'assigned'

  const departments = useMemo(() => {
    const map = new Map()
    for (const e of employees) {
      if (e.department?.id && e.department?.name) {
        map.set(e.department.id, e.department.name)
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id: String(id), name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [employees])

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase()
    return employees.filter((e) => {
      const name = getEmployeeName(e).toLowerCase()
      const code = String(e.employee_code || '').toLowerCase()
      const deptName = String(e.department?.name || '').toLowerCase()
      if (q && !name.includes(q) && !code.includes(q) && !deptName.includes(q)) return false
      if (departmentFilter && String(e.department_id) !== departmentFilter) return false

      const hasAssignment = assignmentByEmployee.has(Number(e.id))
      if (statusFilter === 'unassigned' && hasAssignment) return false
      if (statusFilter === 'assigned' && !hasAssignment) return false
      return true
    })
  }, [employees, search, departmentFilter, statusFilter, assignmentByEmployee])

  const visibleIds = useMemo(() => filteredEmployees.map((e) => Number(e.id)), [filteredEmployees])
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id))
  const someVisibleSelected = !allVisibleSelected && visibleIds.some((id) => selectedIds.has(id))
  const assignedCount = useMemo(
    () => employees.filter((e) => assignmentByEmployee.has(Number(e.id))).length,
    [employees, assignmentByEmployee],
  )
  const unassignedCount = Math.max(0, employees.length - assignedCount)

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Select Employees ({employees.length})
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `All (${employees.length})` },
            { id: 'unassigned', label: `Default (${unassignedCount})` },
            { id: 'assigned', label: `Assigned (${assignedCount})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={clsx(
                'rounded-full px-2.5 py-1 text-[11px] font-bold transition',
                statusFilter === f.id
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search & Department Filter */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee by name, code, or department…"
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="relative">
          <Building2 size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
        </div>
      </div>

      {/* Select all bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onToggleSelectAllVisible(visibleIds, allVisibleSelected)}
            disabled={visibleIds.length === 0}
            className="inline-flex items-center gap-2.5 text-xs font-bold text-slate-700 disabled:opacity-40 dark:text-slate-200"
          >
            <span
              className={clsx(
                'grid h-5 w-5 place-items-center rounded-md border transition',
                allVisibleSelected
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : someVisibleSelected
                    ? 'border-emerald-500 bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                    : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900',
              )}
            >
              {allVisibleSelected ? <Check size={13} strokeWidth={3} /> : someVisibleSelected ? <span className="h-0.5 w-2.5 rounded bg-current" /> : null}
            </span>
            {allVisibleSelected ? 'Deselect all visible' : `Select all visible (${visibleIds.length})`}
          </button>

          {selectedIds.size > 0 && (
            <>
              <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                {selectedIds.size} selected
              </span>
              <button
                type="button"
                onClick={onClearSelection}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
              >
                Clear
              </button>
            </>
          )}
        </div>
      </div>

      {/* Employee Checkbox Grid */}
      {filteredEmployees.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
          <Users size={26} className="mx-auto text-slate-300 dark:text-slate-600" />
          <p className="mt-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
            No employees match your filter
          </p>
        </div>
      ) : (
        <div className={clsx('grid gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2', maxHeightClass)}>
          {filteredEmployees.map((emp) => {
            const checked = selectedIds.has(Number(emp.id))
            const currentAssign = assignmentByEmployee.get(Number(emp.id))
            const sameSchedule = currentAssign && String(currentAssign.schedule_id) === String(resolvedScheduleId)
            const name = getEmployeeName(emp)

            return (
              <label
                key={emp.id}
                className={clsx(
                  'group flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition select-none',
                  checked
                    ? 'border-emerald-500 bg-emerald-50/70 shadow-sm dark:border-emerald-500/70 dark:bg-emerald-950/25'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700 dark:hover:bg-slate-800/40',
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleEmployee(emp.id)}
                  className="sr-only"
                />
                <span
                  className={clsx(
                    'grid h-5 w-5 shrink-0 place-items-center rounded-md border transition',
                    checked
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white group-hover:border-emerald-400 dark:border-slate-600 dark:bg-slate-900',
                  )}
                >
                  {checked && <Check size={13} strokeWidth={3} />}
                </span>

                <EmployeeAvatar src={emp.photo_url} name={name} />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{name}</p>
                    {emp.employee_code && (
                      <span className="shrink-0 text-[11px] font-medium text-slate-400">
                        #{emp.employee_code}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    {emp.department?.name && (
                      <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {emp.department.name}
                      </span>
                    )}
                    {emp.department?.name && <span className="text-slate-300 dark:text-slate-700">·</span>}
                    {sameSchedule ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                        On this schedule
                      </span>
                    ) : currentAssign ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-100/90 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                        {currentAssign.schedule?.schedule_name || 'Assigned'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        Default
                      </span>
                    )}
                  </div>
                </div>
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function AssignEmployeesModal({
  schedule,
  employees,
  assignments,
  initialTab = 'assign',
  onClose,
  onReload,
  showNotice,
}) {
  const [modalTab, setModalTab] = useState(initialTab) // 'assign' | 'members'
  const [effectiveDate, setEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [saving, setSaving] = useState(false)
  const [removingId, setRemovingId] = useState(null)

  const assignmentByEmployee = useMemo(() => {
    const map = new Map()
    for (const a of assignments) {
      map.set(Number(a.employee_id), a)
    }
    return map
  }, [assignments])

  const scheduleMembers = useMemo(() => {
    if (!schedule) return []
    return assignments.filter((a) => String(a.schedule_id) === String(schedule.id))
  }, [assignments, schedule])

  if (!schedule) return null

  const toggleEmployee = (id) => {
    const numId = Number(id)
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(numId)) next.delete(numId)
      else next.add(numId)
      return next
    })
  }

  const toggleSelectAllVisible = (visibleIds, allVisibleSelected) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allVisibleSelected) {
        for (const id of visibleIds) next.delete(id)
      } else {
        for (const id of visibleIds) next.add(id)
      }
      return next
    })
  }

  const handleAssign = async () => {
    if (!effectiveDate) {
      showNotice('Please choose an effective date.', false)
      return
    }
    if (selectedIds.size === 0) {
      showNotice('Select at least one employee.', false)
      return
    }
    setSaving(true)
    try {
      const employeeIds = Array.from(selectedIds)
      await api.post('/work-schedules/assign-bulk', {
        employee_ids: employeeIds,
        schedule_id: Number(schedule.id),
        effective_date: effectiveDate,
      })
      showNotice(
        `Assigned ${employeeIds.length} employee${employeeIds.length !== 1 ? 's' : ''} to "${schedule.schedule_name}".`,
      )
      setSelectedIds(new Set())
      await onReload()
      onClose()
    } catch (ex) {
      showNotice(ex.response?.data?.message || 'Could not assign selected employees.', false)
    } finally {
      setSaving(false)
    }
  }

  const handleRemoveMember = async (row) => {
    const name = getEmployeeName(row.employee)
    if (!window.confirm(`Remove ${name} from "${schedule.schedule_name}"? They will use the default schedule.`)) return
    setRemovingId(row.id)
    try {
      await api.delete(`/work-schedules/assignments/${row.id}`)
      showNotice(`${name} removed from "${schedule.schedule_name}".`)
      await onReload()
    } catch {
      showNotice('Could not remove employee from schedule.', false)
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs" onClick={() => { if (!saving) onClose() }} />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
              <UserCheck size={19} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="truncate font-bold text-slate-900 dark:text-white">
                  {schedule.schedule_name}
                </h3>
                {schedule.is_default && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                    <Star size={9} />
                    Default
                  </span>
                )}
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                <Clock size={11} />
                <span>{summarizeSchedule(schedule)}</span>
                <span>·</span>
                <span>{scheduleMembers.length} employee{scheduleMembers.length !== 1 ? 's' : ''} in schedule</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tabs */}
        <div className="border-b border-slate-100 bg-slate-50/60 px-6 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setModalTab('assign')}
              className={clsx(
                'inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition',
                modalTab === 'assign'
                  ? 'bg-white text-emerald-700 shadow-xs dark:bg-slate-900 dark:text-emerald-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
              )}
            >
              <UserCheck size={13} />
              Assign Employees
            </button>
            <button
              type="button"
              onClick={() => setModalTab('members')}
              className={clsx(
                'inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition',
                modalTab === 'members'
                  ? 'bg-white text-emerald-700 shadow-xs dark:bg-slate-900 dark:text-emerald-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
              )}
            >
              <Users size={13} />
              In This Schedule
              <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                {scheduleMembers.length}
              </span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {modalTab === 'assign' ? (
            <>
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Effective Date</p>
                  <p className="text-[11px] text-slate-400">Schedule takes effect for selected employees from this date.</p>
                </div>
                <input
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:w-48"
                />
              </div>

              <EmployeeCheckboxPicker
                employees={employees}
                assignmentByEmployee={assignmentByEmployee}
                resolvedScheduleId={schedule.id}
                selectedIds={selectedIds}
                onToggleEmployee={toggleEmployee}
                onToggleSelectAllVisible={toggleSelectAllVisible}
                onClearSelection={() => setSelectedIds(new Set())}
                maxHeightClass="max-h-[340px]"
              />
            </>
          ) : scheduleMembers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-800">
              <Users size={28} className="mx-auto text-slate-300 dark:text-slate-600" />
              <p className="mt-2.5 text-sm font-semibold text-slate-500 dark:text-slate-400">
                No employees assigned to "{schedule.schedule_name}" yet.
              </p>
              <button
                type="button"
                onClick={() => setModalTab('assign')}
                className="mt-3 text-xs font-bold text-emerald-600 hover:underline dark:text-emerald-400"
              >
                Assign employees now
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {scheduleMembers.map((row) => {
                const name = getEmployeeName(row.employee)
                return (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-3 bg-white px-4 py-3 transition hover:bg-slate-50/70 dark:bg-slate-900 dark:hover:bg-slate-800/40"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <EmployeeAvatar src={row.employee?.photo_url} name={name} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{name}</p>
                          {row.employee?.employee_code && (
                            <span className="shrink-0 text-[11px] font-medium text-slate-400">
                              #{row.employee.employee_code}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {row.employee?.department?.name || 'No department'}
                          {row.effective_date ? ` · Effective ${new Date(row.effective_date).toLocaleDateString()}` : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveMember(row)}
                      disabled={removingId === row.id}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-bold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 size={12} />
                      {removingId === row.id ? 'Removing…' : 'Remove'}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          {modalTab === 'assign' ? (
            <>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {selectedIds.size > 0
                  ? `${selectedIds.size} employee${selectedIds.size !== 1 ? 's' : ''} selected`
                  : 'Check employees above to assign'}
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="h-10 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAssign}
                  disabled={saving || selectedIds.size === 0}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <UserCheck size={14} />
                  {saving
                    ? 'Assigning…'
                    : selectedIds.size > 0
                      ? `Assign ${selectedIds.size} Employee${selectedIds.size !== 1 ? 's' : ''}`
                      : 'Assign Employees'}
                </button>
              </div>
            </>
          ) : (
            <div className="flex w-full items-center justify-between">
              <p className="text-xs text-slate-400">
                Employees not listed here use the default schedule.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-xl border border-slate-200 px-5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function EmployeeScheduleAssignment({
  schedules,
  assignments,
  employees,
  onReload,
  showNotice,
  selectedScheduleId,
  onSelectSchedule,
  open: controlledOpen,
  onOpenChange,
  activeTab: controlledTab,
  onTabChange,
}) {
  const [internalOpen, setInternalOpen] = useState(true)
  const [internalTab, setInternalTab] = useState('assign') // 'assign' | 'list'
  const [internalScheduleId, setInternalScheduleId] = useState(() => (schedules[0]?.id ? String(schedules[0].id) : ''))

  const open = controlledOpen !== undefined ? controlledOpen : internalOpen
  const setOpen = (val) => {
    const next = typeof val === 'function' ? val(open) : val
    if (onOpenChange) onOpenChange(next)
    else setInternalOpen(next)
  }

  const tab = controlledTab !== undefined ? controlledTab : internalTab
  const setTab = (val) => {
    if (onTabChange) onTabChange(val)
    else setInternalTab(val)
  }

  const targetScheduleId = selectedScheduleId !== undefined ? selectedScheduleId : internalScheduleId
  const setTargetScheduleId = (val) => {
    if (onSelectSchedule) onSelectSchedule(val)
    else setInternalScheduleId(val)
  }

  // Bulk checkbox assignment state
  const [effectiveDate, setEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'unassigned' | 'assigned'
  const [savingBulk, setSavingBulk] = useState(false)

  // Current assignments tab state
  const [listSearch, setListSearch] = useState('')
  const [editingRow, setEditingRow] = useState(null) // { id, employee_id, schedule_id, effective_date }
  const [savingEdit, setSavingEdit] = useState(false)

  // Keep targetScheduleId valid when schedules load/change
  const resolvedScheduleId = useMemo(() => {
    if (targetScheduleId && schedules.some((s) => String(s.id) === String(targetScheduleId))) {
      return String(targetScheduleId)
    }
    const firstNonDefault = schedules.find((s) => !s.is_default) || schedules[0]
    return firstNonDefault ? String(firstNonDefault.id) : ''
  }, [schedules, targetScheduleId])

  const selectedSchedule = useMemo(
    () => schedules.find((s) => String(s.id) === resolvedScheduleId) || null,
    [schedules, resolvedScheduleId],
  )

  // Map employee_id -> assignment
  const assignmentByEmployee = useMemo(() => {
    const map = new Map()
    for (const a of assignments) {
      map.set(Number(a.employee_id), a)
    }
    return map
  }, [assignments])

  // Unique departments from employees
  const departments = useMemo(() => {
    const map = new Map()
    for (const e of employees) {
      if (e.department?.id && e.department?.name) {
        map.set(e.department.id, e.department.name)
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id: String(id), name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [employees])

  // Filtered employees for checkbox picker
  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase()
    return employees.filter((e) => {
      const name = getEmployeeName(e).toLowerCase()
      const code = String(e.employee_code || '').toLowerCase()
      const deptName = String(e.department?.name || '').toLowerCase()
      if (q && !name.includes(q) && !code.includes(q) && !deptName.includes(q)) return false
      if (departmentFilter && String(e.department_id) !== departmentFilter) return false

      const hasAssignment = assignmentByEmployee.has(Number(e.id))
      if (statusFilter === 'unassigned' && hasAssignment) return false
      if (statusFilter === 'assigned' && !hasAssignment) return false
      return true
    })
  }, [employees, search, departmentFilter, statusFilter, assignmentByEmployee])

  const visibleIds = useMemo(() => filteredEmployees.map((e) => Number(e.id)), [filteredEmployees])
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id))
  const someVisibleSelected = !allVisibleSelected && visibleIds.some((id) => selectedIds.has(id))

  const toggleEmployee = (id) => {
    const numId = Number(id)
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(numId)) next.delete(numId)
      else next.add(numId)
      return next
    })
  }

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allVisibleSelected) {
        for (const id of visibleIds) next.delete(id)
      } else {
        for (const id of visibleIds) next.add(id)
      }
      return next
    })
  }

  const clearSelection = () => setSelectedIds(new Set())

  const handleBulkAssign = async () => {
    if (!resolvedScheduleId) {
      showNotice('Please select a work schedule first.', false)
      return
    }
    if (!effectiveDate) {
      showNotice('Please choose an effective date.', false)
      return
    }
    if (selectedIds.size === 0) {
      showNotice('Select at least one employee using the checkboxes.', false)
      return
    }

    setSavingBulk(true)
    try {
      const employeeIds = Array.from(selectedIds)
      await api.post('/work-schedules/assign-bulk', {
        employee_ids: employeeIds,
        schedule_id: Number(resolvedScheduleId),
        effective_date: effectiveDate,
      })
      showNotice(
        `Assigned ${employeeIds.length} employee${employeeIds.length !== 1 ? 's' : ''} to "${selectedSchedule?.schedule_name || 'schedule'}".`,
      )
      setSelectedIds(new Set())
      await onReload()
    } catch (ex) {
      showNotice(ex.response?.data?.message || 'Could not assign selected employees.', false)
    } finally {
      setSavingBulk(false)
    }
  }

  // Filtered assignments for list tab
  const filteredAssignments = useMemo(() => {
    const q = listSearch.trim().toLowerCase()
    if (!q) return assignments
    return assignments.filter((a) => {
      const name = getEmployeeName(a.employee).toLowerCase()
      const dept = String(a.employee?.department?.name || '').toLowerCase()
      const sched = String(a.schedule?.schedule_name || '').toLowerCase()
      return name.includes(q) || dept.includes(q) || sched.includes(q)
    })
  }, [assignments, listSearch])

  const startEdit = (row) => {
    const dateStr = typeof row.effective_date === 'string' ? row.effective_date.slice(0, 10) : ''
    setEditingRow({
      id: row.id,
      employee_id: String(row.employee_id),
      schedule_id: String(row.schedule_id),
      effective_date: dateStr,
      employeeName: getEmployeeName(row.employee),
    })
  }

  const saveEdit = async () => {
    if (!editingRow?.schedule_id || !editingRow?.effective_date) {
      showNotice('Schedule and effective date are required.', false)
      return
    }
    setSavingEdit(true)
    try {
      await api.put(`/work-schedules/assignments/${editingRow.id}`, {
        employee_id: editingRow.employee_id,
        schedule_id: editingRow.schedule_id,
        effective_date: editingRow.effective_date,
      })
      showNotice('Assignment updated.')
      setEditingRow(null)
      await onReload()
    } catch (ex) {
      showNotice(ex.response?.data?.message || 'Could not update assignment.', false)
    } finally {
      setSavingEdit(false)
    }
  }

  const deleteAssignment = async (row) => {
    const name = getEmployeeName(row.employee)
    if (!window.confirm(`Remove schedule assignment for ${name}? They will use the default schedule.`)) return
    try {
      await api.delete(`/work-schedules/assignments/${row.id}`)
      if (editingRow?.id === row.id) setEditingRow(null)
      showNotice('Assignment removed.')
      await onReload()
    } catch {
      showNotice('Could not delete assignment.', false)
    }
  }

  const unassignedCount = Math.max(0, employees.length - assignments.length)

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-slate-50/80 dark:hover:bg-slate-800/60"
      >
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
          <UserCheck size={19} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-bold text-slate-900 dark:text-white">Employee Schedule Assignment</p>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
              {assignments.length} assigned
            </span>
            {unassignedCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                {unassignedCount} on default
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Select a schedule, check the employees you want to assign, and apply in one click.
          </p>
        </div>
        <ChevronDown
          size={18}
          className={clsx('shrink-0 text-slate-400 transition-transform duration-200', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div className="border-t border-slate-100 px-5 pb-5 pt-4 dark:border-slate-800">
          {/* Sub-navigation Tabs */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setTab('assign')}
                className={clsx(
                  'inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition',
                  tab === 'assign'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
                )}
              >
                <Sparkles size={13} className={tab === 'assign' ? 'text-emerald-600 dark:text-emerald-400' : ''} />
                Assign by Checkbox
              </button>
              <button
                type="button"
                onClick={() => setTab('list')}
                className={clsx(
                  'inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition',
                  tab === 'list'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
                )}
              >
                <Users size={13} className={tab === 'list' ? 'text-emerald-600 dark:text-emerald-400' : ''} />
                Assigned List
                <span className="rounded-full bg-slate-200/80 px-1.5 py-0.2 text-[10px] font-extrabold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  {assignments.length}
                </span>
              </button>
            </div>
          </div>

          {tab === 'assign' ? (
            schedules.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-700">
                <CalendarDays size={28} className="mx-auto text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
                  Create a work schedule above before assigning employees.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Step 1: Target Schedule + Effective Date */}
                <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="grid gap-4 sm:grid-cols-[1fr_210px]">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        1. Choose Target Schedule
                      </label>
                      <div className="relative">
                        <CalendarDays size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-600 dark:text-emerald-400" />
                        <select
                          value={resolvedScheduleId}
                          onChange={(e) => setTargetScheduleId(e.target.value)}
                          className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        >
                          {schedules.map((s) => (
                            <option key={s.id} value={String(s.id)}>
                              {s.schedule_name}{s.is_default ? ' (Default)' : ''} — {summarizeSchedule(s)}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Effective Date
                      </label>
                      <input
                        type="date"
                        value={effectiveDate}
                        onChange={(e) => setEffectiveDate(e.target.value)}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Step 2: Search, Filter & Checkbox Grid */}
                <div>
                  <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      2. Check Employees to Assign
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { id: 'all', label: `All (${employees.length})` },
                        { id: 'unassigned', label: `Default (${unassignedCount})` },
                        { id: 'assigned', label: `Assigned (${assignments.length})` },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setStatusFilter(f.id)}
                          className={clsx(
                            'rounded-full px-2.5 py-1 text-[11px] font-bold transition',
                            statusFilter === f.id
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                          )}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Search & Department Filter */}
                  <div className="mb-3 grid gap-2.5 sm:grid-cols-3">
                    <div className="relative sm:col-span-2">
                      <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search employee by name, code, or department…"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      {search && (
                        <button
                          type="button"
                          onClick={() => setSearch('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <Building2 size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <select
                        value={departmentFilter}
                        onChange={(e) => setDepartmentFilter(e.target.value)}
                        className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        <option value="">All Departments</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    </div>
                  </div>

                  {/* Selection Action Bar */}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={toggleSelectAllVisible}
                        disabled={visibleIds.length === 0}
                        className="inline-flex items-center gap-2.5 text-xs font-bold text-slate-700 disabled:opacity-40 dark:text-slate-200"
                      >
                        <span
                          className={clsx(
                            'grid h-5 w-5 place-items-center rounded-md border transition',
                            allVisibleSelected
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : someVisibleSelected
                                ? 'border-emerald-500 bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                                : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900',
                          )}
                        >
                          {allVisibleSelected ? <Check size={13} strokeWidth={3} /> : someVisibleSelected ? <span className="h-0.5 w-2.5 rounded bg-current" /> : null}
                        </span>
                        {allVisibleSelected ? 'Deselect all visible' : `Select all visible (${visibleIds.length})`}
                      </button>

                      {selectedIds.size > 0 && (
                        <>
                          <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                            {selectedIds.size} selected
                          </span>
                          <button
                            type="button"
                            onClick={clearSelection}
                            className="text-xs font-semibold text-slate-500 hover:text-slate-800 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
                          >
                            Clear
                          </button>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleBulkAssign}
                      disabled={savingBulk || selectedIds.size === 0 || !resolvedScheduleId}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <UserCheck size={14} />
                      {savingBulk
                        ? 'Assigning…'
                        : selectedIds.size > 0
                          ? `Assign ${selectedIds.size} to ${selectedSchedule?.schedule_name || 'Schedule'}`
                          : 'Select employees to assign'}
                    </button>
                  </div>

                  {/* Employee Checkbox Grid */}
                  {filteredEmployees.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
                      <Users size={26} className="mx-auto text-slate-300 dark:text-slate-600" />
                      <p className="mt-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
                        No employees match your filter
                      </p>
                    </div>
                  ) : (
                    <div className="grid max-h-[420px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                      {filteredEmployees.map((emp) => {
                        const checked = selectedIds.has(Number(emp.id))
                        const currentAssign = assignmentByEmployee.get(Number(emp.id))
                        const sameSchedule = currentAssign && String(currentAssign.schedule_id) === resolvedScheduleId
                        const name = getEmployeeName(emp)

                        return (
                          <label
                            key={emp.id}
                            className={clsx(
                              'group flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition select-none',
                              checked
                                ? 'border-emerald-500 bg-emerald-50/70 shadow-sm dark:border-emerald-500/70 dark:bg-emerald-950/25'
                                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700 dark:hover:bg-slate-800/40',
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleEmployee(emp.id)}
                              className="sr-only"
                            />
                            {/* Custom Checkbox */}
                            <span
                              className={clsx(
                                'grid h-5 w-5 shrink-0 place-items-center rounded-md border transition',
                                checked
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 bg-white group-hover:border-emerald-400 dark:border-slate-600 dark:bg-slate-900',
                              )}
                            >
                              {checked && <Check size={13} strokeWidth={3} />}
                            </span>

                            {/* Avatar */}
                            {emp.photo_url ? (
                              <img
                                src={emp.photo_url}
                                alt={name}
                                className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                              />
                            ) : (
                              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {getInitials(name)}
                              </div>
                            )}

                            {/* Info */}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{name}</p>
                                {emp.employee_code && (
                                  <span className="shrink-0 text-[11px] font-medium text-slate-400">
                                    #{emp.employee_code}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                {emp.department?.name && (
                                  <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                    {emp.department.name}
                                  </span>
                                )}
                                {emp.department?.name && <span className="text-slate-300 dark:text-slate-700">·</span>}
                                {sameSchedule ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                                    On this schedule
                                  </span>
                                ) : currentAssign ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100/90 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                                    {currentAssign.schedule?.schedule_name || 'Assigned'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                    Default
                                  </span>
                                )}
                              </div>
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            )
          ) : (
            /* Tab 2: Assigned List */
            <div className="space-y-4">
              {editingRow && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-4 dark:border-sky-900/60 dark:bg-sky-950/30">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-bold text-sky-900 dark:text-sky-200">
                      Editing assignment for <span className="underline">{editingRow.employeeName}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditingRow(null)}
                      className="text-xs font-bold text-sky-700 hover:underline dark:text-sky-300"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <select
                      value={editingRow.schedule_id}
                      onChange={(e) => setEditingRow((r) => ({ ...r, schedule_id: e.target.value }))}
                      className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      {schedules.map((s) => (
                        <option key={s.id} value={s.id}>{s.schedule_name}</option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={editingRow.effective_date}
                      onChange={(e) => setEditingRow((r) => ({ ...r, effective_date: e.target.value }))}
                      className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={saveEdit}
                      disabled={savingEdit}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Check size={14} />
                      {savingEdit ? 'Saving…' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              )}

              <div className="relative">
                <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="Filter assigned employees by name, department, or schedule…"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {filteredAssignments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
                  <CalendarDays size={26} className="mx-auto text-slate-300 dark:text-slate-600" />
                  <p className="mt-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
                    {assignments.length === 0 ? 'No custom schedule assignments yet.' : 'No assignments match your search.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                      <tr>
                        {['Employee', 'Department', 'Schedule', 'Effective', 'Action'].map((h) => (
                          <th key={h} className="px-4 py-3 font-bold">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredAssignments.map((a) => (
                        <tr
                          key={a.id}
                          className={clsx(
                            'hover:bg-slate-50/80 dark:hover:bg-slate-800/40',
                            editingRow?.id === a.id && 'bg-sky-50/70 dark:bg-sky-950/20',
                          )}
                        >
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                            {getEmployeeName(a.employee)}
                          </td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                            {a.employee?.department?.name || '—'}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                              <CalendarDays size={11} />
                              {a.schedule?.schedule_name || '—'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                            {a.effective_date ? new Date(a.effective_date).toLocaleDateString() : '—'}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => startEdit(a)}
                                className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:underline dark:text-emerald-400"
                              >
                                <Pencil size={13} />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteAssignment(a)}
                                className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:underline dark:text-rose-400"
                              >
                                <Trash2 size={13} />
                                Remove
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
