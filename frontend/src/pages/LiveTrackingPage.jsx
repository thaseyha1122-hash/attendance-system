import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  History,
  MapPin,
  MapPinned,
  Navigation,
  Radio,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import { trackingService } from '../services/trackingService'
import TrackingMap from '../components/tracking/TrackingMap'

function todayDateString() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function formatTime(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatDateTime(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function formatDuration(startIso, endIso = null) {
  if (!startIso) return '—'
  const start = new Date(startIso).getTime()
  const end = endIso ? new Date(endIso).getTime() : Date.now()
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return '—'
  const totalMinutes = Math.floor((end - start) / 60000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

export default function LiveTrackingPage({ isLoaded, user }) {
  const [tab, setTab] = useState('live') // 'live' | 'history'

  return (
    <div className="space-y-4">
      {/* Header & Mode Switcher (Live Map | Location History) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/85 bg-white p-3.5 shadow-2xs sm:p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-400">
            <MapPinned size={19} />
          </div>
          <div>
            <h2 className="text-sm font-extrabold tracking-tight text-slate-950 sm:text-base dark:text-white">
              Live Employee GPS Tracking
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Real-time employee locations during active shifts and recorded route history.
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setTab('live')}
            className={clsx(
              'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition',
              tab === 'live'
                ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-900 dark:text-emerald-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
            )}
          >
            <Radio size={14} />
            Live Map
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={clsx(
              'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition',
              tab === 'history'
                ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-900 dark:text-emerald-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
            )}
          >
            <History size={14} />
            History
          </button>
        </div>
      </div>

      {tab === 'live' ? (
        <LiveMapDashboard isLoaded={isLoaded} user={user} />
      ) : (
        <LocationHistoryView isLoaded={isLoaded} user={user} />
      )}
    </div>
  )
}

function LiveMapDashboard({ isLoaded, user }) {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState({ total_working: 0, currently_tracking: 0, gps_offline: 0, total_today: 0 })
  const [employees, setEmployees] = useState([])

  const [search, setSearch] = useState('')
  const [listCollapsed, setListCollapsed] = useState(false)

  const [selectedId, setSelectedId] = useState(null)
  const [followSelected, setFollowSelected] = useState(true)
  const [showRoutes, setShowRoutes] = useState(true)

  const [historyDate, setHistoryDate] = useState(todayDateString)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyData, setHistoryData] = useState(null)

  const loadActive = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    else setRefreshing(true)
    try {
      const data = await trackingService.active({ include_routes: 1 })
      setSummary(data.summary || { total_working: 0, currently_tracking: 0, gps_offline: 0, total_today: 0 })
      setEmployees(data.employees || [])
      setError('')
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not load live tracking data.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadActive(false)
    const timer = window.setInterval(() => loadActive(true), 12000)
    return () => window.clearInterval(timer)
  }, [loadActive])

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = q
      ? employees.filter((emp) =>
          `${emp.name} ${emp.employee_code || ''} ${emp.department || ''} ${emp.position || ''}`
            .toLowerCase()
            .includes(q),
        )
      : employees

    return [...list].sort((a, b) => {
      const ta = a.last_updated_at ? new Date(a.last_updated_at).getTime() : 0
      const tb = b.last_updated_at ? new Date(b.last_updated_at).getTime() : 0
      return tb - ta
    })
  }, [employees, search])

  const selectedEmployee = useMemo(
    () => employees.find((emp) => emp.employee_id === selectedId) || null,
    [employees, selectedId],
  )

  const isTodayHistory = historyDate === todayDateString()

  useEffect(() => {
    if (!selectedId) {
      setHistoryData(null)
      return
    }
    setHistoryLoading(true)
    trackingService.history(selectedId, { date: historyDate })
      .then((data) => setHistoryData(data))
      .catch(() => setHistoryData(null))
      .finally(() => setHistoryLoading(false))
  }, [selectedId, historyDate, selectedEmployee?.last_updated_at])

  const mapMarkers = useMemo(() => {
    if (selectedEmployee) {
      if (!isTodayHistory && historyData?.last_location) {
        return [{
          ...selectedEmployee,
          id: selectedEmployee.employee_id,
          latitude: historyData.last_location.latitude,
          longitude: historyData.last_location.longitude,
          last_updated_at: historyData.last_location.recorded_at,
        }]
      }
      return [{ ...selectedEmployee, id: selectedEmployee.employee_id }]
    }
    return filteredEmployees.map((emp) => ({ ...emp, id: emp.employee_id }))
  }, [selectedEmployee, filteredEmployees, isTodayHistory, historyData])

  const mapRoutes = useMemo(() => {
    if (selectedEmployee) {
      const pts = isTodayHistory ? (selectedEmployee.route || []) : (historyData?.points || [])
      if (pts.length < 2) return []
      return [{
        id: `route-${selectedEmployee.employee_id}-${historyDate}`,
        selected: true,
        color: '#059669',
        points: pts,
      }]
    }
    return filteredEmployees
      .filter((emp) => emp.route?.length >= 2)
      .map((emp) => ({
        id: emp.employee_id,
        selected: false,
        color: '#3b82f6',
        points: emp.route,
      }))
  }, [selectedEmployee, filteredEmployees, isTodayHistory, historyData, historyDate])

  return (
    <div className="space-y-4">
      {/* Compact Summary */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <SummaryCard icon={Users} label="Working" value={summary.total_working} tone="emerald" />
        <SummaryCard icon={Radio} label="Tracking" value={summary.currently_tracking} tone="sky" />
        <SummaryCard icon={WifiOff} label="GPS Offline" value={summary.gps_offline} tone="amber" />
        <SummaryCard icon={Activity} label="Checked In" value={summary.total_today} tone="slate" />
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadActive(false)}
            className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* Map on Left | Employees on Right (Detail opens in centered modal card) */}
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        {/* Left: Interactive Map */}
        <div className="min-w-0 lg:order-1">
          <TrackingMap
            isLoaded={isLoaded}
            currentUser={user}
            markers={mapMarkers}
            routes={mapRoutes}
            selectedId={selectedEmployee?.employee_id || null}
            onSelectMarker={(m) => {
              if (m?.employee_id) {
                setSelectedId(m.employee_id)
                setHistoryDate(todayDateString())
              } else if (m === null) {
                setSelectedId(null)
              }
            }}
            onViewDetails={(m) => {
              if (m?.employee_id) {
                setSelectedId(m.employee_id)
                setHistoryDate(todayDateString())
              }
            }}
            followSelected={followSelected}
            onToggleFollow={() => setFollowSelected((v) => !v)}
            showRoutes={showRoutes}
            onToggleRoutes={() => setShowRoutes((v) => !v)}
            heightClass="h-[460px] sm:h-[580px] lg:h-[calc(100vh-250px)] lg:min-h-[640px]"
          />
        </div>

        {/* Right: Clean Employee List (Search only, no filter clutter) */}
        <section className="flex flex-col rounded-2xl border border-slate-200/85 bg-white shadow-2xs lg:order-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <MapPinned size={16} className="text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Employees ({filteredEmployees.length})
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => loadActive(true)}
                title="Refresh live locations"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 px-2 text-[11px] font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RefreshCw size={11} className={refreshing ? 'animate-spin' : ''} />
                Sync
              </button>
              <button
                type="button"
                onClick={() => setListCollapsed((v) => !v)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 lg:hidden dark:border-slate-700 dark:text-slate-300"
                aria-label="Toggle employee list"
              >
                {listCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </button>
            </div>
          </div>

          {!listCollapsed && (
            <>
              <div className="border-b border-slate-100 p-3 dark:border-slate-800">
                <div className="relative">
                  <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name or ID…"
                    className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="max-h-[420px] flex-1 divide-y divide-slate-100 overflow-y-auto lg:max-h-[calc(100vh-360px)] dark:divide-slate-800">
                {loading ? (
                  <div className="p-6 text-center text-xs font-semibold text-slate-400">Loading employees…</div>
                ) : filteredEmployees.length === 0 ? (
                  <div className="p-6 text-center text-xs font-semibold text-slate-400">No employees found.</div>
                ) : (
                  filteredEmployees.map((emp) => {
                    const selected = emp.employee_id === selectedId
                    return (
                      <button
                        key={emp.employee_id}
                        type="button"
                        onClick={() => {
                          setSelectedId(emp.employee_id)
                          setHistoryDate(todayDateString())
                        }}
                        className={clsx(
                          'flex w-full items-start gap-3 p-3.5 text-left transition',
                          selected
                            ? 'bg-emerald-50/80 ring-1 ring-inset ring-emerald-500/30 dark:bg-emerald-950/30'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40',
                        )}
                      >
                        <Avatar name={emp.name} url={emp.photo_url} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-bold text-slate-950 dark:text-white">{emp.name}</p>
                            <span className="shrink-0 text-[10px] font-bold text-slate-400">{emp.employee_code}</span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {emp.position || emp.department} · {emp.department}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <GpsStatusDot status={emp.gps_status} />
                            <span className="text-[10px] font-medium text-slate-400">
                              {formatTime(emp.last_updated_at)}
                            </span>
                          </div>
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            </>
          )}
        </section>

        {/* Centered Modern Employee Detail Popup Card */}
        {selectedEmployee && (
          <EmployeeDetailPanel
            employee={selectedEmployee}
            historyDate={historyDate}
            onChangeHistoryDate={setHistoryDate}
            historyLoading={historyLoading}
            historyData={historyData}
            onClose={() => setSelectedId(null)}
          />
        )}
      </div>
    </div>
  )
}

function LocationHistoryView({ isLoaded, user }) {
  const [employees, setEmployees] = useState([])
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [date, setDate] = useState(todayDateString)
  const [loading, setLoading] = useState(false)
  const [history, setHistory] = useState(null)

  useEffect(() => {
    trackingService.employees()
      .then((data) => {
        const list = data.employees || []
        setEmployees(list)
        if (list.length > 0) setSelectedEmployeeId(String(list[0].id))
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!selectedEmployeeId) return
    setLoading(true)
    trackingService.history(selectedEmployeeId, { date })
      .then((data) => setHistory(data))
      .catch(() => setHistory(null))
      .finally(() => setLoading(false))
  }, [selectedEmployeeId, date])

  const points = history?.points || []
  const markers = useMemo(() => {
    if (!history) return []
    const items = []
    if (history.first_location) {
      items.push({
        id: 'first',
        name: `${history.employee?.name || 'Start'} (First)`,
        photo_url: history.employee?.photo_url,
        employee_code: history.employee?.employee_code,
        department: history.employee?.department,
        attendance_status: 'working',
        gps_status: 'tracking',
        check_in_at: history.attendances?.[0]?.check_in_at,
        last_updated_at: history.first_location.recorded_at,
        latitude: history.first_location.latitude,
        longitude: history.first_location.longitude,
      })
    }
    if (history.last_location && points.length > 1) {
      items.push({
        id: 'last',
        name: `${history.employee?.name || 'End'} (Last)`,
        photo_url: history.employee?.photo_url,
        employee_code: history.employee?.employee_code,
        department: history.employee?.department,
        attendance_status: history.attendances?.[0]?.check_out_at ? 'checked_out' : 'working',
        gps_status: 'checked_out',
        check_in_at: history.attendances?.[0]?.check_in_at,
        last_updated_at: history.last_location.recorded_at,
        latitude: history.last_location.latitude,
        longitude: history.last_location.longitude,
      })
    }
    return items
  }, [history, points.length])

  const routes = useMemo(() => {
    if (points.length < 2) return []
    return [{ id: 'history-route', selected: true, color: '#059669', points }]
  }, [points])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200/85 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <label className="min-w-[220px] flex-1">
          <span className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">Employee</span>
          <select
            value={selectedEmployeeId}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.employee_code})
              </option>
            ))}
          </select>
        </label>
        <label className="w-48">
          <span className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">Date</span>
          <div className="relative">
            <Calendar size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <SummaryCard icon={MapPin} label="Points" value={points.length} tone="emerald" />
        <SummaryCard icon={Clock} label="First GPS" value={formatTime(history?.first_location?.recorded_at)} tone="sky" />
        <SummaryCard icon={Clock} label="Last GPS" value={formatTime(history?.last_location?.recorded_at)} tone="amber" />
        <SummaryCard
          icon={Navigation}
          label="Check-in / Out"
          value={history?.attendances?.[0] ? `${formatTime(history.attendances[0].check_in_at)} – ${formatTime(history.attendances[0].check_out_at)}` : '—'}
          tone="slate"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <TrackingMap
          isLoaded={isLoaded}
          currentUser={user}
          markers={markers}
          routes={routes}
          showRoutes
          heightClass="h-[440px] sm:h-[540px] lg:h-[600px]"
        />

        <div className="rounded-2xl border border-slate-200/85 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              GPS Timeline ({points.length})
            </p>
          </div>
          <div className="max-h-[410px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {loading ? (
              <div className="p-6 text-center text-xs font-semibold text-slate-400">Loading history…</div>
            ) : points.length === 0 ? (
              <div className="p-6 text-center text-xs font-semibold text-slate-400">No recorded GPS points for this date.</div>
            ) : (
              points.map((point, idx) => (
                <div key={point.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      #{idx + 1} · {formatDateTime(point.recorded_at)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {point.accuracy != null ? `±${Math.round(point.accuracy)}m` : 'GPS'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function EmployeeDetailPanel({
  employee,
  historyDate,
  onChangeHistoryDate,
  historyLoading,
  historyData,
  onClose,
}) {
  const points = historyData?.points || []
  const isToday = historyDate === todayDateString()
  const activePointsCount = isToday ? employee.points_count : points.length

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Clean Modern Profile Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3.5">
            <Avatar name={employee.name} url={employee.photo_url} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-base font-extrabold text-slate-950 dark:text-white">{employee.name}</h3>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {employee.employee_code}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {employee.position || 'Staff'} · {employee.department}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className={clsx(
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                  employee.attendance_status === 'working'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                )}>
                  <UserCheck size={11} />
                  {employee.attendance_status === 'working'
                    ? 'Working'
                    : employee.attendance_status === 'checked_out'
                      ? 'Checked Out'
                      : 'Not Checked In'}
                </span>
                <GpsStatusDot status={employee.gps_status} />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Close detail card"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <DetailSection title="Attendance & Shift" icon={Clock}>
              <DetailRow label="Check-in Time" value={formatDateTime(employee.check_in_at)} />
              <DetailRow
                label="Check-in Location"
                value={
                  employee.check_in_address
                  || (employee.check_in_latitude != null
                    ? `${employee.check_in_latitude.toFixed(5)}, ${employee.check_in_longitude.toFixed(5)}`
                    : '—')
                }
              />
              <DetailRow label="Working Duration" value={formatDuration(employee.check_in_at, employee.check_out_at)} />
              {employee.check_out_at && (
                <DetailRow label="Check-out Time" value={formatDateTime(employee.check_out_at)} />
              )}
            </DetailSection>

            <DetailSection title="Live GPS & Tracking" icon={Navigation}>
              <DetailRow
                label="Coordinates"
                value={employee.latitude != null ? `${employee.latitude.toFixed(5)}, ${employee.longitude.toFixed(5)}` : '—'}
              />
              <DetailRow label="Accuracy" value={employee.accuracy != null ? `±${Math.round(employee.accuracy)} m` : '—'} />
              <DetailRow label="Last Update" value={formatDateTime(employee.last_updated_at)} />
              <DetailRow label="Recorded Points" value={String(activePointsCount)} />
              {employee.latitude != null && employee.longitude != null && (
                <a
                  href={`https://maps.google.com/?q=${employee.latitude},${employee.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Open in Google Maps <ExternalLink size={11} />
                </a>
              )}
            </DetailSection>
          </div>

          {/* Location History */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/40">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <History size={15} className="text-emerald-600 dark:text-emerald-400" />
                Location History ({points.length})
              </div>
              <div className="relative">
                <Calendar size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="date"
                  value={historyDate}
                  onChange={(e) => onChangeHistoryDate(e.target.value)}
                  className="h-8 rounded-lg border border-slate-200 bg-white pl-7 pr-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
              </div>
            </div>

            <div className="max-h-48 divide-y divide-slate-200/70 overflow-y-auto rounded-xl border border-slate-200/70 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {historyLoading ? (
                <p className="p-4 text-center text-xs text-slate-400">Loading GPS points…</p>
              ) : points.length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-400">No recorded GPS points for {historyDate}.</p>
              ) : (
                points.map((pt, idx) => (
                  <div key={pt.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div>
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        #{idx + 1} · {formatDateTime(pt.recorded_at)}
                      </span>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {pt.latitude.toFixed(5)}, {pt.longitude.toFixed(5)}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {pt.accuracy != null ? `±${Math.round(pt.accuracy)}m` : 'GPS'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function DetailSection({ title, icon: Icon, children }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
        <Icon size={14} className="text-emerald-600 dark:text-emerald-400" />
        {title}
      </div>
      <div className="space-y-1.5 text-xs">{children}</div>
    </div>
  )
}

function DetailRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
      <span className="text-right text-[11px] font-semibold text-slate-900 dark:text-slate-100">{value}</span>
    </div>
  )
}

function SummaryCard({ icon: Icon, label, value, tone = 'emerald' }) {
  const tones = {
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400',
    sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
    slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  }

  return (
    <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200/85 bg-white p-3 shadow-2xs sm:gap-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-xl sm:h-10 sm:w-10', tones[tone])}>
        <Icon size={17} />
      </div>
      <div className="min-w-0">
        <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:text-[11px]">{label}</p>
        <p className="truncate text-base font-extrabold text-slate-950 sm:text-lg dark:text-white">{value}</p>
      </div>
    </div>
  )
}

function GpsStatusDot({ status }) {
  const map = {
    tracking: { dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400', label: 'Tracking Active' },
    offline: { dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400', label: 'GPS Offline' },
    checked_out: { dot: 'bg-slate-400', text: 'text-slate-500 dark:text-slate-400', label: 'Checked Out' },
  }
  const item = map[status] || map.offline

  return (
    <span className={clsx('inline-flex items-center gap-1.5 text-[11px] font-bold', item.text)}>
      <span className={clsx('h-2 w-2 rounded-full', item.dot)} />
      {item.label}
    </span>
  )
}

function Avatar({ name, url, size = 'md' }) {
  const dims = size === 'lg' ? 'h-12 w-12 text-sm' : 'h-9 w-9 text-xs'
  if (url) {
    return <img src={url} alt={name} className={clsx(dims, 'shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700')} />
  }
  const initials = String(name || 'E').split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
  return (
    <div className={clsx(dims, 'grid shrink-0 place-items-center rounded-full bg-emerald-100 font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300')}>
      {initials}
    </div>
  )
}
