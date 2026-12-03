import { useState } from 'react'
import { OverlayViewF, OverlayView } from '@react-google-maps/api'
import clsx from 'clsx'

export function resolveGpsStyle(marker) {
  if (marker?.gps_status === 'tracking') {
    if (marker?.accuracy != null && Number(marker.accuracy) > 100) {
      return { dot: 'bg-amber-500', hex: '#f59e0b', label: 'GPS Signal Weak' }
    }
    return { dot: 'bg-emerald-500', hex: '#10b981', label: 'Tracking Active' }
  }
  if (marker?.gps_status === 'weak') {
    return { dot: 'bg-amber-500', hex: '#f59e0b', label: 'GPS Signal Weak' }
  }
  return { dot: 'bg-slate-400', hex: '#64748b', label: 'Offline' }
}

export function getInitials(name) {
  return String(name || 'E')
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'E'
}

/**
 * Reusable circular employee profile marker for Google Maps (OverlayViewF).
 */
export default function EmployeeMapMarker({
  employee,
  selected = false,
  onClick,
}) {
  const [imgError, setImgError] = useState(false)

  if (employee?.latitude == null || employee?.longitude == null) {
    return null
  }

  const gps = resolveGpsStyle(employee)
  const showPhoto = Boolean(employee.photo_url) && !imgError
  const initials = getInitials(employee.name)

  return (
    <OverlayViewF
      position={{ lat: employee.latitude, lng: employee.longitude }}
      mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
    >
      <div
        className="relative -translate-x-1/2 -translate-y-1/2 select-none"
        style={{ zIndex: selected ? 50 : 20 }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onClick?.(employee)
          }}
          title={`${employee.name} (${gps.label})`}
          className="group relative flex flex-col items-center focus:outline-none"
        >
          {selected && (
            <span className="pointer-events-none absolute -inset-1 rounded-full bg-emerald-400/35 animate-ping" />
          )}

          <div
            className={clsx(
              'relative overflow-hidden rounded-full bg-slate-100 transition-all duration-200 dark:bg-slate-800',
              selected
                ? 'h-[52px] w-[52px] border-[3px] border-emerald-500 shadow-xl ring-4 ring-emerald-500/25'
                : 'h-[44px] w-[44px] border-[3px] border-white shadow-lg group-hover:scale-105 dark:border-slate-900',
            )}
          >
            {showPhoto ? (
              <img
                src={employee.photo_url}
                alt={employee.name}
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
                draggable={false}
              />
            ) : (
              <div className="grid h-full w-full place-items-center bg-emerald-600 text-xs font-extrabold text-white">
                {initials}
              </div>
            )}
          </div>

          {/* Small GPS status indicator */}
          <span
            className={clsx(
              'absolute right-0 bottom-0 h-3.5 w-3.5 rounded-full border-2 border-white shadow-xs dark:border-slate-900',
              gps.dot,
              selected && 'bottom-5',
            )}
            title={gps.label}
          />

          {selected && (
            <span className="mt-1 whitespace-nowrap rounded-lg bg-slate-950/90 px-2 py-0.5 text-[11px] font-bold text-white shadow-md">
              {employee.name}
            </span>
          )}
        </button>
      </div>
    </OverlayViewF>
  )
}
