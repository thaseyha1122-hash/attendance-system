import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, CheckCircle2, Lightbulb, Loader2, ScanFace, ShieldCheck, X } from 'lucide-react'
import clsx from 'clsx'
import { detectFaceInLiveFrame, preloadFaceDetector } from '../../utils/faceDetection'
import { detectPhonePhotoSpoofInVideo } from '../../utils/selfieSpoofDetection'

const CAMERA_VIDEO_CONSTRAINTS = {
  width: { ideal: 720, max: 1280 },
  height: { ideal: 540, max: 960 },
}

const MAX_CAPTURE_SIDE = 960
const LIVE_FACE_SAMPLE_MS = 150
const ACTION_MOVE_X = 0.045
const ACTION_SIZE_CHANGE = 0.10
const CENTER_MIN_X = 0.25
const CENTER_MAX_X = 0.75
const CENTER_MIN_Y = 0.22
const CENTER_MAX_Y = 0.75

const CHALLENGE_LABELS = {
  left: 'សូមផ្លាស់ទី ឬងាកមុខទៅឆ្វេងបន្តិច',
  right: 'សូមផ្លាស់ទី ឬងាកមុខទៅស្តាំបន្តិច',
  closer: 'សូមខិតមុខចូលជិតកាមេរ៉ាបន្តិច',
}

function buildRandomChallenges() {
  const options = ['left', 'right', 'closer']
  return [options[Math.floor(Math.random() * options.length)]]
}

const TIPS = [
  'ដាក់មុខឱ្យចំកណ្តាលកាមេរ៉ា។',
  'ត្រូវប្រាកដថាមុខមានពន្លឺគ្រប់គ្រាន់ពីខាងមុខ។',
  'កុំប្រើរូបមុខពីទូរស័ព្ទ ឬអេក្រង់ផ្សេង។',
  'ដកវ៉ែនតាខ្មៅ ឬមួកដែលបាំងមុខចេញ។',
  'កាន់ទូរស័ព្ទឱ្យនឹងនៅកម្រិតភ្នែក។',
]

const SCAN_STYLES = `
  @keyframes faceScan {
    0%   { top: 2%;  opacity: 0; }
    8%   { opacity: 1; }
    50%  { top: 96%; }
    92%  { opacity: 1; }
    100% { top: 96%; opacity: 0; }
  }
  @keyframes livePulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50%       { opacity: 0.4; transform: scale(0.8); }
  }
  .face-scan-line  { animation: faceScan  2.6s cubic-bezier(0.45, 0, 0.55, 1) infinite; }
  .live-dot        { animation: livePulse 1.4s ease-in-out infinite; }
`

function isFaceCentered(metrics) {
  return metrics
    && metrics.centerX >= CENTER_MIN_X
    && metrics.centerX <= CENTER_MAX_X
    && metrics.centerY >= CENTER_MIN_Y
    && metrics.centerY <= CENTER_MAX_Y
}

export default function CameraCaptureModal({
  title = 'Verify Your Face',
  subtitle = 'សូមមើលទៅកាន់កាមេរ៉ា',
  facingMode = 'user',
  autoCaptureOnFace = false,
  onClose,
  onCapture,
}) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const liveFaceBusyRef = useRef(false)
  const liveFaceStartRef = useRef(null)
  const autoCaptureDoneRef = useRef(false)
  const faceTelemetryRef = useRef(null)
  const [status, setStatus] = useState('starting')
  const [liveFaceStatus, setLiveFaceStatus] = useState(autoCaptureOnFace ? 'checking' : 'idle')
  const [liveFaceMessage, setLiveFaceMessage] = useState(autoCaptureOnFace ? 'ដាក់មុខឱ្យចំកណ្តាលកាមេរ៉ា។' : 'Position your face in the frame')
  const [error, setError] = useState('')
  const [showTips, setShowTips] = useState(false)
  const isFront = facingMode === 'user'
  const canCapture = status === 'ready' && !autoCaptureOnFace

  const capture = useCallback(async (force = false) => {
    const video = videoRef.current
    if (!video || (!force && !canCapture)) return

    const canvas = document.createElement('canvas')
    const sw = video.videoWidth || 1280
    const sh = video.videoHeight || 960
    const scale = Math.min(1, MAX_CAPTURE_SIDE / Math.max(sw, sh))
    canvas.width = Math.max(1, Math.round(sw * scale))
    canvas.height = Math.max(1, Math.round(sh * scale))

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    if (isFront) {
      ctx.translate(canvas.width, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
    if (!blob) return

    onCapture(
      new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }),
      faceTelemetryRef.current,
    )
  }, [canCapture, isFront, onCapture])

  useEffect(() => {
    let cancelled = false
    autoCaptureDoneRef.current = false
    liveFaceStartRef.current = null

    async function startCamera() {
      if (autoCaptureOnFace) preloadFaceDetector()
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error')
        setError('Camera is not available in this browser.')
        return
      }

      streamRef.current?.getTracks().forEach((t) => t.stop())

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, ...CAMERA_VIDEO_CONSTRAINTS },
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }
        if (autoCaptureOnFace) {
          setLiveFaceStatus('checking')
          setLiveFaceMessage('ដាក់មុខឱ្យចំកណ្តាល រួចផ្លាស់ទីមុខបន្តិច។')
        }
        setStatus('ready')
      } catch (ex) {
        setStatus('error')
        setError(ex?.message || 'Camera permission was blocked.')
      }
    }

    startCamera()
    return () => {
      cancelled = true
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [autoCaptureOnFace, facingMode])

  useEffect(() => {
    if (!autoCaptureOnFace || status !== 'ready' || autoCaptureDoneRef.current) return undefined

    let cancelled = false
    const challenges = buildRandomChallenges()
    let stepIndex = 0
    let stepStartedAt = 0

    const checkChallengePassed = (step, start, current) => {
      const dx = current.centerX - start.centerX
      const visualDx = isFront ? -dx : dx
      const sizeGain = (current.boxRatio - start.boxRatio) / Math.max(start.boxRatio, 0.01)

      if (step === 'left' || step === 'left_2') return visualDx <= -ACTION_MOVE_X
      if (step === 'right' || step === 'right_2') return visualDx >= ACTION_MOVE_X
      if (step === 'closer') return sizeGain >= ACTION_SIZE_CHANGE
      return false
    }

    const checkFace = async () => {
      if (cancelled || liveFaceBusyRef.current || autoCaptureDoneRef.current) return

      const video = videoRef.current
      if (!video || video.readyState < 2) return

      liveFaceBusyRef.current = true
      try {
        const result = await detectFaceInLiveFrame(video)
        if (cancelled || autoCaptureDoneRef.current) return

        if (!result.detected) {
          liveFaceStartRef.current = null
          setLiveFaceStatus('checking')
          setLiveFaceMessage(result.reason === 'multiple_faces' ? 'អនុញ្ញាតតែមុខមនុស្សម្នាក់ប៉ុណ្ណោះ។' : 'ដាក់មុខឱ្យចំកណ្តាលកាមេរ៉ា។')
          return
        }

        if (!result.metrics) {
          setLiveFaceStatus('checking')
          setLiveFaceMessage('ដាក់មុខឱ្យច្បាស់ក្នុងស៊ុម។')
          return
        }

        if (result.embedding) {
          faceTelemetryRef.current = {
            embedding: result.embedding,
            livenessScore: result.livenessScore,
            antispoofScore: result.antispoofScore,
          }
        }

        const spoofResult = detectPhonePhotoSpoofInVideo(video)
        if (spoofResult.suspicious) {
          liveFaceStartRef.current = null
          stepIndex = 0
          setLiveFaceStatus('checking')
          setLiveFaceMessage('កុំប្រើរូបមុខពីទូរស័ព្ទ ក្រដាស ឬអេក្រង់ផ្សេង។')
          return
        }

        if (
          (result.livenessScore !== null && result.livenessScore < 0.38)
          || (result.antispoofScore !== null && result.antispoofScore < 0.38)
        ) {
          liveFaceStartRef.current = null
          stepIndex = 0
          setLiveFaceStatus('checking')
          setLiveFaceMessage('សូមប្រើមុខមនុស្សផ្ទាល់ក្រោមពន្លឺច្បាស់។')
          return
        }

        if (!liveFaceStartRef.current) {
          if (!isFaceCentered(result.metrics)) {
            setLiveFaceStatus('checking')
            setLiveFaceMessage('សូមដាក់មុខឱ្យចំកណ្តាលស៊ុមកាមេរ៉ា។')
            return
          }
          liveFaceStartRef.current = result.metrics
          stepStartedAt = Date.now()
          setLiveFaceStatus('checking')
          setLiveFaceMessage(CHALLENGE_LABELS[challenges[stepIndex]])
          return
        }

        const activeStep = challenges[stepIndex]
        const elapsed = Date.now() - stepStartedAt
        if (elapsed < 120 || !checkChallengePassed(activeStep, liveFaceStartRef.current, result.metrics)) {
          setLiveFaceStatus('checking')
          setLiveFaceMessage(CHALLENGE_LABELS[activeStep])
          return
        }

        if (stepIndex < challenges.length - 1) {
          stepIndex += 1
          liveFaceStartRef.current = result.metrics
          stepStartedAt = Date.now()
          setLiveFaceStatus('checking')
          setLiveFaceMessage(CHALLENGE_LABELS[challenges[stepIndex]])
          return
        }

        setLiveFaceStatus('passed')
        setLiveFaceMessage('បានបញ្ជាក់សកម្មភាពមនុស្សផ្ទាល់។ កំពុងថតស្វ័យប្រវត្តិ...')
        autoCaptureDoneRef.current = true
        window.setTimeout(() => {
          if (!cancelled) capture(true)
        }, 50)
      } finally {
        liveFaceBusyRef.current = false
      }
    }

    const interval = window.setInterval(checkFace, LIVE_FACE_SAMPLE_MS)
    checkFace()

    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [autoCaptureOnFace, capture, isFront, status])

  const statusIcon = autoCaptureOnFace
    ? liveFaceStatus === 'passed'
      ? <CheckCircle2 size={14} className="shrink-0 text-emerald-300" />
      : <ScanFace size={14} className="shrink-0 opacity-80" />
    : <ScanFace size={14} className="shrink-0 opacity-80" />

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <style>{SCAN_STYLES}</style>

      <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-y-auto rounded-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <ScanFace size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowTips((v) => !v)}
              aria-label="Quick tips"
              title="Quick tips"
              className={clsx(
                'grid h-9 w-9 place-items-center rounded-xl border transition',
                showTips
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400'
                  : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800',
              )}
            >
              <Lightbulb size={16} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Collapsible Tips */}
        {showTips && (
          <div className="border-b border-slate-100 bg-slate-50/90 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/50">
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              <Lightbulb size={12} className="text-emerald-500" />
              គន្លឹះរហ័ស
            </p>
            <ul className="space-y-1">
              {TIPS.map((tip) => (
                <li key={tip} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Camera Viewport */}
        <div className="relative h-[min(58dvh,420px)] min-h-[300px] w-full shrink-0 overflow-hidden bg-slate-950 sm:h-[440px]">
          {status !== 'error' && (
            <video
              ref={videoRef}
              className={clsx(
                'h-full w-full object-cover transition-opacity duration-500',
                isFront && '-scale-x-100',
                status !== 'ready' ? 'opacity-20' : 'opacity-100',
              )}
              playsInline
              muted
            />
          )}

          {status === 'ready' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className={clsx(
                  'relative h-[76%] w-[68%] rounded-full border-[3px] shadow-[0_0_0_9999px_rgba(2,6,23,0.52)] transition-colors duration-300 sm:w-[62%]',
                  autoCaptureOnFace && liveFaceStatus === 'passed'
                    ? 'border-emerald-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.52),0_0_24px_rgba(52,211,153,0.35)]'
                    : 'border-white/75',
                )}
              >
                {(!autoCaptureOnFace || liveFaceStatus !== 'passed') && (
                  <div className="face-scan-line absolute inset-x-4 h-[2px] bg-gradient-to-r from-transparent via-emerald-400 to-transparent" />
                )}
              </div>
            </div>
          )}

          {status === 'ready' && (
            <div className="absolute left-3.5 top-3.5 flex items-center gap-1.5 rounded-full bg-slate-950/65 px-2.5 py-1 backdrop-blur-md">
              <span className="live-dot h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-[10px] font-bold tracking-wider text-white">ផ្ទាល់</span>
            </div>
          )}

          {status === 'ready' && (
            <div className="absolute right-3.5 top-3.5 rounded-full bg-slate-950/65 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-white/85 backdrop-blur-md">
              {isFront ? 'ខាងមុខ' : 'ខាងក្រោយ'}
            </div>
          )}

          {status === 'ready' && (
            <div className="absolute inset-x-3 bottom-3.5 flex justify-center">
              <div className="flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-slate-950/75 px-4 py-1.5 text-center text-xs font-medium text-white shadow-lg backdrop-blur-md">
                {statusIcon}
                <span>{autoCaptureOnFace ? liveFaceMessage : 'សូមដាក់មុខឱ្យចំកណ្តាលស៊ុម'}</span>
              </div>
            </div>
          )}

          {status === 'starting' && (
            <div className="absolute inset-0 grid place-items-center text-white">
              <div className="flex flex-col items-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 backdrop-blur-sm">
                  <Loader2 size={26} className="animate-spin text-emerald-400" />
                </div>
                <p className="text-sm font-semibold text-white/90">កំពុងបើកកាមេរ៉ា...</p>
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="grid h-full place-items-center bg-slate-950 p-6 text-center">
              <div>
                <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-rose-500/20">
                  <Camera size={26} className="text-rose-400" />
                </div>
                <p className="font-semibold text-white">មិនអាចបើកកាមេរ៉ាបានទេ</p>
                <p className="mt-2 text-xs text-white/60 sm:text-sm">{error}</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="space-y-3 px-5 py-4">
          {autoCaptureOnFace ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-center gap-2.5">
                <div
                  aria-live="polite"
                  className={clsx(
                    'grid h-9 w-9 shrink-0 place-items-center rounded-full text-white transition',
                    liveFaceStatus === 'passed'
                      ? 'bg-emerald-500 shadow-sm shadow-emerald-500/30'
                      : 'bg-emerald-600/90',
                  )}
                >
                  {status === 'starting'
                    ? <Loader2 size={16} className="animate-spin" />
                    : liveFaceStatus === 'passed' ? <CheckCircle2 size={16} /> : <ScanFace size={16} />
                  }
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {liveFaceStatus === 'passed' ? 'បានផ្ទៀងផ្ទាត់មុខ' : 'រួចរាល់សម្រាប់ថតស្វ័យប្រវត្តិ'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {liveFaceStatus === 'passed' ? 'កំពុងថតស្វ័យប្រវត្តិ…' : 'សូមធ្វើតាមការណែនាំក្នុងស៊ុម'}
                  </p>
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                ស្វ័យប្រវត្តិ
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => capture()}
              disabled={!canCapture}
              title="ថតរូប Selfie"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50"
            >
              {status === 'starting' ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}
              ថតរូប Selfie
            </button>
          )}

          <div className="flex items-center justify-center gap-1.5 text-center text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <ShieldCheck size={14} className="shrink-0" />
            រូបភាពរបស់អ្នកត្រូវបានប្រើសម្រាប់ការផ្ទៀងផ្ទាត់តែប៉ុណ្ណោះ
          </div>
        </div>
      </div>
    </div>
  )
}
