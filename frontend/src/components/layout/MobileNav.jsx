import { useEffect } from 'react'
import clsx from 'clsx'
import { CalendarCheck, CheckCircle2, FileCheck2, Hand, Home, UserRound } from 'lucide-react'
import { canAccess } from '../../utils/format'

export default function MobileNav({ active, setActive, user, onAttendanceAction, todayAttendance, refreshTodayAttendance, hidden = false }) {
  const checkedIn = Boolean(todayAttendance?.check_in_at)
  const completed = Boolean(todayAttendance?.check_out_at)
  const centerLabel = completed ? 'Done' : checkedIn ? 'Check Out' : 'Check In'

  const fabClass = completed
    ? 'bg-slate-600'
    : checkedIn
      ? 'bg-amber-500'
      : 'bg-emerald-600'

  const fabLabelColor = completed
    ? 'text-slate-400'
    : checkedIn
      ? 'text-amber-400'
      : 'text-emerald-400'

  const isAttendanceActive = active === 'My Attendance Reports'

  useEffect(() => {
    const refreshOnFocus = () => {
      if (document.visibilityState === 'visible') {
        refreshTodayAttendance?.()
      }
    }
    window.addEventListener('focus', refreshOnFocus)
    document.addEventListener('visibilitychange', refreshOnFocus)

    return () => {
      window.removeEventListener('focus', refreshOnFocus)
      document.removeEventListener('visibilitychange', refreshOnFocus)
    }
  }, [refreshTodayAttendance])

  const handleCenterAction = async () => {
    let next = todayAttendance

    if (refreshTodayAttendance) {
      next = await refreshTodayAttendance()
    }

    const isCheckedIn = Boolean(next?.check_in_at)
    const isCompleted = Boolean(next?.check_out_at)
    if (isCompleted) return

    onAttendanceAction(isCheckedIn ? 'check-out' : 'check-in')
  }

  const leftItems = [
    {
      key: 'home',
      label: 'Home',
      icon: Home,
      isActive: active === 'Dashboard',
      show: canAccess(user, ['dashboard.admin', 'dashboard.employee']),
      onClick: () => setActive('Dashboard'),
    },
    {
      key: 'attendance',
      label: 'Attendance',
      icon: CalendarCheck,
      isActive: isAttendanceActive,
      show: canAccess(user, ['reports.attendance.view_own', 'attendance.view_own']),
      onClick: () => setActive('My Attendance Reports'),
    },
  ]

  const rightItems = [
    {
      key: 'requests',
      label: 'Requests',
      icon: FileCheck2,
      isActive: active === 'Permission Requests',
      show: canAccess(user, ['requests.view_all', 'requests.view_own', 'requests.create', 'requests.approve']),
      onClick: () => setActive('Permission Requests'),
    },
    {
      key: 'profile',
      label: 'Profile',
      icon: UserRound,
      isActive: active === 'Profile',
      show: canAccess(user, ['profile.update_own', 'profile.update_all', 'dashboard.admin', 'dashboard.employee']),
      onClick: () => setActive('Profile'),
    },
  ]

  return (
    <nav
      className={clsx(
        'pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 transition-all duration-300 ease-out lg:hidden',
        hidden && 'translate-y-[120%] opacity-0',
      )}
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      aria-label="Mobile navigation"
    >
      <div className={clsx(
        'mx-auto max-w-md rounded-3xl border border-slate-800/90 bg-[#0b1521]/95 shadow-xl shadow-slate-950/25 backdrop-blur-xl',
        hidden ? 'pointer-events-none' : 'pointer-events-auto',
      )}>
        <div className="grid grid-cols-5 items-end gap-0 px-2 py-1.5">
          <div className="col-span-2 grid grid-cols-2">
            {leftItems.map((item) => (
              <NavSlot key={item.key} item={item} />
            ))}
          </div>

          <div className="flex flex-col items-center justify-end pb-0.5">
            <button
              type="button"
              disabled={completed}
              onClick={handleCenterAction}
              className="flex flex-col items-center gap-1 disabled:opacity-65"
              aria-label={centerLabel}
            >
              <span
                className={clsx(
                  'grid h-13 w-13 -translate-y-3.5 place-items-center rounded-full text-white shadow-md ring-4 ring-[#0b1521] transition-transform duration-200 active:scale-95',
                  fabClass,
                )}
              >
                {completed ? <CheckCircle2 size={24} strokeWidth={2.1} /> : <Hand size={23} strokeWidth={1.8} />}
              </span>
              <span className={clsx('-mt-3 text-[10px] font-bold tracking-tight', fabLabelColor)}>
                {centerLabel}
              </span>
            </button>
          </div>

          <div className="col-span-2 grid grid-cols-2">
            {rightItems.map((item) => (
              <NavSlot key={item.key} item={item} />
            ))}
          </div>
        </div>
      </div>
    </nav>
  )
}

function NavSlot({ item }) {
  if (!item?.show) {
    return <div className="min-h-[52px]" aria-hidden />
  }

  return <NavItem item={item} onClick={item.onClick} />
}

function NavItem({ item, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative flex w-full flex-col items-center gap-1 rounded-2xl px-1 py-1.5 transition-all duration-150 active:scale-95"
    >
      <span
        className={clsx(
          'grid h-7 w-10 place-items-center rounded-xl transition-colors duration-150',
          item.isActive
            ? 'bg-white/10 text-emerald-400'
            : 'text-slate-400',
        )}
      >
        <item.icon size={19} strokeWidth={item.isActive ? 2.2 : 1.8} />
      </span>

      <span
        className={clsx(
          'text-[10px] font-semibold tracking-tight transition-colors duration-150',
          item.isActive ? 'text-white' : 'text-slate-400',
        )}
      >
        {item.label}
      </span>
    </button>
  )
}
