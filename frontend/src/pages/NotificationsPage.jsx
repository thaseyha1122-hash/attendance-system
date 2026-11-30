import { useCallback, useEffect, useState } from 'react'
import {
  Bell,
  CheckCircle2,
  Plus,
  RefreshCcw,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'
import { EmptyState, StatusPill } from '../components/shared/UI'
import { canAccess, formatRelativeTime, titleCase } from '../utils/format'

export default function NotificationsPage({ appData, refresh, user }) {
  const canViewAll = canAccess(user, ['notifications.manage'])
  const [scope, setScope] = useState('mine')
  const [statusFilter, setStatusFilter] = useState('all')
  const [notifications, setNotifications] = useState(appData.notifications || [])
  const [loading, setLoading] = useState(false)
  const [showComposer, setShowComposer] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendForm, setSendForm] = useState({
    allUsers: true,
    user_ids: [],
    title: '',
    message: '',
  })
  const [recipientSearch, setRecipientSearch] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [positionFilter, setPositionFilter] = useState('')
  const [sendError, setSendError] = useState('')

  const recipients = (appData.employees || [])
    .filter((employee) => employee.user?.id)
    .map((employee) => ({
      id: employee.user.id,
      name: [employee.first_name, employee.last_name].filter(Boolean).join(' ') || employee.user.name,
      code: employee.employee_code,
      branchId: String(employee.branch_id || employee.branch?.id || ''),
      branchName: employee.branch?.name || '',
      departmentId: String(employee.department_id || employee.department?.id || ''),
      departmentName: employee.department?.name || '',
      positionName: employee.position?.name || employee.position_name || (typeof employee.position === 'string' ? employee.position : ''),
    }))

  const branchOptions = (appData.branches || []).length
    ? appData.branches.map((b) => ({ id: String(b.id), name: b.name }))
    : [...new Map(recipients.filter((r) => r.branchId && r.branchName).map((r) => [r.branchId, r.branchName])).entries()].map(([id, name]) => ({ id, name }))

  const departmentOptions = (appData.departments || []).length
    ? appData.departments.map((d) => ({ id: String(d.id), name: d.name }))
    : [...new Map(recipients.filter((r) => r.departmentId && r.departmentName).map((r) => [r.departmentId, r.departmentName])).entries()].map(([id, name]) => ({ id, name }))

  const positionOptions = [...new Set(recipients.map((r) => r.positionName).filter(Boolean))].sort()

  const loadNotifications = useCallback(async (nextScope = scope) => {
    setLoading(true)
    try {
      const response = await api.get('/notifications', { params: { scope: nextScope, per_page: 50 } })
      setNotifications(response.data.data || [])
    } finally {
      setLoading(false)
    }
  }, [scope])

  useEffect(() => {
    if (scope === 'mine') {
      setNotifications(appData.notifications || [])
      return
    }

    loadNotifications(scope)
  }, [appData.notifications, loadNotifications, scope])

  const changeScope = (nextScope) => {
    setScope(nextScope)
    loadNotifications(nextScope)
  }

  const markRead = async (notification) => {
    await api.patch(`/notifications/${notification.id}/read`)
    await loadNotifications(scope)
    refresh?.()
  }

  const sendNotification = async (event) => {
    event.preventDefault()
    setSendError('')
    if (!sendForm.allUsers && sendForm.user_ids.length === 0) {
      setSendError('Please select at least one recipient or check All users.')
      return
    }
    setSending(true)
    try {
      await api.post('/notifications', {
        user_ids: sendForm.allUsers ? [] : sendForm.user_ids,
        title: sendForm.title.trim(),
        message: sendForm.message.trim(),
        type: 'admin_message',
      })
      setSendForm({ allUsers: true, user_ids: [], title: '', message: '' })
      setRecipientSearch('')
      setBranchFilter('')
      setDepartmentFilter('')
      setPositionFilter('')
      setShowComposer(false)
      await loadNotifications(scope)
      refresh?.()
    } catch (ex) {
      setSendError(ex.response?.data?.message || 'Could not send notification.')
    } finally {
      setSending(false)
    }
  }

  const toggleRecipient = (id) => {
    setSendForm((current) => {
      const exists = current.user_ids.includes(id)
      const nextIds = exists
        ? current.user_ids.filter((item) => item !== id)
        : [...current.user_ids, id]
      return {
        ...current,
        allUsers: false,
        user_ids: nextIds,
      }
    })
  }

  const filteredRecipients = recipients.filter((recipient) => {
    if (branchFilter && recipient.branchId !== branchFilter) return false
    if (departmentFilter && recipient.departmentId !== departmentFilter) return false
    if (positionFilter && recipient.positionName !== positionFilter) return false
    const q = recipientSearch.trim().toLowerCase()
    if (!q) return true
    return (
      String(recipient.name || '').toLowerCase().includes(q)
      || String(recipient.code || '').toLowerCase().includes(q)
    )
  })

  const selectFilteredRecipients = () => {
    const filteredIds = filteredRecipients.map((r) => r.id)
    setSendForm((current) => ({
      ...current,
      allUsers: false,
      user_ids: [...new Set([...current.user_ids, ...filteredIds])],
    }))
  }

  const unreadCount = notifications.filter((n) => !n.read_at).length
  const displayed = statusFilter === 'unread'
    ? notifications.filter((n) => !n.read_at)
    : notifications

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white px-3 py-2 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex shrink-0 items-center gap-2">
          <div className="inline-flex shrink-0 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
            <ScopeButton
              active={statusFilter === 'all'}
              icon={Bell}
              label={`All (${notifications.length})`}
              onClick={() => setStatusFilter('all')}
            />
            <ScopeButton
              active={statusFilter === 'unread'}
              icon={CheckCircle2}
              label={`Unread (${unreadCount})`}
              onClick={() => setStatusFilter('unread')}
            />
          </div>

          {canViewAll && (
            <div className="inline-flex shrink-0 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
              <ScopeButton active={scope === 'mine'} icon={Bell} label="Mine" onClick={() => changeScope('mine')} />
              <ScopeButton active={scope === 'all'} icon={Users} label="All Users" onClick={() => changeScope('all')} />
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => loadNotifications(scope)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCcw size={14} className={clsx(loading && 'animate-spin text-emerald-500')} />
            Refresh
          </button>
          {canViewAll && (
            <button
              type="button"
              onClick={() => { setSendError(''); setShowComposer(true) }}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Plus size={14} />
              Send Notification
            </button>
          )}
        </div>
      </div>

      {/* Popup Modal Card */}
      {canViewAll && showComposer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
          <form onSubmit={sendNotification} className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <Send size={15} />
                </span>
                <div>
                  <h4 className="text-sm font-bold text-slate-950 dark:text-white">Send Website Notification</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Send to one user or leave blank for all users.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowComposer(false)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3.5 p-5">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Recipients</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {sendForm.allUsers ? 'All users' : `${sendForm.user_ids.length} selected`}
                  </span>
                </div>
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <input
                        type="checkbox"
                        checked={sendForm.allUsers}
                        onChange={(e) => setSendForm((current) => ({
                          ...current,
                          allUsers: e.target.checked,
                          user_ids: e.target.checked ? [] : current.user_ids,
                        }))}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      All users
                    </label>
                    <div className="relative w-44">
                      <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={recipientSearch}
                        onChange={(e) => setRecipientSearch(e.target.value)}
                        placeholder="Search user..."
                        className="h-7 w-full rounded-md border border-slate-200 bg-white pl-7 pr-2 text-[11px] font-medium text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 border-b border-slate-100 bg-slate-50/40 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40">
                    <select
                      aria-label="Filter by branch"
                      value={branchFilter}
                      onChange={(e) => setBranchFilter(e.target.value)}
                      className="h-7 w-full rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="">All Branches</option>
                      {branchOptions.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    <select
                      aria-label="Filter by department"
                      value={departmentFilter}
                      onChange={(e) => setDepartmentFilter(e.target.value)}
                      className="h-7 w-full rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="">All Depts</option>
                      {departmentOptions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                    <select
                      aria-label="Filter by position"
                      value={positionFilter}
                      onChange={(e) => setPositionFilter(e.target.value)}
                      className="h-7 w-full rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="">All Positions</option>
                      {positionOptions.map((pos) => <option key={pos} value={pos}>{pos}</option>)}
                    </select>
                  </div>
                  {(branchFilter || departmentFilter || positionFilter || recipientSearch) && filteredRecipients.length > 0 && (
                    <div className="flex items-center justify-between border-b border-slate-100 bg-emerald-50/40 px-3 py-1.5 text-[11px] dark:border-slate-800 dark:bg-emerald-950/20">
                      <span className="font-medium text-slate-500">{filteredRecipients.length} matching user{filteredRecipients.length === 1 ? '' : 's'}</span>
                      <button
                        type="button"
                        onClick={selectFilteredRecipients}
                        className="font-bold text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        Select filtered
                      </button>
                    </div>
                  )}
                  <div className="max-h-36 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                    {filteredRecipients.length === 0 ? (
                      <p className="px-3 py-3 text-center text-xs text-slate-400">No matching users.</p>
                    ) : filteredRecipients.map((recipient) => {
                      const checked = !sendForm.allUsers && sendForm.user_ids.includes(recipient.id)
                      return (
                        <label
                          key={recipient.id}
                          className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs transition hover:bg-slate-50 dark:hover:bg-slate-900/60"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleRecipient(recipient.id)}
                              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <span className="truncate font-semibold text-slate-800 dark:text-slate-100">{recipient.name}</span>
                          </span>
                          {recipient.code && (
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                              {recipient.code}
                            </span>
                          )}
                        </label>
                      )
                    })}
                  </div>
                </div>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Title <span className="text-rose-500">*</span></span>
                <input
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  value={sendForm.title}
                  onChange={(event) => setSendForm((current) => ({ ...current, title: event.target.value }))}
                  placeholder="Notification title"
                  required
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Message <span className="text-rose-500">*</span></span>
                <textarea
                  className="min-h-24 w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  value={sendForm.message}
                  onChange={(event) => setSendForm((current) => ({ ...current, message: event.target.value }))}
                  placeholder="Write notification message..."
                  required
                />
              </label>
              {sendError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 dark:bg-rose-950/30 dark:text-rose-300">{sendError}</p>}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/40">
              <button
                type="button"
                onClick={() => setShowComposer(false)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                <Send size={14} />
                {sending ? 'Sending...' : 'Send Notification'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Notifications List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {displayed.length === 0 ? <EmptyState text={statusFilter === 'unread' ? 'No unread notifications.' : 'No notifications found.'} /> : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {displayed.map((item) => {
              const unread = !item.read_at
              return (
                <div
                  key={item.id}
                  className={clsx(
                    'flex flex-col gap-3 px-5 py-4 transition sm:flex-row sm:items-center sm:justify-between',
                    unread ? 'bg-emerald-50/30 dark:bg-emerald-950/10' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40',
                  )}
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className={clsx(
                      'mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl',
                      unread
                        ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                        : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500',
                    )}>
                      <Bell size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />}
                        <p className="text-sm font-bold text-slate-950 dark:text-white">{item.title}</p>
                        {scope === 'all' && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {notificationRecipient(item)}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{item.message}</p>
                      <p className="mt-1.5 text-[11px] font-semibold text-slate-400">
                        {formatRelativeTime(item.created_at)} · {titleCase(item.type)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 pl-12 sm:pl-0">
                    <StatusPill status={item.read_at ? 'Read' : 'Unread'} />
                    {unread && (
                      <button
                        type="button"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-900/60 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/30"
                        onClick={() => markRead(item)}
                      >
                        <CheckCircle2 size={13} />
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function notificationRecipient(item) {
  if (!item.user_id) return 'All users'
  const employee = item.user?.employee
  const name = employee
    ? [employee.first_name, employee.last_name].filter(Boolean).join(' ')
    : item.user?.name

  return name || `User #${item.user_id}`
}

function ScopeButton({ active, icon: Icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-bold transition',
        active ? 'bg-white text-emerald-700 shadow-sm dark:bg-slate-800 dark:text-emerald-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100',
      )}
    >
      <Icon size={14} />
      {label}
    </button>
  )
}
