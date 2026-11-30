/* eslint-disable no-unused-vars, react-hooks/set-state-in-effect */
import { useCallback, useEffect, useState } from 'react'
import {
  Activity, BarChart3, Bell, BriefcaseBusiness, Building2, CalendarCheck,
  CheckCircle2, ChevronDown, Clock, FileCheck2, FileText, Home, KeyRound,
  MapPinned, Search, Settings, ShieldCheck, ShoppingBag, UserPlus, UserRound, Users, Wallet, X,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'
import {
  EmptyState, ErrorText, FormInput, FormTextarea,
  PanelHeader, SimpleModal, StatusPill, SubmitButton, Toggle,
} from '../components/shared/UI'
import { apiError, titleCase } from '../utils/format'

/* ─── IP Restrictions Tab ─────────────────────────────────────── */
function IpRestrictionsTab({ roles }) {
  const [ipData, setIpData] = useState([])
  const [selectedRoleId, setSelectedRoleId] = useState('')
  const [newIp, setNewIp] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const loadIpData = useCallback(async () => {
    const res = await api.get('/ip-restrictions')
    setIpData(res.data || [])
  }, [])

  useEffect(() => { loadIpData().catch(() => {}) }, [loadIpData])
  useEffect(() => {
    if (!selectedRoleId && roles.length) setSelectedRoleId(String(roles[0].id))
  }, [roles, selectedRoleId])

  const selectedRole = roles.find((r) => String(r.id) === selectedRoleId)
  const ipRole = ipData.find((r) => String(r.id) === selectedRoleId)
  const ipList = ipRole?.ip_addresses || []

  const addIp = async () => {
    if (!newIp.trim() || !selectedRoleId) return
    setSaving(true)
    setError('')
    try {
      await api.post('/ip-restrictions', { role_id: selectedRoleId, ip_address: newIp.trim(), label: newLabel.trim() || null })
      setNewIp('')
      setNewLabel('')
      await loadIpData()
    } catch (e) { setError(apiError(e)) } finally { setSaving(false) }
  }

  const removeIp = async (ipId) => {
    const ipEntry = ipList.find((entry) => entry.id === ipId)
    const label = ipEntry?.label ? `${ipEntry.label} (${ipEntry.ip_address})` : ipEntry?.ip_address || 'this IP restriction'
    if (!window.confirm(`Delete ${label}?`)) return
    try { await api.delete(`/ip-restrictions/${ipId}`); await loadIpData() }
    catch (e) { setError(apiError(e)) }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200/85 bg-slate-50/80 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
        <span className="font-bold text-slate-900 dark:text-white">IP Address Restrictions: </span>
        Leave a role without IP rules to allow attendance from anywhere, or add allowed office IPs / CIDR ranges below.
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Select Role</label>
          <select
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            value={selectedRoleId}
            onChange={(e) => setSelectedRoleId(e.target.value)}
          >
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <div className="mt-4 space-y-1.5">
            {roles.map((r) => {
              const count = ipData.find((d) => String(d.id) === String(r.id))?.ip_addresses?.length ?? 0
              return (
                <button key={r.id} onClick={() => setSelectedRoleId(String(r.id))}
                  className={clsx('flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition',
                    String(r.id) === selectedRoleId
                      ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-200'
                      : 'border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60',
                  )}>
                  <span className="font-semibold">{r.name}</span>
                  <span className={clsx('rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                    count > 0 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400')}>
                    {count > 0 ? `${count} IP${count > 1 ? 's' : ''}` : 'Open Access'}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {selectedRole && (
          <div className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{selectedRole.name}</h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {ipList.length === 0 ? 'No IPs configured — employees in this role can check in/out from anywhere.' : `Restricted to ${ipList.length} allowed IP address${ipList.length > 1 ? 'es' : ''}.`}
              </p>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {ipList.length === 0 ? (
                <div className="flex flex-col items-center py-8 text-center">
                  <MapPinned size={26} className="mb-2 text-slate-300 dark:text-slate-600" />
                  <p className="text-xs text-slate-400">No IPs added — open access from any network.</p>
                </div>
              ) : ipList.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="font-mono text-sm font-semibold text-slate-800 dark:text-slate-200">{entry.ip_address}</p>
                    {entry.label && <p className="text-xs text-slate-400">{entry.label}</p>}
                  </div>
                  <button onClick={() => removeIp(entry.id)} className="rounded-lg px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30">Remove</button>
                </div>
              ))}
            </div>
            {selectedRole.slug !== 'super_admin' && (
              <div className="border-t border-slate-100 p-4 dark:border-slate-800">
                <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">Add Allowed IP or Wi-Fi Range</p>
                <div className="grid gap-2">
                  <input type="text" className="h-10 w-full rounded-xl border border-slate-200 px-3 font-mono text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" placeholder="e.g. 192.168.110.0/24 or 192.168.110.127" value={newIp} onChange={(e) => setNewIp(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addIp()} />
                  <input type="text" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" placeholder="Label (e.g. Office Wi-Fi, Branch A)" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addIp()} />
                  <button disabled={!newIp.trim() || saving} onClick={addIp} className="h-10 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60">
                    {saving ? 'Adding…' : '+ Add IP / Range'}
                  </button>
                </div>
                {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/* ─── Permission modules — one module per sidebar menu item ──── */
const PERMISSION_MODULES = [
  {
    key: 'dashboard',
    label: 'Dashboard', desc: 'Main dashboard and overview statistics',
    Icon: Home, color: 'text-sky-600', iconBg: 'bg-sky-100 dark:bg-sky-950/50',
    rows: [
      { label: 'Admin Dashboard',    desc: 'View admin/manager dashboard',        view: 'dashboard.admin' },
      { label: 'Employee Dashboard', desc: 'View employee self-service dashboard', view: 'dashboard.employee' },
      { label: 'Daily Activity Flow', desc: 'Show or hide outdoor sale activity flow on dashboard', view: 'dashboard.activity_flow' },
    ],
  },
  {
    key: 'attendance',
    label: 'Attendance', desc: 'Check in/out and view attendance records',
    Icon: Clock, color: 'text-emerald-600', iconBg: 'bg-emerald-100 dark:bg-emerald-950/50',
    rows: [
      { label: 'View All Attendance', desc: 'View attendance for all employees', view:   'attendance.view_all' },
      { label: 'Check In',            desc: 'Check in (office or outdoor)',       create: 'attendance.check_in' },
      { label: 'Check Out',           desc: 'Check out (office or outdoor)',      update: 'attendance.check_out' },
      { label: 'Edit Attendance',     desc: 'Edit existing attendance records',   update: 'attendance.edit' },
    ],
  },
  {
    key: 'attendance_reports',
    label: 'Attendance Reports', desc: 'View and export attendance report pages',
    Icon: CalendarCheck, color: 'text-cyan-600', iconBg: 'bg-cyan-100 dark:bg-cyan-950/50',
    rows: [
      { label: 'My Attendance Reports',  desc: 'Show personal attendance report page',          view:   ['reports.attendance.view_own', 'attendance.view_own'] },
      { label: 'All Attendance Reports', desc: 'Show attendance reports for all employees',     view:   'reports.attendance.view_all' },
    ],
  },
  {
    key: 'employee_monthly_report',
    label: 'Employee Monthly Report', desc: 'Monthly attendance summary per employee — menu, filters, export and print',
    Icon: BarChart3, color: 'text-teal-600', iconBg: 'bg-teal-100 dark:bg-teal-950/50',
    rows: [
      { label: 'View All Employees', desc: 'Reports menu — pick any employee and month', view: 'employee_report.view_all' },
      { label: 'View Own Report',    desc: 'Reports menu — own report only (employee locked)', view: 'employee_report.view_own' },
      { label: 'Export & Print',     desc: 'Export Excel and print/PDF after loading report', update: 'employee_report.export' },
    ],
  },
  {
    key: 'visits',
    label: 'Customer Visits', desc: 'Record and track customer visits',
    Icon: ShoppingBag, color: 'text-rose-600', iconBg: 'bg-rose-100 dark:bg-rose-950/50',
    rows: [
      { label: 'View Visits',   desc: 'View all customer visit records',         view:   'visits.view' },
      { label: 'Add Visit',     desc: 'Log a new customer visit',               create: 'visits.create' },
      { label: 'Edit Visit',    desc: 'Edit an existing customer visit',         update: 'visits.update' },
      { label: 'Manage Visits', desc: 'Full management of all customer visits',  update: 'visits.manage' },
    ],
  },
  {
    key: 'reports',
    label: 'Daily Reports', desc: 'Submit and view daily activity reports',
    Icon: FileText, color: 'text-blue-600', iconBg: 'bg-blue-100 dark:bg-blue-950/50',
    rows: [
      { label: 'View Own Reports', desc: 'View personal submitted reports', view:   'reports.view_own' },
      { label: 'View All Reports', desc: 'View all submitted reports',      view:   'reports.view_all' },
      { label: 'Submit Report',    desc: 'Submit a daily report',           create: 'reports.create' },
      { label: 'Export Reports',   desc: 'Export reports to file',          update: 'reports.export' },
    ],
  },
  {
    key: 'gps',
    label: 'Route Map', desc: 'GPS tracking and live route map',
    Icon: MapPinned, color: 'text-amber-600', iconBg: 'bg-amber-100 dark:bg-amber-950/50',
    rows: [
      { label: 'View GPS Tracking',  desc: 'Access the GPS tracking page',       view:   'gps.view' },
      { label: 'Live Locations',     desc: 'See live employee locations',         view:   'gps.live' },
      { label: 'Route History',      desc: 'View historical route data',          view:   'gps.history' },
      { label: 'Track Own Location', desc: 'Send current location from device',   create: 'gps.track' },
    ],
  },
  {
    key: 'permission_requests',
    label: 'Permission Requests', desc: 'Leave, late arrival, and attendance permission requests',
    Icon: FileCheck2, color: 'text-fuchsia-600', iconBg: 'bg-fuchsia-100 dark:bg-fuchsia-950/50',
    rows: [
      { label: 'View All Requests', desc: 'View and manage every employee request (admin/HR)', view:   'requests.view_all' },
      { label: 'View Own Requests', desc: 'View only personal submitted requests',             view:   'requests.view_own' },
      { label: 'Submit Request',    desc: 'Create a new permission request',                   create: 'requests.create' },
      { label: 'Approve / Reject',  desc: 'Approve or reject pending requests',                update: 'requests.approve' },
    ],
  },
  {
    key: 'profile',
    label: 'Profile', desc: 'View and update personal profile',
    Icon: UserRound, color: 'text-indigo-600', iconBg: 'bg-indigo-100 dark:bg-indigo-950/50',
    rows: [
      { label: 'Update Own Profile',  desc: 'Edit own profile from the Profile page', update: 'profile.update_own' },
      { label: 'Update All Profiles', desc: 'Edit profile fields for any employee',   update: 'profile.update_all' },
    ],
  },
  {
    key: 'notifications',
    label: 'Notifications', desc: 'Receive and manage system notifications',
    Icon: Bell, color: 'text-orange-600', iconBg: 'bg-orange-100 dark:bg-orange-950/50',
    rows: [
      { label: 'View Notifications',   desc: 'Receive system notifications',  view:   'notifications.view' },
      { label: 'Manage Notifications', desc: 'Manage and dismiss all alerts', update: 'notifications.manage' },
    ],
  },
  {
    key: 'employees',
    label: 'Employees', desc: 'View and manage employee records',
    Icon: Users, color: 'text-violet-600', iconBg: 'bg-violet-100 dark:bg-violet-950/50',
    rows: [
      { label: 'View Employees',  desc: 'Show Employees menu and employee list', view:   'employees.view' },
      { label: 'Add Employee',    desc: 'Show "Add Employee" button',            create: 'employees.create' },
      { label: 'Edit Employee',   desc: 'Show "Edit" button per row',            update: 'employees.update' },
      { label: 'Delete Employee', desc: 'Show "Delete" button per row',          delete: 'employees.delete' },
    ],
  },
  {
    key: 'departments',
    label: 'Departments', desc: 'Manage company departments',
    Icon: Building2, color: 'text-teal-600', iconBg: 'bg-teal-100 dark:bg-teal-950/50',
    rows: [
      { label: 'View Departments',   desc: 'View department list',                view:   'departments.view' },
      { label: 'Manage Departments', desc: 'Create, edit and delete departments', update: 'departments.manage' },
    ],
  },
  {
    key: 'positions',
    label: 'Positions', desc: 'Manage job positions',
    Icon: BriefcaseBusiness, color: 'text-cyan-600', iconBg: 'bg-cyan-100 dark:bg-cyan-950/50',
    rows: [
      { label: 'View Positions',   desc: 'View position list',                view:   'positions.view' },
      { label: 'Manage Positions', desc: 'Create, edit and delete positions', update: 'positions.manage' },
    ],
  },
  {
    key: 'outdoor_sales',
    label: 'Outdoor Sales', desc: 'Monitor the outdoor sales team',
    Icon: Activity, color: 'text-pink-600', iconBg: 'bg-pink-100 dark:bg-pink-950/50',
    rows: [
      { label: 'View Sales',   desc: 'View outdoor sales team and data',        view:   'sales.view' },
      { label: 'Manage Sales', desc: 'Edit and manage all customer visits',     update: 'sales.manage' },
    ],
  },
  {
    key: 'payroll',
    label: 'Payroll Management', desc: 'Salary setup, monthly payroll, approvals and payslips',
    Icon: Wallet, color: 'text-emerald-600', iconBg: 'bg-emerald-100 dark:bg-emerald-950/50',
    rows: [
      { label: 'View All Payroll', desc: 'View payroll for all employees', view: 'payroll.view_all' },
      { label: 'View Own Payslips', desc: 'View own salary slips only', view: 'payroll.view_own' },
      { label: 'Generate Payroll', desc: 'Generate monthly payroll', create: 'payroll.create' },
      { label: 'Update Payroll', desc: 'Edit salary setup and payroll records', update: 'payroll.update' },
      { label: 'Approve Payroll', desc: 'Approve pending payroll', update: 'payroll.approve' },
      { label: 'Mark Payroll Paid', desc: 'Mark approved payroll as paid', update: 'payroll.pay' },
      { label: 'Export Payroll', desc: 'Download payslips and reports', update: 'payroll.export' },
    ],
  },
  {
    key: 'roles',
    label: 'Roles & Permissions', desc: 'Manage roles and assign permissions',
    Icon: ShieldCheck, color: 'text-slate-600', iconBg: 'bg-slate-100 dark:bg-slate-800',
    rows: [
      { label: 'Manage Roles',       desc: 'Create and update roles',     update: 'roles.manage' },
      { label: 'Manage Permissions', desc: 'Assign permissions to roles', update: 'permissions.manage' },
    ],
  },
  {
    key: 'settings',
    label: 'Settings', desc: 'System settings, security and API keys',
    Icon: Settings, color: 'text-gray-600', iconBg: 'bg-gray-100 dark:bg-gray-800',
    rows: [
      { label: 'View Settings',    desc: 'Access the settings page',          view:   'settings.view' },
      { label: 'Security Settings', desc: 'Configure security options',       update: 'settings.security' },
      { label: 'API Keys',         desc: 'Manage API keys and integrations',  update: 'settings.api' },
      { label: 'Manage Settings',  desc: 'Full system settings management',   update: 'settings.manage' },
      { label: 'Manage Schedules', desc: 'Configure work schedules',          update: 'settings.schedules' },
    ],
  },
]

const CRUD_COLS = [
  { key: 'view',   label: 'View',   color: 'text-sky-600',     activeBg: 'bg-sky-100 dark:bg-sky-950/40' },
  { key: 'create', label: 'Create', color: 'text-emerald-600', activeBg: 'bg-emerald-100 dark:bg-emerald-950/40' },
  { key: 'update', label: 'Update', color: 'text-amber-600',   activeBg: 'bg-amber-100 dark:bg-amber-950/40' },
  { key: 'delete', label: 'Delete', color: 'text-rose-600',    activeBg: 'bg-rose-100 dark:bg-rose-950/40' },
]

/* ─── Main page ───────────────────────────────────────────────── */
export default function UsersRolesPage({ initialTab = 'assign' }) {
  const [activeTab, setActiveTab] = useState(initialTab)
  const [roles, setRoles] = useState([])
  const [permissions, setPermissions] = useState({})
  const [permissionRows, setPermissionRows] = useState([])
  const [editing, setEditing] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: '', slug: '', description: '', permission_ids: [] })
  const [editingPermission, setEditingPermission] = useState(null)
  const [showPermissionForm, setShowPermissionForm] = useState(false)
  const [permissionForm, setPermissionForm] = useState({ name: '', slug: '', group: 'system' })
  const [assignRoleId, setAssignRoleId] = useState('')
  const [assignPermissionIds, setAssignPermissionIds] = useState([])
  const [permissionSearch, setPermissionSearch] = useState('')
  const [rolePermMap, setRolePermMap] = useState({})
  const [collapsedGroups, setCollapsedGroups] = useState(() => new Set(PERMISSION_MODULES.map((module) => module.key)))
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setActiveTab(initialTab)
  }, [initialTab])

  const loadRoles = useCallback(async () => {
    const [roleRes, permRes, permListRes] = await Promise.all([
      api.get('/roles'),
      api.get('/roles/permissions'),
      api.get('/permissions'),
    ])
    const nextRoles = roleRes.data || []
    setRoles(nextRoles)
    setPermissions(permRes.data || {})
    setPermissionRows(permListRes.data || [])
    const map = {}
    nextRoles.forEach((role) => { map[role.id] = new Set((role.permissions || []).map((p) => p.id)) })
    setRolePermMap(map)
    const defaultAssignRole = nextRoles.find((role) => role.slug !== 'super_admin') || nextRoles[0]
    setAssignRoleId((current) => current || defaultAssignRole?.id || '')
    if (!assignRoleId && defaultAssignRole) {
      setAssignPermissionIds((defaultAssignRole.permissions || []).map((p) => p.id))
    }
    setLoading(false)
  }, [assignRoleId])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadRoles().catch(() => {
        setError('Cannot load roles. Login as Super Admin and check API server.')
        setLoading(false)
      })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadRoles])

  const resetForm = () => {
    setEditing(null)
    setShowForm(false)
    setForm({ name: '', slug: '', description: '', permission_ids: [] })
  }

  const openCreate = () => {
    setEditing(null)
    setForm({ name: '', slug: '', description: '', permission_ids: [] })
    setShowForm(true)
  }

  const editRole = (role) => {
    setEditing(role)
    setForm({
      name: role.name || '',
      slug: role.slug || '',
      description: role.description || '',
      permission_ids: (role.permissions || []).map((p) => p.id),
    })
    setShowForm(true)
  }

  const togglePermission = (id) => {
    setForm((cur) => ({
      ...cur,
      permission_ids: cur.permission_ids.includes(id)
        ? cur.permission_ids.filter((x) => x !== id)
        : [...cur.permission_ids, id],
    }))
  }

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (editing) await api.put(`/roles/${editing.id}`, form)
      else await api.post('/roles', form)
      resetForm()
      await loadRoles()
    } catch (ex) { setError(apiError(ex)) } finally { setSaving(false) }
  }

  const deleteRole = async (role) => {
    if (!confirm(`Delete role ${role.name}?`)) return
    await api.delete(`/roles/${role.id}`)
    await loadRoles()
  }

  const openPermissionCreate = () => {
    setEditingPermission(null)
    setPermissionForm({ name: '', slug: '', group: 'system' })
    setShowPermissionForm(true)
  }

  const editPermission = (p) => {
    setEditingPermission(p)
    setPermissionForm({ name: p.name || '', slug: p.slug || '', group: p.group || 'system' })
    setShowPermissionForm(true)
  }

  const submitPermission = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (editingPermission) await api.put(`/permissions/${editingPermission.id}`, permissionForm)
      else await api.post('/permissions', permissionForm)
      setShowPermissionForm(false)
      setEditingPermission(null)
      setPermissionForm({ name: '', slug: '', group: 'system' })
      await loadRoles()
    } catch (ex) { setError(apiError(ex)) } finally { setSaving(false) }
  }

  const deletePermission = async (p) => {
    if (!confirm(`Delete permission ${p.name}?`)) return
    await api.delete(`/permissions/${p.id}`)
    await loadRoles()
  }

  const selectAssignRole = (roleId) => {
    const role = roles.find((r) => String(r.id) === String(roleId))
    setAssignRoleId(roleId)
    setAssignPermissionIds((role?.permissions || []).map((p) => p.id))
  }

  const toggleRolePermission = (roleId, permId) => {
    setRolePermMap((prev) => {
      const cur = new Set(prev[roleId] || [])
      if (cur.has(permId)) cur.delete(permId)
      else cur.add(permId)
      return { ...prev, [roleId]: cur }
    })
  }

  const toggleGroup = (group) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(group)) next.delete(group)
      else next.add(group)
      return next
    })
  }

  return (
    <>
      {/* Compact Tab bar */}
      <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-1.5 dark:border-slate-800 dark:bg-slate-950/50">
        {[
          ['assign', 'Set Permissions', CheckCircle2],
          ['roles', 'Roles', ShieldCheck],
          ['permissions', 'Permissions', KeyRound],
          ['ip', 'IP Access', MapPinned],
        ].map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            className={clsx(
              'inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition',
              activeTab === key
                ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-emerald-400 dark:ring-slate-700'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900/60 dark:hover:text-white',
            )}
            onClick={() => setActiveTab(key)}
          >
            <Icon size={14} className={activeTab === key ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'} />
            {label}
          </button>
        ))}
      </div>

      {/* ── Roles tab ── */}
      {activeTab === 'roles' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <PanelHeader title="Role List" subtitle="Create roles and assign permissions." actionLabel="Add Role" onAction={openCreate} />
          {loading ? <EmptyState text="Loading roles..." /> : roles.length === 0 ? <EmptyState text="No roles found yet." /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                  <tr>{['Role', 'Slug', 'Permissions', 'Description', 'Actions'].map((h) => <th key={h} className="px-5 py-3">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {roles.map((role) => (
                    <tr key={role.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                      <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">{role.name}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500">{role.slug}</td>
                      <td className="px-5 py-3.5">
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                          {role.permissions_count ?? role.permissions?.length ?? 0}
                        </span>
                      </td>
                      <td className="max-w-xs px-5 py-3.5 text-xs text-slate-500 dark:text-slate-400">{role.description || '—'}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <button type="button" className="text-xs font-bold text-emerald-600 hover:underline dark:text-emerald-400" onClick={() => editRole(role)}>Edit</button>
                          <button type="button" className="text-xs font-bold text-rose-600 hover:underline disabled:cursor-not-allowed disabled:opacity-40 dark:text-rose-400" disabled={['super_admin', 'admin'].includes(role.slug)} onClick={() => deleteRole(role)}>Delete</button>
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

      {/* ── Permissions tab ── */}
      {activeTab === 'permissions' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <PanelHeader title="Permission List" subtitle="Create, edit, and delete permissions." actionLabel="Add Permission" onAction={openPermissionCreate} />
          {permissionRows.length === 0 ? <EmptyState text="No permissions found." /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                  <tr>{['Permission', 'Slug', 'Group', 'Actions'].map((h) => <th key={h} className="px-5 py-3">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {permissionRows.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                      <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">{p.name}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500">{p.slug}</td>
                      <td className="px-5 py-3.5 text-xs font-semibold capitalize text-slate-600 dark:text-slate-300">{p.group}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <button type="button" className="text-xs font-bold text-emerald-600 hover:underline dark:text-emerald-400" onClick={() => editPermission(p)}>Edit</button>
                          <button type="button" className="text-xs font-bold text-rose-600 hover:underline dark:text-rose-400" onClick={() => deletePermission(p)}>Delete</button>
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

      {/* ── Assign / Set Permissions tab ── */}
      {activeTab === 'assign' && (() => {
        const selectedRole = roles.find((r) => String(r.id) === String(assignRoleId))
        const selectedPerms = rolePermMap[assignRoleId] || new Set()

        const slugToId = (slug) => permissionRows.find((p) => p.slug === slug)?.id
        const slugsFor = (value) => Array.isArray(value) ? value : [value].filter(Boolean)
        const idsFor = (value) => [...new Set(slugsFor(value).map(slugToId).filter((id) => id != null))]
        const isOn = (value) => idsFor(value).some((id) => selectedPerms.has(id))
        const toggleSlug = (value) => {
          const ids = idsFor(value)
          const shouldTurnOff = ids.some((id) => selectedPerms.has(id))
          setRolePermMap((prev) => {
            const cur = new Set(prev[assignRoleId] || [])
            ids.forEach((id) => {
              if (shouldTurnOff) cur.delete(id)
              else cur.add(id)
            })
            return { ...prev, [assignRoleId]: cur }
          })
        }
        const moduleIds = (mod) => [...new Set(mod.rows.flatMap((row) => (
          CRUD_COLS.flatMap((col) => idsFor(row[col.key]))
        )))]

        const toggleModuleAll = (mod) => {
          const ids = moduleIds(mod)
          const allOn = ids.length > 0 && ids.every((id) => selectedPerms.has(id))
          setRolePermMap((prev) => {
            const cur = new Set(prev[assignRoleId] || [])
            ids.forEach((id) => {
              if (allOn) cur.delete(id)
              else cur.add(id)
            })
            return { ...prev, [assignRoleId]: cur }
          })
        }

        const originalPerms = new Set((roles.find((r) => String(r.id) === String(assignRoleId))?.permissions || []).map((p) => p.id))
        const hasChanges = selectedPerms.size !== originalPerms.size || [...selectedPerms].some((id) => !originalPerms.has(id))

        const resetPermissions = () => {
          const original = roles.find((r) => String(r.id) === String(assignRoleId))
          if (!original) return
          setRolePermMap((prev) => ({ ...prev, [assignRoleId]: new Set((original.permissions || []).map((p) => p.id)) }))
        }

        const searchText = permissionSearch.trim().toLowerCase()
        const visibleModules = PERMISSION_MODULES.map((mod) => {
          const moduleMatches = mod.label.toLowerCase().includes(searchText) || mod.desc.toLowerCase().includes(searchText)
          const rows = !searchText
            ? mod.rows
            : mod.rows.filter((row) => (
                moduleMatches
                || row.label.toLowerCase().includes(searchText)
                || row.desc.toLowerCase().includes(searchText)
                || CRUD_COLS.some((col) => String(row[col.key] || '').toLowerCase().includes(searchText))
              ))

          return { ...mod, rows }
        }).filter((mod) => mod.rows.length > 0)
        const availablePermissionIds = [...new Set(PERMISSION_MODULES.flatMap(moduleIds))]
        const enabledPermissionCount = availablePermissionIds.filter((id) => selectedPerms.has(id)).length

        const saveSelectedRole = async () => {
          if (!selectedRole || selectedRole.slug === 'super_admin') return
          setSaving(true)
          setError('')
          try {
            await api.put(`/roles/${selectedRole.id}`, {
              name: selectedRole.name,
              slug: selectedRole.slug,
              description: selectedRole.description || '',
              permission_ids: [...selectedPerms],
            })
            await loadRoles()
          } catch (ex) { setError(apiError(ex)) } finally { setSaving(false) }
        }

        return (
          <div className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Role</label>
                  <select
                    className="h-10 min-w-[200px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    value={assignRoleId}
                    onChange={(e) => selectAssignRole(e.target.value)}
                  >
                    {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                  </select>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                  {enabledPermissionCount} / {availablePermissionIds.length} enabled
                </span>
              </div>

              <div className="flex flex-1 flex-wrap items-center justify-end gap-2.5">
                <label className="relative min-w-[220px] flex-1 sm:max-w-xs">
                  <span className="sr-only">Search permission</span>
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    placeholder="Search permission…"
                    value={permissionSearch}
                    onChange={(e) => setPermissionSearch(e.target.value)}
                  />
                </label>
                <button type="button" onClick={openCreate} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                  <UserPlus size={14} /> Add Role
                </button>
                <button
                  type="button"
                  disabled={!hasChanges || saving || selectedRole?.slug === 'super_admin'}
                  onClick={saveSelectedRole}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 size={14} />
                  {saving ? 'Saving…' : 'Save Permissions'}
                </button>
              </div>
            </div>

            {!selectedRole ? (
              <EmptyState text="Select a role to manage permissions." />
            ) : (
              <>
                {selectedRole.slug === 'super_admin' && (
                  <div className="border-b border-emerald-200/70 bg-emerald-50/70 px-5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300">
                    Super Admin has unrestricted access. Permission switches are shown for reference.
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px] text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                      <tr>
                        <th className="w-[28%] px-5 py-3">Module / Permission</th>
                        <th className="w-[32%] px-5 py-3">Description</th>
                        {CRUD_COLS.map((col) => <th key={col.key} className="w-[10%] px-4 py-3 text-center">{col.label}</th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {visibleModules.map((mod) => {
                        const modIds = moduleIds(mod)
                        const allOn = modIds.length > 0 && modIds.every((id) => selectedPerms.has(id))
                        return [
                          <tr key={`h-${mod.key}`} className="bg-slate-50/70 dark:bg-slate-950/40">
                            <td colSpan={6} className="px-5 py-2.5">
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5">
                                  <span className={clsx('grid h-7 w-7 place-items-center rounded-lg', mod.iconBg)}>
                                    <mod.Icon size={15} className={mod.color} />
                                  </span>
                                  <span className="text-xs font-extrabold uppercase tracking-wide text-slate-800 dark:text-slate-100">{mod.label}</span>
                                </div>
                                {selectedRole.slug !== 'super_admin' && modIds.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => toggleModuleAll(mod)}
                                    className="text-[11px] font-bold text-emerald-600 hover:underline dark:text-emerald-400"
                                  >
                                    {allOn ? 'Clear all' : 'Allow all'}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>,
                          ...mod.rows.map((row, ri) => (
                            <tr key={`r-${mod.key}-${ri}`} className="bg-white hover:bg-slate-50/60 dark:bg-slate-900 dark:hover:bg-slate-800/40">
                              <td className="px-5 py-3 pl-12 text-sm font-semibold text-slate-800 dark:text-slate-100">{row.label}</td>
                              <td className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400">{row.desc}</td>
                              {CRUD_COLS.map((col) => {
                                const slug = row[col.key]
                                const canToggle = Boolean(slug) && selectedRole.slug !== 'super_admin'
                                return (
                                  <td key={col.key} className="px-4 py-3 text-center">
                                    {slug ? (
                                      <Toggle checked={isOn(slug)} disabled={!canToggle} onChange={() => toggleSlug(slug)} />
                                    ) : (
                                      <span className="text-xs text-slate-300 dark:text-slate-700">—</span>
                                    )}
                                  </td>
                                )
                              })}
                            </tr>
                          )),
                        ]
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-950">
                  <div className="flex items-center gap-5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-2"><Toggle checked onChange={() => {}} /> ON = Allowed</span>
                    <span className="flex items-center gap-2"><Toggle checked={false} onChange={() => {}} /> OFF = Denied</span>
                    {hasChanges && <span className="text-amber-600 dark:text-amber-400">Unsaved changes</span>}
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={resetPermissions} className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <X size={16} /> Reset All
                    </button>
                    <button
                      onClick={saveSelectedRole}
                      disabled={saving || !hasChanges || selectedRole.slug === 'super_admin'}
                      className={clsx('inline-flex h-11 items-center gap-2 rounded-lg px-6 text-sm font-bold text-white shadow-sm transition disabled:opacity-60',
                        hasChanges ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-400 dark:bg-slate-600')}
                    >
                      <CheckCircle2 size={16} />
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </div>
                {error && <div className="border-t border-slate-200 p-4 dark:border-slate-800"><ErrorText text={error} /></div>}
              </>
            )}
          </div>
        )
      })()}

      {activeTab === 'ip' && <IpRestrictionsTab roles={roles} />}

      {/* Add / Edit Role modal */}
      {showForm && (
        <SimpleModal title={editing ? 'Edit Role' : 'Add Role'} subtitle="Select permissions for this role." onClose={resetForm}>
          <form className="grid gap-3" onSubmit={submit}>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormInput label="Role Name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
              <FormInput label="Role Slug" value={form.slug} onChange={(v) => setForm({ ...form, slug: v })} required={Boolean(editing)} />
            </div>
            <FormTextarea label="Description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <p className="mb-3 text-sm font-bold">Permissions</p>
              <div className="max-h-80 space-y-4 overflow-y-auto pr-1">
                {Object.entries(permissions).map(([group, items]) => (
                  <div key={group}>
                    <p className="mb-2 text-xs font-bold uppercase text-slate-500">{group}</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {items.map((p) => (
                        <label key={p.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
                          <input type="checkbox" checked={form.permission_ids.includes(p.id)} onChange={() => togglePermission(p.id)} />
                          <span>{p.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {error && <ErrorText text={error} />}
            <SubmitButton saving={saving} label={editing ? 'Update Role' : 'Save Role'} />
          </form>
        </SimpleModal>
      )}

      {/* Add / Edit Permission modal */}
      {showPermissionForm && (
        <SimpleModal title={editingPermission ? 'Edit Permission' : 'Add Permission'} subtitle="Permissions control what each role can access." onClose={() => setShowPermissionForm(false)}>
          <form className="grid gap-3" onSubmit={submitPermission}>
            <FormInput label="Permission Name" value={permissionForm.name} onChange={(v) => setPermissionForm({ ...permissionForm, name: v })} required />
            <FormInput label="Permission Slug" value={permissionForm.slug} onChange={(v) => setPermissionForm({ ...permissionForm, slug: v })} required={Boolean(editingPermission)} />
            <FormInput label="Group" value={permissionForm.group} onChange={(v) => setPermissionForm({ ...permissionForm, group: v })} required />
            {error && <ErrorText text={error} />}
            <SubmitButton saving={saving} label={editingPermission ? 'Update Permission' : 'Save Permission'} />
          </form>
        </SimpleModal>
      )}
    </>
  )
}
