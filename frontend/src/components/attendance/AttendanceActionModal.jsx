import { useEffect, useRef, useState } from 'react'
import { Camera, CheckCircle2, Clock, Loader2, LogOut, MapPin, Navigation, RefreshCw, ScanFace, ShieldCheck, X, XCircle } from 'lucide-react'
import clsx from 'clsx'
import { attendanceService, faceService } from '../../services/api'
import { reverseGeocode } from '../../utils/geocode'
import { coordsFromPosition, geolocationErrorMessage, isGeolocationSupported, isSecureGeolocationContext, requestCurrentPosition } from '../../utils/geolocation'
import { DEFAULT_ATTENDANCE_REQUIREMENTS, mergeRequirements } from '../../utils/attendanceRequirements'
import { detectFaceInPhoto } from '../../utils/faceDetection'
import { compressImageForUpload } from '../../utils/imageCapture'
import { detectPhonePhotoSpoof } from '../../utils/selfieSpoofDetection'
import FaceRegistrationModal from '../face/FaceRegistrationModal'
import CameraCaptureModal from '../shared/CameraCaptureModal'
import NoticeAlertCard from '../shared/NoticeAlertCard'

export default function AttendanceActionModal({ action, user, onClose, onSaved }) {
  const locationAlertShownRef = useRef(false)
  const [requirements, setRequirements] = useState(() => mergeRequirements(null, user?.employee))
  const [requirementsLoading, setRequirementsLoading] = useState(true)
  const [gpsStatus, setGpsStatus] = useState('idle')
  const [coords, setCoords] = useState(null)
  const [address, setAddress] = useState('')
  const [addressLoading, setAddressLoading] = useState(false)
  const [selfieFile, setSelfieFile] = useState(null)
  const [selfiePreview, setSelfiePreview] = useState('')
  const [faceStatus, setFaceStatus] = useState('idle')
  const [faceError, setFaceError] = useState('')
  const [faceVerificationToken, setFaceVerificationToken] = useState('')
  const [faceRegisteredOverride, setFaceRegisteredOverride] = useState(false)
  const [faceRegisterOpen, setFaceRegisterOpen] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)

  const isCheckIn = action === 'check-in'
  const attendanceType = requirements.attendance_type || DEFAULT_ATTENDANCE_REQUIREMENTS.attendance_type
  const requireGps = requirements.require_gps
  const requirePhoto = requirements.require_photo
  const requireFaceVerification = Boolean(requirements.require_face_verification)
  const faceRegistered = faceRegisteredOverride || (
    requirementsLoading
      ? user?.employee?.face_template_status === 'registered'
      : Boolean(requirements.face_registered)
  )
  const needsFaceRegistration = requireFaceVerification && !faceRegistered
  const gpsOk = !requireGps || gpsStatus === 'granted'
  const photoOk = !requirePhoto || (!needsFaceRegistration && Boolean(selfieFile) && faceStatus === 'verified' && (!requireFaceVerification || Boolean(faceVerificationToken)))
  const canSubmit = gpsOk && photoOk && !submitting && !notice && !requirementsLoading

  useEffect(() => {
    let cancelled = false

    attendanceService.today()
      .then((data) => {
        if (cancelled) return
        setRequirements(mergeRequirements(data.requirements, user?.employee))
      })
      .catch(() => {
        if (!cancelled) setRequirements(mergeRequirements(null, user?.employee))
      })
      .finally(() => {
        if (!cancelled) setRequirementsLoading(false)
      })

    return () => { cancelled = true }
  }, [user?.employee])

  useEffect(() => () => {
    if (selfiePreview?.startsWith('blob:')) URL.revokeObjectURL(selfiePreview)
  }, [selfiePreview])

  useEffect(() => {
    if (requirementsLoading) return
    if (requireGps) requestGps()
    else setGpsStatus('skipped')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requirementsLoading, requireGps])

  const openNotice = (variant, title, message, onConfirm) => {
    setNotice({ variant, title, message, onConfirm })
  }

  const closeNotice = () => {
    setNotice((current) => {
      current?.onConfirm?.()
      return null
    })
  }

  const requestGps = ({ manual = false } = {}) => {
    const notifyBlocked = (message) => {
      setGpsStatus('denied')
      setError(message)
      if (manual || !locationAlertShownRef.current) {
        locationAlertShownRef.current = true
        openNotice('warning', 'Location required', message)
      }
    }

    if (!isGeolocationSupported()) {
      notifyBlocked(geolocationErrorMessage({ code: 'UNSUPPORTED' }))
      return
    }
    if (!isSecureGeolocationContext()) {
      notifyBlocked(geolocationErrorMessage({}))
      return
    }
    if (gpsStatus === 'requesting') return

    setGpsStatus('requesting')
    setError('')

    requestCurrentPosition()
      .then(async (pos) => {
        const nextCoords = coordsFromPosition(pos)
        setCoords(nextCoords)
        setGpsStatus('granted')
        setAddressLoading(true)
        setAddress('')
        try {
          const label = await reverseGeocode(nextCoords.latitude, nextCoords.longitude)
          setAddress(label)
        } catch {
          setAddress(`${nextCoords.latitude.toFixed(6)}, ${nextCoords.longitude.toFixed(6)}`)
        } finally {
          setAddressLoading(false)
        }
      })
      .catch((err) => {
        notifyBlocked(geolocationErrorMessage(err))
      })
  }

  const handleSelfie = async (file, shouldUnmirror = true, telemetry = null) => {
    if (selfiePreview?.startsWith('blob:')) URL.revokeObjectURL(selfiePreview)
    if (!file) {
      setSelfieFile(null)
      setSelfiePreview('')
      setFaceStatus('idle')
      setFaceVerificationToken('')
      return
    }

    setCameraOpen(false)
    setFaceStatus('checking')
    setFaceError('')
    setError('')
    setFaceVerificationToken('')

    const verifyPromise = requireFaceVerification && faceRegistered && telemetry?.embedding
      ? faceService.verify({
        action: isCheckIn ? 'check_in' : 'check_out',
        embedding: telemetry.embedding,
        liveness_score: telemetry.livenessScore ?? 0.5,
        antispoof_score: telemetry.antispoofScore ?? 0.5,
      })
      : null

    if (verifyPromise) {
      try {
        const verified = await verifyPromise
        setFaceVerificationToken(verified.verification_token || '')
      } catch (ex) {
        setSelfieFile(null)
        setSelfiePreview('')
        setFaceStatus('failed')
        const errs = ex.response?.data?.errors
        const msg = errs ? Object.values(errs).flat()[0] : ex.response?.data?.message
        const isMismatch = Boolean(errs?.face) || !msg || /does not match/i.test(msg)
        const finalMsg = isMismatch
          ? 'មុខរបស់អ្នកមិនត្រូវគ្នានឹងទិន្នន័យដែលបានចុះឈ្មោះទេ។ សូមព្យាយាមថតម្តងទៀត។'
          : msg
        setFaceError(
          isMismatch
            ? 'មុខមិនត្រូវគ្នា — ចុចដើម្បីព្យាយាមម្តងទៀត'
            : `${finalMsg} Tap to try again.`,
        )
        setError(finalMsg)
        return
      }
    }

    const nextFile = await compressImageForUpload(file, {
      maxBytes: 800 * 1024,
      maxDimension: 720,
      quality: 0.80,
      unmirror: shouldUnmirror,
      fileName: `selfie-${Date.now()}`,
    })

    const spoofResult = await detectPhonePhotoSpoof(nextFile)
    if (spoofResult.suspicious) {
      setSelfieFile(null)
      setSelfiePreview('')
      setFaceStatus('failed')
      setFaceError('Phone photo detected — tap to retake live selfie')
      openNotice('warning', 'Phone photo detected', 'Please take a real live selfie. Do not capture a face from another phone or screen.')
      return
    }

    if (!telemetry?.embedding) {
      let result
      try {
        result = await detectFaceInPhoto(nextFile)
      } catch {
        setSelfieFile(null)
        setSelfiePreview('')
        setFaceStatus('failed')
        setFaceError('Cannot verify selfie — tap to try again')
        openNotice('warning', 'Cannot verify selfie', 'Face detection failed unexpectedly. Please retake your selfie.')
        return
      }

      if (!result.detected) {
        setSelfieFile(null)
        setSelfiePreview('')
        setFaceStatus('failed')
        if (result.method === 'unavailable') {
          setFaceError('Face verification unavailable on this device')
          openNotice('error', 'Face verification unavailable', 'Your device does not support face detection. Selfie cannot be accepted on this device.')
        } else {
          setFaceError('Face not detected — tap to try again')
          openNotice('warning', 'Face not detected', 'Please take a clear selfie with your face centered in the camera.')
        }
        return
      }
    }

    if (requireFaceVerification && faceRegistered && !telemetry?.embedding) {
      setSelfieFile(null)
      setSelfiePreview('')
      setFaceStatus('failed')
      setFaceError('Face template missing — tap to retake')
      openNotice('warning', 'Face template missing', 'Please retake your selfie using the live camera.')
      return
    }

    setSelfieFile(nextFile)
    setSelfiePreview(URL.createObjectURL(nextFile))
    setFaceError('')
    setFaceStatus('verified')
  }

  const showNoticeError = (message, title) => {
    if (!message) return
    const lines = Array.isArray(message) ? message : [message]
    openNotice('error', title || (isCheckIn ? 'Check-in failed' : 'Check-out not allowed'), lines)
    setError(lines.join(' '))
  }

  const submitAttendance = async () => {
    if (isCheckIn) {
      try {
        const today = await attendanceService.today()
        if (today?.check_in_at && !today?.check_out_at) {
          openNotice('warning', 'Already checked in', 'You are already checked in today. Please use Check Out instead.', () => onSaved({ action: 'refresh', warnings: [] }))
          return
        }
        if (today?.check_in_at && today?.check_out_at) {
          openNotice('warning', 'Attendance completed', 'Your attendance is already completed for today.', () => onSaved({ action: 'refresh', warnings: [] }))
          return
        }
      } catch {
        // Continue with submit; the API will still enforce duplicate attendance protection.
      }
    }

    if (requireGps && !coords) {
      openNotice('warning', 'Location required', 'Location is required before submitting.')
      return
    }
    if (needsFaceRegistration) {
      openNotice('warning', 'Face registration required', 'Please register your face first before checking in or out.')
      return
    }
    if (requirePhoto && !selfieFile) {
      openNotice('warning', 'Selfie required', 'Take a selfie photo before submitting.')
      return
    }
    if (requirePhoto && faceStatus !== 'verified') {
      openNotice('warning', 'Face not detected', 'Take a clear selfie with your face visible before submitting.')
      return
    }

    setSubmitting(true)
    setError('')

    const fd = new FormData()
    if (coords) {
      fd.append('latitude', coords.latitude)
      fd.append('longitude', coords.longitude)
      fd.append('accuracy', coords.accuracy || '')
      fd.append('speed', coords.speed || 0)
      fd.append('address', address || `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`)
    }

    if (selfieFile) fd.append('photo', selfieFile)
    if (faceVerificationToken) fd.append('face_verification_token', faceVerificationToken)

    if (isCheckIn) {
      fd.append('type', attendanceType)
      fd.append('notes', attendanceType === 'outdoor' ? 'Submitted from outdoor sales attendance.' : 'Submitted from web attendance.')
    }

    try {
      if (isCheckIn) {
        await attendanceService.checkIn(fd)
        openNotice('success', 'Check-in saved', '', () => onSaved({ action, warnings: [] }))
      } else {
        await attendanceService.checkOut(fd)
        openNotice('success', 'Check-out saved', '', () => onSaved({ action, warnings: [] }))
      }
    } catch (ex) {
      const errs = ex.response?.data?.errors
      const msg = ex.response?.data?.message
      const lines = errs ? Object.values(errs).flat() : msg ? [msg] : ['Attendance submission failed.']
      showNoticeError(lines)
    } finally {
      setSubmitting(false)
    }
  }

  const accentClass = isCheckIn
    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25'
    : 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/25'

  const subtitle = requirementsLoading
    ? 'Loading attendance requirements...'
    : [
        requireGps ? (attendanceType === 'outdoor' ? 'Outdoor location required' : 'Live location required') : null,
        requirePhoto ? 'Selfie required' : null,
      ].filter(Boolean).join(' - ') || 'Submit your attendance'

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
        <NoticeAlertCard
          open={Boolean(notice)}
          variant={notice?.variant}
          title={notice?.title}
          message={notice?.message}
          onConfirm={closeNotice}
        />
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className={clsx('grid h-10 w-10 place-items-center rounded-xl',
              isCheckIn ? 'bg-emerald-100 dark:bg-emerald-950/50' : 'bg-amber-100 dark:bg-amber-950/50')}>
              {isCheckIn ? <Clock size={20} className="text-emerald-600" /> : <LogOut size={20} className="text-amber-600" />}
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100">{isCheckIn ? 'Check In' : 'Check Out'}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            </div>
          </div>
          <button
            className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            onClick={onClose}
            type="button"
          >
            <X size={17} />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5">
          {requireGps && (
            <>
              {!coords && (
                <PermissionCard
                  icon={MapPin}
                  label="Current Location"
                  status={gpsStatus}
                  desc={
                    gpsStatus === 'denied' ? 'Tap to try again'
                      : gpsStatus === 'requesting' ? 'Allow location when asked...'
                        : 'Starting current location...'
                  }
                  onTap={gpsStatus !== 'requesting' ? () => requestGps({ manual: true }) : undefined}
                />
              )}

              {gpsStatus === 'denied' && <LocationHelpCard error={error} onRetry={() => requestGps({ manual: true })} />}

              {coords && (
                <div className="rounded-lg bg-emerald-50 px-3 py-3 text-xs dark:bg-emerald-950/20">
                  <div className="flex items-start gap-2">
                    <MapPin size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-emerald-800 dark:text-emerald-300">Current location</p>
                      {addressLoading ? (
                        <p className="mt-1 text-emerald-700 dark:text-emerald-400">Looking up your address...</p>
                      ) : (
                        <p className="mt-1 leading-relaxed text-emerald-700 dark:text-emerald-400">{address || 'Address unavailable'}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {requirePhoto && (
            needsFaceRegistration ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm dark:border-amber-800/60 dark:bg-amber-950/25">
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
                    <ScanFace size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-amber-900 dark:text-amber-200">តម្រូវឱ្យចុះឈ្មោះផ្ទៃមុខ</p>
                    <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-300/90">
                      គណនីរបស់អ្នកតម្រូវឱ្យផ្ទៀងផ្ទាត់ផ្ទៃមុខ។ សូមចុះឈ្មោះផ្ទៃមុខជាមុនសិន បន្ទាប់មកថតរូបសែលហ្វីដើម្បីបញ្ជូន។
                    </p>
                    <button
                      type="button"
                      onClick={() => setFaceRegisterOpen(true)}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700"
                    >
                      <ScanFace size={14} />
                      ចុះឈ្មោះផ្ទៃមុខឥឡូវនេះ
                    </button>
                  </div>
                </div>
              </div>
            ) : selfieFile && faceStatus === 'verified' ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-950/25">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-500 text-white shadow-sm shadow-emerald-500/30">
                    <ShieldCheck size={20} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">Face Verified</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-50 dark:border-emerald-800/70 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                >
                  <Camera size={14} />
                  Retake
                </button>
              </div>
            ) : (
              <PermissionCard
                icon={Camera}
                label="Selfie Verification"
                status={faceStatus === 'checking' ? 'requesting' : faceStatus === 'failed' ? 'denied' : 'idle'}
                desc={
                  faceStatus === 'checking'
                    ? 'Verifying face...'
                    : faceStatus === 'failed'
                      ? (faceError || 'Face verification failed — tap to try again')
                      : 'Tap to take a selfie'
                }
                onTap={() => setCameraOpen(true)}
              />
            )
          )}

          <div className="flex flex-col items-center justify-center gap-3">
            <button
              onClick={submitAttendance}
              disabled={!canSubmit}
              title={isCheckIn ? 'Submit Check In' : 'Submit Check Out'}
              type="button"
              className={clsx(
                'grid h-16 w-16 place-items-center rounded-full text-white shadow-lg transition disabled:cursor-not-allowed disabled:opacity-50',
                accentClass,
              )}
            >
              {submitting
                ? <Loader2 size={24} className="animate-spin" />
                : <CheckCircle2 size={24} />
              }
            </button>
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {isCheckIn ? 'Submit Check In' : 'Submit Check Out'}
            </span>
          </div>

          {error && gpsStatus !== 'denied' && !notice && (
            <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 p-3.5 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-400">
              <XCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>
      {cameraOpen && (
        <CameraCaptureModal
          title="Take Selfie"
          facingMode="user"
          autoCaptureOnFace
          onClose={() => setCameraOpen(false)}
          onCapture={(file, telemetry) => handleSelfie(file, false, telemetry)}
        />
      )}
      <FaceRegistrationModal
        open={faceRegisterOpen}
        onClose={() => setFaceRegisterOpen(false)}
        onSaved={() => {
          setFaceRegisteredOverride(true)
          setFaceRegisterOpen(false)
        }}
      />
    </div>
  )
}

function LocationHelpCard({ error, onRetry }) {
  const openLocationSettings = () => {
    const userAgent = navigator.userAgent.toLowerCase()
    const isEdge = userAgent.includes('edg/')
    const isChrome = userAgent.includes('chrome') || userAgent.includes('crios')
    const settingsUrl = isEdge ? 'edge://settings/content/location' : isChrome ? 'chrome://settings/content/location' : null

    if (settingsUrl) {
      window.open(settingsUrl, '_blank')
      return
    }

    alert('Open your browser settings and allow Location permission for this site.')
  }

  const steps = [
    'Chrome / Edge: tap the lock icon beside the address, set Location to Allow, then refresh.',
    'Android: Settings > Location on, then App permissions > browser > Allow location.',
    'iPhone: Settings > Privacy & Security > Location Services on, then Safari/Chrome > Allow.',
  ]

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900 shadow-sm dark:border-amber-900/50 dark:bg-amber-950/25 dark:text-amber-200">
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
          <Navigation size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-bold">Turn on location to continue</p>
          <p className="mt-1 text-sm leading-5 text-amber-800 dark:text-amber-200/90">
            {error || 'Location permission is blocked for this site.'}
          </p>
          <div className="mt-3 space-y-2 text-xs leading-5 text-amber-800 dark:text-amber-100/90">
            {steps.map((step) => (
              <p key={step} className="rounded-lg bg-white/60 px-3 py-2 dark:bg-slate-950/25">{step}</p>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openLocationSettings}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700"
            >
              <Navigation size={15} />
              Open Location Settings
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-amber-300 bg-white/70 px-4 text-sm font-semibold text-amber-800 shadow-sm transition hover:bg-white dark:bg-slate-950/20 dark:text-amber-100"
            >
              <MapPin size={15} />
              Try Again
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function PermissionCard({ icon: Icon, label, desc, status, onTap }) {
  const style = {
    granted: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-400',
    denied: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-400',
    requesting: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-400',
    skipped: 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
    idle: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  }[status] || ''

  return (
    <button type="button" onClick={onTap} disabled={!onTap} className={clsx('w-full rounded-xl border p-4 text-left transition', style, onTap && 'hover:scale-[1.01]')}>
      <div className="flex items-center gap-3">
        <Icon size={18} />
        <div>
          <p className="text-sm font-bold">{label}</p>
          <p className="text-xs opacity-80">{desc}</p>
        </div>
      </div>
    </button>
  )
}
