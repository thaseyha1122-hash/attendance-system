import { useEffect, useMemo, useRef, useState } from 'react'
import { GoogleMap, InfoWindow, Marker, Polyline } from '@react-google-maps/api'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Crosshair, Expand, Eye, EyeOff, Focus, Layers, LocateFixed, Maximize2, Minimize2, Minus, Plus, RotateCcw, Route } from 'lucide-react'
import clsx from 'clsx'
import EmployeeMapMarker, { getInitials, resolveGpsStyle } from './EmployeeMapMarker'

const DEFAULT_CENTER = { lat: 11.5564, lng: 104.9282 } // Phnom Penh default

function formatTime(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export default function TrackingMap({
  isLoaded = false,
  currentUser = null,
  markers = [],
  routes = [],
  selectedId = null,
  onSelectMarker,
  onViewDetails,
  followSelected = false,
  onToggleFollow,
  showRoutes = true,
  onToggleRoutes,
  heightClass = 'h-[520px]',
}) {
  const hasGoogleKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim()) && isLoaded
  const wrapperRef = useRef(null)
  const [zoomTrigger, setZoomTrigger] = useState(0)
  const [fitTrigger, setFitTrigger] = useState(0)
  const [centerSelectedTrigger, setCenterSelectedTrigger] = useState(0)
  const [resetTrigger, setResetTrigger] = useState(0)
  const [mapStyle, setMapStyle] = useState('street') // 'street' | 'satellite'
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [myLocation, setMyLocation] = useState(null)
  const [myLocationError, setMyLocationError] = useState('')
  const [centerMyTrigger, setCenterMyTrigger] = useState(0)

  const locateMe = (centerAfter = true) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMyLocationError('Browser geolocation is unavailable.')
      return
    }
    setMyLocationError('')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMyLocation({
          latitude: Number(pos.coords.latitude.toFixed(7)),
          longitude: Number(pos.coords.longitude.toFixed(7)),
          accuracy: pos.coords.accuracy ? Number(pos.coords.accuracy.toFixed(1)) : null,
        })
        if (centerAfter) setCenterMyTrigger((c) => c + 1)
      },
      (err) => {
        setMyLocationError(err?.code === 1 ? 'Location permission denied.' : 'Could not get current location.')
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    )
  }

  useEffect(() => {
    if (selectedId) setCenterSelectedTrigger((c) => c + 1)
  }, [selectedId])

  useEffect(() => {
    locateMe(false)
  }, [])

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && isFullscreen && !document.fullscreenElement) {
        setIsFullscreen(false)
      }
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isFullscreen])

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {})
      setIsFullscreen(false)
      return
    }
    if (wrapperRef.current?.requestFullscreen) {
      try {
        await wrapperRef.current.requestFullscreen()
        setIsFullscreen(true)
        return
      } catch {
        // Fallback to fixed viewport fullscreen if browser blocks native fullscreen.
      }
    }
    setIsFullscreen((v) => !v)
  }

  const selectedMarker = useMemo(
    () => markers.find((m) => m.id === selectedId) || null,
    [markers, selectedId],
  )

  return (
    <div
      ref={wrapperRef}
      className={clsx(
        'relative w-full overflow-hidden border border-slate-200/85 bg-slate-100 dark:border-slate-800 dark:bg-slate-950',
        isFullscreen ? 'fixed inset-0 z-[80] h-screen w-screen rounded-none border-0' : clsx('isolate z-0 rounded-2xl', heightClass),
      )}
    >
      {hasGoogleKey ? (
        <GoogleTrackingCanvas
          markers={markers}
          routes={routes}
          selectedMarker={selectedMarker}
          onSelectMarker={onSelectMarker}
          followSelected={followSelected}
          showRoutes={showRoutes}
          fitTrigger={fitTrigger}
          zoomTrigger={zoomTrigger}
          mapStyle={mapStyle}
          myLocation={myLocation}
          currentUser={currentUser}
          centerMyTrigger={centerMyTrigger}
          centerSelectedTrigger={centerSelectedTrigger}
          resetTrigger={resetTrigger}
          onViewDetails={onViewDetails}
        />
      ) : (
        <LeafletTrackingCanvas
          markers={markers}
          routes={routes}
          selectedMarker={selectedMarker}
          onSelectMarker={onSelectMarker}
          followSelected={followSelected}
          showRoutes={showRoutes}
          fitTrigger={fitTrigger}
          zoomTrigger={zoomTrigger}
          mapStyle={mapStyle}
          isFullscreen={isFullscreen}
          myLocation={myLocation}
          currentUser={currentUser}
          centerMyTrigger={centerMyTrigger}
          centerSelectedTrigger={centerSelectedTrigger}
          resetTrigger={resetTrigger}
          onViewDetails={onViewDetails}
        />
      )}

      {/* Map Style Switcher (Street / Satellite) */}
      <div className="pointer-events-auto absolute left-3 top-3 z-[400] inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-sm backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/95">
        <Layers size={13} className="ml-1.5 text-slate-400" />
        <button
          type="button"
          onClick={() => setMapStyle('street')}
          className={clsx(
            'rounded-lg px-2.5 py-1 text-[11px] font-bold transition',
            mapStyle === 'street'
              ? 'bg-emerald-600 text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
          )}
        >
          Map
        </button>
        <button
          type="button"
          onClick={() => setMapStyle('satellite')}
          className={clsx(
            'rounded-lg px-2.5 py-1 text-[11px] font-bold transition',
            mapStyle === 'satellite'
              ? 'bg-emerald-600 text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
          )}
        >
          Satellite
        </button>
      </div>

      {/* Map Controls */}
      <div className="pointer-events-auto absolute right-3 top-3 z-[400] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Exit full screen' : 'Full screen'}
          className={clsx(
            'grid h-9 w-9 place-items-center rounded-xl border shadow-sm backdrop-blur-xs transition',
            isFullscreen
              ? 'border-emerald-500 bg-emerald-600 text-white'
              : 'border-slate-200/90 bg-white/95 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200',
          )}
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Expand size={15} />}
        </button>
        <button
          type="button"
          onClick={() => locateMe(true)}
          title="My current location"
          className={clsx(
            'grid h-9 w-9 place-items-center rounded-xl border shadow-sm backdrop-blur-xs transition',
            myLocation
              ? 'border-sky-300 bg-white/95 text-sky-600 hover:bg-sky-50 dark:border-sky-700 dark:bg-slate-900/95 dark:text-sky-400'
              : 'border-slate-200/90 bg-white/95 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200',
          )}
        >
          <LocateFixed size={15} />
        </button>
        {selectedMarker && (
          <button
            type="button"
            onClick={() => setCenterSelectedTrigger((c) => c + 1)}
            title="Center on employee"
            className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200/90 bg-white/95 text-slate-700 shadow-sm backdrop-blur-xs transition hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
          >
            <Focus size={15} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setFitTrigger((c) => c + 1)}
          title="Show full route / all markers"
          className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200/90 bg-white/95 text-slate-700 shadow-sm backdrop-blur-xs transition hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
        >
          <Maximize2 size={15} />
        </button>
        <button
          type="button"
          onClick={() => setResetTrigger((c) => c + 1)}
          title="Reset map view"
          className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200/90 bg-white/95 text-slate-700 shadow-sm backdrop-blur-xs transition hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
        >
          <RotateCcw size={15} />
        </button>
        {onToggleFollow && (
          <button
            type="button"
            onClick={onToggleFollow}
            title={followSelected ? 'Following selected employee' : 'Follow selected employee'}
            className={clsx(
              'grid h-9 w-9 place-items-center rounded-xl border shadow-sm backdrop-blur-xs transition',
              followSelected
                ? 'border-emerald-500 bg-emerald-600 text-white'
                : 'border-slate-200/90 bg-white/95 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200',
            )}
          >
            <Crosshair size={15} />
          </button>
        )}
        {onToggleRoutes && (
          <button
            type="button"
            onClick={onToggleRoutes}
            title={showRoutes ? 'Hide movement routes' : 'Show movement routes'}
            className={clsx(
              'grid h-9 w-9 place-items-center rounded-xl border shadow-sm backdrop-blur-xs transition',
              showRoutes
                ? 'border-emerald-500 bg-emerald-600 text-white'
                : 'border-slate-200/90 bg-white/95 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200',
            )}
          >
            {showRoutes ? <Route size={15} /> : <EyeOff size={15} />}
          </button>
        )}
        <button
          type="button"
          onClick={() => setZoomTrigger((c) => (c >= 0 ? c + 1 : 1))}
          title="Zoom in"
          className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200/90 bg-white/95 text-slate-700 shadow-sm backdrop-blur-xs transition hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          onClick={() => setZoomTrigger((c) => (c <= 0 ? c - 1 : -1))}
          title="Zoom out"
          className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200/90 bg-white/95 text-slate-700 shadow-sm backdrop-blur-xs transition hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
        >
          <Minus size={15} />
        </button>
      </div>

      {/* Map provider badge */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white/90 px-2.5 py-1 text-[10px] font-bold text-slate-600 shadow-xs backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300">
          <Eye size={11} className="text-emerald-600" />
          {hasGoogleKey ? 'Google Maps' : 'OpenStreetMap'}
        </div>
        {myLocationError && (
          <div className="inline-flex items-center rounded-lg border border-amber-200 bg-amber-50/95 px-2.5 py-1 text-[10px] font-bold text-amber-700 shadow-xs dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-300">
            {myLocationError}
          </div>
        )}
      </div>
    </div>
  )
}

function LeafletTrackingCanvas({
  markers,
  routes,
  selectedMarker,
  onSelectMarker,
  followSelected,
  showRoutes,
  fitTrigger,
  zoomTrigger,
  mapStyle,
  isFullscreen,
  myLocation,
  currentUser,
  centerMyTrigger,
  centerSelectedTrigger,
  resetTrigger,
  onViewDetails,
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const tileLayersRef = useRef([])
  const layerGroupRef = useRef(null)
  const prevZoomTriggerRef = useRef(0)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined

    const map = L.map(containerRef.current, {
      center: [DEFAULT_CENTER.lat, DEFAULT_CENTER.lng],
      zoom: 12,
      zoomControl: false,
    })

    const layerGroup = L.layerGroup().addTo(map)
    mapRef.current = map
    layerGroupRef.current = layerGroup

    return () => {
      map.remove()
      mapRef.current = null
      layerGroupRef.current = null
      tileLayersRef.current = []
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    tileLayersRef.current.forEach((layer) => map.removeLayer(layer))
    tileLayersRef.current = []

    if (mapStyle === 'satellite') {
      const imagery = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 19,
      }).addTo(map)
      tileLayersRef.current = [imagery]
    } else {
      const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map)
      tileLayersRef.current = [osm]
    }
  }, [mapStyle])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const timer = window.setTimeout(() => map.invalidateSize(), 120)
    return () => window.clearTimeout(timer)
  }, [isFullscreen])

  useEffect(() => {
    const map = mapRef.current
    const group = layerGroupRef.current
    if (!map || !group) return

    group.clearLayers()

    if (showRoutes) {
      routes.forEach((route) => {
        if (!route.points || route.points.length < 2) return
        const latLngs = route.points.map((p) => [p.latitude, p.longitude])
        L.polyline(latLngs, {
          color: route.color || '#10b981',
          weight: route.selected ? 4 : 2.5,
          opacity: route.selected ? 0.9 : 0.45,
        }).addTo(group)
      })
    }

    const bounds = []
    markers.forEach((m) => {
      if (m.latitude == null || m.longitude == null) return
      bounds.push([m.latitude, m.longitude])
      const gps = resolveGpsStyle(m)
      const isSelected = selectedMarker?.id === m.id
      const size = isSelected ? 52 : 44
      const initials = escapeHtml(getInitials(m.name))
      const avatarHtml = m.photo_url
        ? `<img src="${escapeHtml(m.photo_url)}" alt="${escapeHtml(m.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='grid';" style="width:100%;height:100%;object-fit:cover;" /><div style="display:none;width:100%;height:100%;place-items:center;background:#059669;color:#fff;font-size:12px;font-weight:800;">${initials}</div>`
        : `<div style="display:grid;width:100%;height:100%;place-items:center;background:#059669;color:#fff;font-size:12px;font-weight:800;">${initials}</div>`

      const icon = L.divIcon({
        className: 'custom-gps-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%)">
          <div style="position:relative;width:${size}px;height:${size}px;">
            <div style="width:100%;height:100%;border-radius:9999px;overflow:hidden;border:3px solid ${isSelected ? '#10b981' : '#ffffff'};box-shadow:0 4px 14px rgba(15,23,42,0.28);background:#f1f5f9;">
              ${avatarHtml}
            </div>
            <span style="position:absolute;right:0;bottom:0;width:13px;height:13px;border-radius:9999px;background:${gps.hex};border:2px solid #fff;"></span>
          </div>
          ${isSelected ? `<span style="margin-top:4px;background:rgba(15,23,42,0.9);color:#fff;font-size:11px;font-weight:700;padding:2px 8px;border-radius:8px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.25);">${escapeHtml(m.name)}</span>` : ''}
        </div>`,
        iconSize: [0, 0],
      })

      const marker = L.marker([m.latitude, m.longitude], { icon }).addTo(group)
      const popupEl = document.createElement('div')
      popupEl.style.cssText = 'min-width:210px;font-family:system-ui,sans-serif;font-size:12px;line-height:1.45;'
      popupEl.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
          <div style="width:36px;height:36px;border-radius:9999px;overflow:hidden;flex-shrink:0;background:#059669;color:#fff;display:grid;place-items:center;font-weight:800;font-size:12px;">
            ${m.photo_url ? `<img src="${escapeHtml(m.photo_url)}" onerror="this.remove()" style="width:100%;height:100%;object-fit:cover;" />` : initials}
          </div>
          <div style="min-width:0;">
            <div style="font-weight:700;font-size:13px;color:#0f172a;">${escapeHtml(m.name)}</div>
            <div style="color:#64748b;font-size:11px;">${escapeHtml(m.employee_code || '')} · ${escapeHtml(m.department || '')}</div>
          </div>
        </div>
        <div style="border-top:1px solid #e2e8f0;padding-top:6px;display:grid;gap:2px;">
          <div><b>Attendance:</b> ${escapeHtml(m.attendance_status === 'working' ? 'Working' : 'Checked Out')}</div>
          <div><b>Check-in:</b> ${escapeHtml(formatTime(m.check_in_at))}</div>
          <div><b>Last GPS:</b> ${escapeHtml(formatTime(m.last_updated_at))}</div>
        </div>
        <button type="button" data-view-details="1" style="margin-top:8px;width:100%;height:30px;border:none;border-radius:8px;background:#059669;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">View Details</button>
      `
      const btn = popupEl.querySelector('[data-view-details="1"]')
      if (btn) {
        btn.addEventListener('click', () => onViewDetails?.(m))
      }
      marker.bindPopup(popupEl)
      marker.on('click', () => onSelectMarker?.(m))
      if (isSelected) {
        marker.openPopup()
      }
    })

    if (myLocation?.latitude != null && myLocation?.longitude != null) {
      bounds.push([myLocation.latitude, myLocation.longitude])
      const myPhoto = currentUser?.employee?.photo_url || currentUser?.photo_url || ''
      const myName = currentUser?.employee?.full_name || currentUser?.name || 'My Location'
      const myInitials = escapeHtml(getInitials(myName))
      const myAvatarHtml = myPhoto
        ? `<img src="${escapeHtml(myPhoto)}" alt="${escapeHtml(myName)}" onerror="this.style.display='none';this.nextElementSibling.style.display='grid';" style="width:100%;height:100%;object-fit:cover;" /><div style="display:none;width:100%;height:100%;place-items:center;background:#0284c7;color:#fff;font-size:12px;font-weight:800;">${myInitials}</div>`
        : `<div style="display:grid;width:100%;height:100%;place-items:center;background:#0284c7;color:#fff;font-size:12px;font-weight:800;">${myInitials}</div>`

      const myIcon = L.divIcon({
        className: 'custom-my-location-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%)">
          <div style="position:relative;width:44px;height:44px;flex-shrink:0;">
            <div style="width:100%;height:100%;border-radius:9999px;overflow:hidden;border:3px solid #0284c7;box-shadow:0 0 0 4px rgba(14,165,233,0.22),0 4px 12px rgba(15,23,42,0.28);background:#e0f2fe;">
              ${myAvatarHtml}
            </div>
            <span style="position:absolute;right:0;bottom:0;width:12px;height:12px;border-radius:9999px;background:#0284c7;border:2px solid #fff;"></span>
          </div>
          <span style="margin-top:4px;background:#0284c7;color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:8px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.25);">You</span>
        </div>`,
        iconSize: [0, 0],
      })
      const myMarker = L.marker([myLocation.latitude, myLocation.longitude], { icon: myIcon }).addTo(group)
      myMarker.bindPopup(`
        <div style="min-width:170px;font-family:system-ui,sans-serif;font-size:12px;">
          <div style="font-weight:700;color:#0284c7;">${escapeHtml(myName)} (You)</div>
          <div style="margin-top:4px;color:#475569;">${myLocation.latitude.toFixed(5)}, ${myLocation.longitude.toFixed(5)}</div>
          ${myLocation.accuracy != null ? `<div style="color:#64748b;">Accuracy: ±${Math.round(myLocation.accuracy)}m</div>` : ''}
        </div>
      `)
    }

    if (followSelected && selectedMarker?.latitude != null && selectedMarker?.longitude != null) {
      map.setView([selectedMarker.latitude, selectedMarker.longitude], Math.max(map.getZoom(), 15), { animate: true })
    } else if (fitTrigger > 0 && bounds.length > 0) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 })
    }
  }, [markers, routes, selectedMarker, followSelected, showRoutes, fitTrigger, onSelectMarker, myLocation])

  useEffect(() => {
    const map = mapRef.current
    if (!map || centerMyTrigger === 0 || myLocation?.latitude == null || myLocation?.longitude == null) return
    map.setView([myLocation.latitude, myLocation.longitude], 15, { animate: true })
  }, [centerMyTrigger, myLocation])

  useEffect(() => {
    const map = mapRef.current
    if (!map || centerSelectedTrigger === 0 || selectedMarker?.latitude == null || selectedMarker?.longitude == null) return
    map.setView([selectedMarker.latitude, selectedMarker.longitude], Math.max(map.getZoom(), 15), { animate: true })
  }, [centerSelectedTrigger, selectedMarker])

  useEffect(() => {
    const map = mapRef.current
    if (!map || resetTrigger === 0) return
    map.setView([DEFAULT_CENTER.lat, DEFAULT_CENTER.lng], 12, { animate: true })
  }, [resetTrigger])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (zoomTrigger > prevZoomTriggerRef.current) map.zoomIn()
    else if (zoomTrigger < prevZoomTriggerRef.current) map.zoomOut()
    prevZoomTriggerRef.current = zoomTrigger
  }, [zoomTrigger])

  return <div ref={containerRef} className="h-full w-full" />
}

function GoogleTrackingCanvas({
  markers,
  routes,
  selectedMarker,
  onSelectMarker,
  followSelected,
  showRoutes,
  fitTrigger,
  zoomTrigger,
  mapStyle,
  myLocation,
  currentUser,
  centerMyTrigger,
  centerSelectedTrigger,
  resetTrigger,
  onViewDetails,
}) {
  const mapRef = useRef(null)
  const prevZoomTriggerRef = useRef(0)

  const center = useMemo(() => {
    if (followSelected && selectedMarker?.latitude != null && selectedMarker?.longitude != null) {
      return { lat: selectedMarker.latitude, lng: selectedMarker.longitude }
    }
    const first = markers.find((m) => m.latitude != null && m.longitude != null)
    if (first) return { lat: first.latitude, lng: first.longitude }
    if (myLocation?.latitude != null && myLocation?.longitude != null) {
      return { lat: myLocation.latitude, lng: myLocation.longitude }
    }
    return DEFAULT_CENTER
  }, [markers, selectedMarker, followSelected, myLocation])

  useEffect(() => {
    const map = mapRef.current
    if (!map || centerMyTrigger === 0 || myLocation?.latitude == null || myLocation?.longitude == null) return
    map.panTo({ lat: myLocation.latitude, lng: myLocation.longitude })
    map.setZoom(15)
  }, [centerMyTrigger, myLocation])

  useEffect(() => {
    const map = mapRef.current
    if (!map || centerSelectedTrigger === 0 || selectedMarker?.latitude == null || selectedMarker?.longitude == null) return
    map.panTo({ lat: selectedMarker.latitude, lng: selectedMarker.longitude })
    map.setZoom(Math.max(map.getZoom() || 13, 15))
  }, [centerSelectedTrigger, selectedMarker])

  useEffect(() => {
    const map = mapRef.current
    if (!map || resetTrigger === 0) return
    map.panTo(DEFAULT_CENTER)
    map.setZoom(12)
  }, [resetTrigger])

  useEffect(() => {
    const map = mapRef.current
    if (!map || fitTrigger === 0) return
    const valid = markers.filter((m) => m.latitude != null && m.longitude != null)
    if (valid.length === 0) return
    const bounds = new window.google.maps.LatLngBounds()
    valid.forEach((m) => bounds.extend({ lat: m.latitude, lng: m.longitude }))
    map.fitBounds(bounds, 48)
  }, [fitTrigger, markers])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const currentZoom = map.getZoom() || 12
    if (zoomTrigger > prevZoomTriggerRef.current) map.setZoom(currentZoom + 1)
    else if (zoomTrigger < prevZoomTriggerRef.current) map.setZoom(currentZoom - 1)
    prevZoomTriggerRef.current = zoomTrigger
  }, [zoomTrigger])

  return (
    <GoogleMap
      mapContainerStyle={{ width: '100%', height: '100%' }}
      center={center}
      zoom={13}
      onLoad={(map) => { mapRef.current = map }}
      options={{
        disableDefaultUI: true,
        clickableIcons: false,
        mapTypeId: mapStyle === 'satellite' ? 'hybrid' : 'roadmap',
      }}
    >
      {showRoutes && routes.map((route) => (
        route.points?.length >= 2 ? (
          <Polyline
            key={route.id}
            path={route.points.map((p) => ({ lat: p.latitude, lng: p.longitude }))}
            options={{
              strokeColor: route.color || '#10b981',
              strokeOpacity: route.selected ? 0.9 : 0.45,
              strokeWeight: route.selected ? 4 : 2.5,
            }}
          />
        ) : null
      ))}

      {markers.map((m) => (
        <EmployeeMapMarker
          key={m.id}
          employee={m}
          selected={selectedMarker?.id === m.id}
          onClick={(emp) => onSelectMarker?.(emp)}
        />
      ))}

      {myLocation?.latitude != null && myLocation?.longitude != null && (
        <EmployeeMapMarker
          employee={{
            id: 'my-location',
            name: `${currentUser?.employee?.full_name || currentUser?.name || 'My Location'} (You)`,
            photo_url: currentUser?.employee?.photo_url || currentUser?.photo_url || '',
            latitude: myLocation.latitude,
            longitude: myLocation.longitude,
            accuracy: myLocation.accuracy,
            gps_status: 'tracking',
          }}
          selected={false}
        />
      )}

      {selectedMarker && selectedMarker.latitude != null && selectedMarker.longitude != null && (
        <InfoWindow
          position={{ lat: selectedMarker.latitude, lng: selectedMarker.longitude }}
          onCloseClick={() => onSelectMarker?.(null)}
        >
          <MarkerPopupCard marker={selectedMarker} onViewDetails={onViewDetails} />
        </InfoWindow>
      )}
    </GoogleMap>
  )
}

function MarkerPopupCard({ marker, onViewDetails }) {
  const [imgErr, setImgErr] = useState(false)
  const initials = getInitials(marker.name)

  return (
    <div className="min-w-[210px] p-0.5 text-xs text-slate-800">
      <div className="mb-2 flex items-center gap-2.5">
        <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-600 text-xs font-extrabold text-white">
          {marker.photo_url && !imgErr ? (
            <img
              src={marker.photo_url}
              alt={marker.name}
              onError={() => setImgErr(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            initials
          )}
        </div>
        <div className="min-w-0">
          <p className="truncate font-bold text-slate-950">{marker.name}</p>
          <p className="truncate text-[11px] text-slate-500">{marker.employee_code} · {marker.department}</p>
        </div>
      </div>
      <div className="space-y-0.5 border-t border-slate-200 pt-1.5 text-[11px]">
        <p><b>Attendance:</b> {marker.attendance_status === 'working' ? 'Working' : 'Checked Out'}</p>
        <p><b>Check-in:</b> {formatTime(marker.check_in_at)}</p>
        <p><b>Last GPS:</b> {formatTime(marker.last_updated_at)}</p>
      </div>
      {onViewDetails && (
        <button
          type="button"
          onClick={() => onViewDetails(marker)}
          className="mt-2 h-7 w-full rounded-lg bg-emerald-600 text-[11px] font-bold text-white transition hover:bg-emerald-700"
        >
          View Details
        </button>
      )}
    </div>
  )
}

function escapeHtml(text) {
  return String(text || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
