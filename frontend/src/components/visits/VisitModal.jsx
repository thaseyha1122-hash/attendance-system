import { useRef, useState } from 'react'
import {
  Camera, CheckCircle2, FolderOpen, Image, Loader2,
  MapPin, Navigation, Store, User, X,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../../services/api'
import { apiError } from '../../utils/format'
import { getLocationLanguage } from '../../utils/geocode'
import { compressImageForUpload } from '../../utils/imageCapture'

const inputCls =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white'

export default function VisitModal({ onClose, onSaved }) {
  const [form, setForm] = useState({ customer_name: '', phone: '', store_name: '' })
  const [location, setLocation] = useState(null)
  const [gpsStatus, setGpsStatus] = useState('idle')
  const [selfie, setSelfie] = useState(null)
  const [selfiePreview, setSelfiePreview] = useState('')
  const [storePhoto, setStorePhoto] = useState(null)
  const [storePreview, setStorePreview] = useState('')
  const [photoAction, setPhotoAction] = useState(null) // null | 'selfie' | 'store'
  const [processingPhoto, setProcessingPhoto] = useState(null) // null | 'selfie' | 'store'
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // Native file inputs — camera and gallery for each photo slot
  const selfieCamRef  = useRef(null)
  const selfieGalRef  = useRef(null)
  const storeCamRef   = useRef(null)
  const storeGalRef   = useRef(null)

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  // ── GPS ──────────────────────────────────────────────────────────────────────
  const getLocation = () => {
    if (!navigator.geolocation) { setError('GPS not supported on this device.'); return }
    setGpsStatus('requesting')
    setError('')
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        setGpsStatus('geocoding')
        let address = `${lat.toFixed(6)}, ${lng.toFixed(6)}`
        let province = ''
        try {
          const lang = getLocationLanguage()
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=${lang}`,
            { headers: { 'Accept-Language': lang } },
          )
          const data = await res.json()
          if (data.display_name) address = data.display_name
          const a = data.address || {}
          province = a.state || a.province || a.county || a.city || ''
        } catch { /* keep coordinate fallback */ }
        setLocation({ lat, lng, address, province, url: `https://maps.google.com/?q=${lat},${lng}` })
        setGpsStatus('granted')
      },
      () => {
        setGpsStatus('denied')
        setError('Cannot read GPS. Please allow location permission and try again.')
      },
      { enableHighAccuracy: true },
    )
  }

  const resetLocation = () => { setLocation(null); setGpsStatus('idle') }

  // ── Photo handlers ───────────────────────────────────────────────────────────
  const applyFile = async (type, file, { unmirror = false } = {}) => {
    if (!file) return
    setPhotoAction(null)
    setProcessingPhoto(type)
    setError('')

    try {
      const prepared = await compressImageForUpload(file, {
        unmirror,
        fileName: type === 'selfie' ? 'visit-selfie' : 'visit-store',
      })
      const url = URL.createObjectURL(prepared)
      if (type === 'selfie') {
        if (selfiePreview?.startsWith('blob:')) URL.revokeObjectURL(selfiePreview)
        setSelfie(prepared)
        setSelfiePreview(url)
      } else {
        if (storePreview?.startsWith('blob:')) URL.revokeObjectURL(storePreview)
        setStorePhoto(prepared)
        setStorePreview(url)
      }
    } catch {
      setError('Could not process the photo. Please try again.')
    } finally {
      setProcessingPhoto(null)
    }
  }

  const clearSelfie = () => {
    if (selfiePreview?.startsWith('blob:')) URL.revokeObjectURL(selfiePreview)
    setSelfie(null); setSelfiePreview('')
  }
  const clearStore = () => {
    if (storePreview?.startsWith('blob:')) URL.revokeObjectURL(storePreview)
    setStorePhoto(null); setStorePreview('')
  }

  // Reset native input value so re-selecting same file works
  const triggerInput = (ref) => {
    if (ref.current) { ref.current.value = ''; ref.current.click() }
  }

  // ── Submit ───────────────────────────────────────────────────────────────────
  const submit = async (e) => {
    e.preventDefault()
    if (!form.customer_name.trim()) { setError('Customer name is required.'); return }
    if (!form.phone.trim()) { setError('Phone number is required.'); return }
    if (!location) { setError('Please get your GPS location first.'); return }
    if (!selfie) { setError('Selfie photo is required.'); return }
    if (!storePhoto) { setError('Store photo is required.'); return }

    setSaving(true)
    setError('')
    const body = new FormData()
    body.append('customer_name', form.customer_name.trim())
    body.append('phone', form.phone.trim())
    if (form.store_name.trim()) body.append('store_name', form.store_name.trim())
    body.append('address', location.address)
    if (location.province) body.append('province', location.province)
    body.append('latitude', String(location.lat))
    body.append('longitude', String(location.lng))
    body.append('selfie', selfie)
    body.append('store_photo', storePhoto)

    try {
      await api.post('/customer-visits', body)
      onSaved()
    } catch (ex) {
      setError(apiError(ex))
    } finally {
      setSaving(false)
    }
  }

  const isGpsLoading = gpsStatus === 'requesting' || gpsStatus === 'geocoding'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4" onClick={onClose}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
              <Store size={16} />
            </span>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">New Customer Visit</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Close"
          >
            <X size={17} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Customer Name <span className="text-rose-500">*</span>
              </label>
              <input
                className={inputCls}
                placeholder="e.g. Sokha Chan"
                value={form.customer_name}
                onChange={(e) => setField('customer_name', e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Phone Number <span className="text-rose-500">*</span>
              </label>
              <input
                className={inputCls}
                type="tel"
                placeholder="e.g. 012 345 678"
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Store Name <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              className={inputCls}
              placeholder="e.g. Lakamo Shop"
              value={form.store_name}
              onChange={(e) => setField('store_name', e.target.value)}
            />
          </div>

          {/* Location */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Location <span className="text-rose-500">*</span>
              </label>
              {gpsStatus === 'granted' && (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">GPS Captured</span>
              )}
            </div>

            {gpsStatus !== 'granted' ? (
              <button
                type="button"
                onClick={getLocation}
                disabled={isGpsLoading}
                className={clsx(
                  'flex h-10 w-full items-center justify-center gap-2 rounded-lg border text-xs font-bold transition',
                  gpsStatus === 'denied'
                    ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-400'
                    : 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300',
                )}
              >
                {isGpsLoading ? (
                  <><Loader2 size={15} className="animate-spin" />{gpsStatus === 'geocoding' ? 'Getting Address…' : 'Getting GPS…'}</>
                ) : (
                  <><Navigation size={15} />{gpsStatus === 'denied' ? 'Retry GPS Location' : 'Get Current Location'}</>
                )}
              </button>
            ) : (
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                <div className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                  <p className="flex-1 text-xs font-medium leading-relaxed text-slate-700 dark:text-slate-200">{location.address}</p>
                </div>
                <div className="mt-2 flex items-center justify-between pl-6">
                  <a
                    href={location.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-300"
                  >
                    <MapPin size={12} /> Open Map
                  </a>
                  <button type="button" onClick={resetLocation} className="text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Photos */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Photos <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <PhotoSlot
                label="Selfie"
                required
                hint="Front camera"
                preview={selfiePreview}
                processing={processingPhoto === 'selfie'}
                onTake={() => setPhotoAction('selfie')}
                onRemove={clearSelfie}
              />
              <PhotoSlot
                label="Store Photo"
                required
                hint="Rear camera"
                preview={storePreview}
                processing={processingPhoto === 'store'}
                onTake={() => setPhotoAction('store')}
                onRemove={clearStore}
              />
            </div>
            <div className="mt-2.5 flex items-center gap-5">
              <CheckItem done={Boolean(selfie)} label="Selfie Captured" />
              <CheckItem done={Boolean(storePhoto)} label="Store Photo Captured" />
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-400">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || Boolean(processingPhoto)}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? <><Loader2 size={14} className="animate-spin" /> Saving…</> : 'Save Visit'}
          </button>
        </div>
      </form>

      {/* ── Hidden native file inputs ── */}
      <input ref={selfieCamRef} type="file" accept="image/*" capture="user"
        className="hidden" onChange={(e) => applyFile('selfie', e.target.files?.[0], { unmirror: true })} />
      <input ref={selfieGalRef} type="file" accept="image/*"
        className="hidden" onChange={(e) => applyFile('selfie', e.target.files?.[0])} />
      <input ref={storeCamRef}  type="file" accept="image/*" capture="environment"
        className="hidden" onChange={(e) => applyFile('store', e.target.files?.[0])} />
      <input ref={storeGalRef}  type="file" accept="image/*"
        className="hidden" onChange={(e) => applyFile('store', e.target.files?.[0])} />

      {/* ── Photo Action Sheet ── */}
      {photoAction && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setPhotoAction(null)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-t-3xl bg-white pb-safe shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sheet handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="h-1 w-10 rounded-full bg-slate-200 dark:bg-slate-700" />
            </div>

            {/* Title */}
            <div className="flex items-center justify-between px-5 pt-2 pb-4">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  {photoAction === 'selfie' ? '🤳 Selfie Photo' : '🏬 Store Photo'}
                </p>
                <p className="text-xs text-slate-500">
                  {photoAction === 'selfie' ? 'Take a selfie with the customer' : 'Take a photo of the store'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoAction(null)}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={16} />
              </button>
            </div>

            {/* Options */}
            <div className="grid grid-cols-2 gap-3 px-5 pb-8">
              {/* Camera button */}
              <button
                type="button"
                onClick={() => {
                  if (photoAction === 'selfie') triggerInput(selfieCamRef)
                  else triggerInput(storeCamRef)
                }}
                className="flex flex-col items-center gap-3 rounded-2xl border-2 border-emerald-200 bg-emerald-50 py-6 text-emerald-700 transition active:scale-95 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
              >
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/30">
                  <Camera size={28} />
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold">Open Camera</p>
                  <p className="text-xs text-emerald-600/70 dark:text-emerald-400/70">
                    {photoAction === 'selfie' ? 'Front camera' : 'Rear camera'}
                  </p>
                </div>
              </button>

              {/* Gallery button */}
              <button
                type="button"
                onClick={() => {
                  if (photoAction === 'selfie') triggerInput(selfieGalRef)
                  else triggerInput(storeGalRef)
                }}
                className="flex flex-col items-center gap-3 rounded-2xl border-2 border-slate-200 bg-slate-50 py-6 text-slate-600 transition active:scale-95 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-slate-600 text-white shadow-lg shadow-slate-600/30">
                  <Image size={28} />
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold">Choose Photo</p>
                  <p className="text-xs text-slate-400">From gallery</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Small reusable pieces ─────────────────────────────────────────────────────

function PhotoSlot({ label, required, hint, preview, processing, onTake, onRemove }) {
  return (
    <div>
      <p className="mb-2 text-xs font-bold text-slate-600 dark:text-slate-300">
        {label} {required && <span className="text-rose-500">*</span>}
      </p>
      {processing ? (
        <div className="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300">
          <Loader2 size={22} className="animate-spin" />
          <span className="text-xs font-semibold">Optimizing photo…</span>
        </div>
      ) : preview ? (
        <div className="relative overflow-hidden rounded-xl">
          <img src={preview} alt={label} className="h-36 w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 flex justify-center gap-3 bg-gradient-to-t from-black/70 pb-2.5 pt-6">
            <button type="button" onClick={onTake} className="text-xs font-bold text-white">Retake</button>
            <button type="button" onClick={onRemove} className="text-xs font-bold text-rose-300">Remove</button>
          </div>
          <div className="absolute left-2 top-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white shadow">
            ✓ Ready
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={onTake}
          className="flex h-36 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 text-slate-400 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-600 active:scale-95 dark:border-slate-700 dark:bg-slate-900"
        >
          <Camera size={26} />
          <span className="text-xs font-semibold">Take Photo</span>
          <span className="text-[10px] text-slate-400">{hint}</span>
        </button>
      )}
    </div>
  )
}

function CheckItem({ done, label }) {
  return (
    <span className={clsx('flex items-center gap-1.5 text-xs font-semibold', done ? 'text-emerald-600' : 'text-slate-400')}>
      {done
        ? <CheckCircle2 size={13} />
        : <div className="h-3.5 w-3.5 rounded-full border-2 border-slate-300" />}
      {label}
    </span>
  )
}
