import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, Camera, Clock, Loader2, MapPin, Play, RefreshCw, Save, Square, Store, X } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../../services/api'
import { apiError } from '../../utils/format'
import { compressImageForUpload } from '../../utils/imageCapture'
import { geolocationErrorMessage, isGeolocationSupported, isSecureGeolocationContext } from '../../utils/geolocation'
import { reverseGeocode } from '../../utils/geocode'

export default function PlaceVisitModal({ activeVisit, onClose, onSaved }) {
  const isEnding = Boolean(activeVisit)
  const [coords, setCoords] = useState(null)
  const [gpsStatus, setGpsStatus] = useState('idle')
  const [photo, setPhoto] = useState(null)
  const [photoPreview, setPhotoPreview] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(new Date())
  const fileRef = useRef(null)

  const startedAt = activeVisit?.started_at
  const duration = useMemo(() => {
    if (!startedAt) return '00:00:00'
    const seconds = Math.max(0, Math.floor((now - new Date(startedAt)) / 1000))
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = seconds % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }, [startedAt, now])

  const requestLocation = useCallback(() => {
    setError('')
    if (!isGeolocationSupported()) {
      setError(geolocationErrorMessage({ code: 'UNSUPPORTED' }))
      setGpsStatus('denied')
      return
    }
    if (!isSecureGeolocationContext()) {
      setError(geolocationErrorMessage({}))
      setGpsStatus('denied')
      return
    }

    setGpsStatus('requesting')
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = pos.coords.latitude
        const longitude = pos.coords.longitude
        const fallback = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
        setCoords({ latitude, longitude, address: fallback })
        setGpsStatus('granted')
        try {
          const fullAddress = await reverseGeocode(latitude, longitude)
          if (fullAddress) {
            setCoords({ latitude, longitude, address: fullAddress })
          }
        } catch {
          // Keep coordinate fallback if reverse geocode fails
        }
      },
      (err) => {
        setGpsStatus('denied')
        setError(geolocationErrorMessage(err))
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
    )
  }, [])

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      requestLocation()
    }, 0)
    return () => {
      clearTimeout(t)
      if (photoPreview?.startsWith('blob:')) URL.revokeObjectURL(photoPreview)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestLocation])

  const handlePhoto = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setError('')
    const prepared = await compressImageForUpload(file, {
      fileName: isEnding ? 'place-visit-end' : 'place-visit-start',
    })
    if (photoPreview?.startsWith('blob:')) URL.revokeObjectURL(photoPreview)
    setPhoto(prepared)
    setPhotoPreview(URL.createObjectURL(prepared))
  }

  const submit = async () => {
    if (!coords) {
      setError('Live location is required.')
      return
    }
    if (!photo) {
      setError(`${isEnding ? 'End' : 'Start'} photo is required.`)
      return
    }

    setSaving(true)
    setError('')
    const body = new FormData()
    body.append('latitude', String(coords.latitude))
    body.append('longitude', String(coords.longitude))
    body.append('address', coords.address)
    body.append('photo', photo)
    if (note.trim()) body.append('notes', note.trim())

    try {
      if (isEnding) {
        body.append('_method', 'PATCH')
        await api.post(`/place-visits/${activeVisit.id}/end`, body)
      } else {
        await api.post('/place-visits/start', body)
      }
      onSaved()
    } catch (ex) {
      setError(apiError(ex))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={() => { if (!saving) onClose() }}
    >
      <div
        className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-slate-950 sm:max-w-md sm:rounded-2xl sm:border sm:border-slate-200/80 dark:sm:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className={clsx(
              'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
              isEnding
                ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
                : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400',
            )}>
              <Store size={19} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-950 dark:text-white">
                {isEnding ? 'End Place Visit' : 'Start Place Visit'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEnding ? 'Capture closing photo and save visit' : 'Capture photo and live GPS location'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="grid h-9 w-9 place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {isEnding && (
            <div className="flex items-center justify-between rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  Visit in progress
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Started at {new Date(activeVisit.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
              <p className="text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">{duration}</p>
            </div>
          )}

          {/* Photo Capture */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Place Photo <span className="text-rose-500">*</span>
              </span>
              {photoPreview && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                >
                  Retake
                </button>
              )}
            </div>

            {photoPreview ? (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="group relative block w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
              >
                <img src={photoPreview} alt="Place preview" className="h-44 w-full object-cover transition group-hover:opacity-90" />
                <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                  <Camera size={13} />
                  Change Photo
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex w-full items-center gap-3.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-left transition hover:border-emerald-400 hover:bg-emerald-50/40 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-emerald-600"
              >
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <Camera size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Take {isEnding ? 'Closing' : 'Arrival'} Photo
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Tap to open camera and capture the place
                  </p>
                </div>
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhoto} />
          </div>

          {/* Note */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Note <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              rows={2}
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500"
              placeholder="Customer name, place details, or remarks..."
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>

          {/* Live Location & Time */}
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/85 bg-slate-50/50 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex items-center gap-3 px-3.5 py-3">
              <div className={clsx(
                'grid h-9 w-9 shrink-0 place-items-center rounded-xl',
                gpsStatus === 'granted'
                  ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                  : gpsStatus === 'denied'
                    ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                    : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
              )}>
                {gpsStatus === 'requesting' ? <Loader2 size={17} className="animate-spin" /> : <MapPin size={17} />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">GPS Location</p>
                <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                  {coords?.address || (gpsStatus === 'requesting' ? 'Detecting location…' : 'Location unavailable')}
                </p>
              </div>
              <button
                type="button"
                onClick={requestLocation}
                disabled={gpsStatus === 'requesting'}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RefreshCw size={12} className={gpsStatus === 'requesting' ? 'animate-spin' : ''} />
                Refresh
              </button>
            </div>

            <div className="flex items-center gap-3 px-3.5 py-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Clock size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Current Time</p>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {now.toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-slate-100 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-950">
          <button
            type="button"
            onClick={submit}
            disabled={saving}
            className={clsx(
              'flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold text-white shadow-sm transition active:scale-[0.99] disabled:opacity-60',
              isEnding ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700',
            )}
          >
            {saving ? <Loader2 size={18} className="animate-spin" /> : isEnding ? <Save size={18} /> : <Play size={18} />}
            {isEnding ? 'End Place Visit & Save' : 'Start Place Visit'}
          </button>

          {isEnding && (
            <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Square size={10} />
              Live tracking stops after saving.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
