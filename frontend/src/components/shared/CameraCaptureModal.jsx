import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, CheckCircle2, Lightbulb, Loader2, ScanFace, ShieldCheck, X } from 'lucide-react'
import clsx from 'clsx'
import { detectFaceInLiveFrame } from '../../utils/faceDetection'
import { detectPhonePhotoSpoofInVideo } from '../../utils/selfieSpoofDetection'

const CAMERA_VIDEO_CONSTRAINTS = {
  width: { ideal: 1280, max: 1280 },
  height: { ideal: 960, max: 960 },
}

const MAX_CAPTURE_SIDE = 960
const LIVE_FACE_SAMPLE_MS = 280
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
  subtitle = 'Look at the camera',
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

    onCapture(new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }))
  }, [canCapture, isFront, onCapture])

  useEffect(() => {
    let cancelled = false
    autoCaptureDoneRef.current = false
    liveFaceStartRef.current = null

    async function startCamera() {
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

        const spoofResult = detectPhonePhotoSpoofInVideo(video)
        if (spoofResult.suspicious) {
          liveFaceStartRef.current = null
          stepIndex = 0
          setLiveFaceStatus('checking')
          setLiveFaceMessage('កុំប្រើរូបមុខពីទូរស័ព្ទ ក្រដាស ឬអេក្រង់ផ្សេង។')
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
        if (elapsed < 250 || !checkChallengePassed(activeStep, liveFaceStartRef.current, result.metrics)) {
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
        }, 120)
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
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-6">
      <style>{SCAN_STYLES}</style>

      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 md:grid md:max-w-3xl md:grid-cols-[1.25fr_0.95fr] md:rounded-2xl">
        {/* Mobile Header */}
        <div className="flex items-center justify-between px-5 py-3.5 md:hidden">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
              <ScanFace size={22} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <X size={16} />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-950 md:aspect-auto md:min-h-[420px]">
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
              <div className="absolute h-[60%] w-[65%] rounded-[3rem] shadow-[0_0_0_9999px_rgba(0,0,0,0.48)] md:h-[68%] md:w-[54%]" />
              <div className="relative h-[60%] w-[65%] md:h-[68%] md:w-[54%]">
                <span className="absolute left-0 top-0 block h-10 w-10 rounded-tl-[2.2rem] border-l-[3px] border-t-[3px] border-emerald-400" />
                <span className="absolute right-0 top-0 block h-10 w-10 rounded-tr-[2.2rem] border-r-[3px] border-t-[3px] border-emerald-400" />
                <span className="absolute bottom-0 left-0 block h-10 w-10 rounded-bl-[2.2rem] border-b-[3px] border-l-[3px] border-emerald-400" />
                <span className="absolute bottom-0 right-0 block h-10 w-10 rounded-br-[2.2rem] border-b-[3px] border-r-[3px] border-emerald-400" />
                {(!autoCaptureOnFace || liveFaceStatus !== 'passed') && (
                  <div className="face-scan-line absolute inset-x-5 h-[2px] bg-gradient-to-r from-transparent via-emerald-400 to-transparent" />
                )}
              </div>
            </div>
          )}

          {status === 'ready' && (
            <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 backdrop-blur-sm">
              <span className="live-dot h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-white">Live</span>
            </div>
          )}

          {status === 'ready' && (
            <div className="absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-white/85 backdrop-blur-sm">
              Front
            </div>
          )}

          {status === 'ready' && (
            <div className="absolute bottom-4 left-0 right-0 flex justify-center">
              <span className="flex max-w-[92%] items-center gap-2 rounded-full bg-black/60 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-sm sm:text-sm">
                {statusIcon}
                <span className="truncate">{autoCaptureOnFace ? liveFaceMessage : 'Position your face in the frame'}</span>
              </span>
            </div>
          )}

          {status === 'starting' && (
            <div className="absolute inset-0 grid place-items-center text-white">
              <div className="flex flex-col items-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 backdrop-blur-sm">
                  <Loader2 size={26} className="animate-spin text-emerald-400" />
                </div>
                <p className="text-sm font-semibold text-white/90">Opening camera...</p>
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="grid h-full min-h-[260px] place-items-center bg-slate-950 p-6 text-center">
              <div>
                <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-rose-500/20">
                  <Camera size={26} className="text-rose-400" />
                </div>
                <p className="font-semibold text-white">Could not open camera</p>
                <p className="mt-2 text-xs text-white/60 sm:text-sm">{error}</p>
              </div>
            </div>
          )}
        </div>

        {/* Right Panel (Desktop) / Bottom Controls (Mobile) */}
        <div className="flex flex-col justify-between p-5 md:border-l md:border-slate-100 md:p-6 dark:md:border-slate-800">
          {/* Desktop Header */}
          <div className="hidden items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800 md:flex">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                <ScanFace size={22} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-950 dark:text-white">{title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid h-8 w-8 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <X size={16} />
            </button>
          </div>

          {/* Capture / Auto-Capture Controls */}
          <div className="my-auto py-2 md:py-5">
            <div className="flex items-center justify-between md:flex-col md:gap-4">
              <div className="h-12 w-12 md:hidden" aria-hidden="true" />

              {autoCaptureOnFace ? (
                <div className="flex flex-col items-center gap-2 text-center">
                  <div
                    aria-live="polite"
                    className={clsx(
                      'grid h-16 w-16 place-items-center rounded-full text-white shadow-lg transition md:h-20 md:w-20',
                      liveFaceStatus === 'passed'
                        ? 'bg-emerald-500 shadow-emerald-500/40'
                        : 'bg-slate-700 shadow-slate-900/30',
                    )}
                  >
                    {status === 'starting'
                      ? <Loader2 size={26} className="animate-spin" />
                      : liveFaceStatus === 'passed' ? <CheckCircle2 size={26} /> : <ScanFace size={26} />
                    }
                  </div>
                  <p className="hidden text-xs font-medium text-slate-500 dark:text-slate-400 md:block">
                    {liveFaceStatus === 'passed' ? 'Capturing automatically…' : 'Auto-capture active when face is detected'}
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => capture()}
                  disabled={!canCapture}
                  title="Capture selfie"
                  className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 transition hover:bg-emerald-700 active:scale-95 disabled:opacity-50 md:h-11 md:w-full md:gap-2 md:rounded-xl md:text-sm md:font-bold"
                >
                  {status === 'starting'
                    ? <Loader2 size={24} className="animate-spin md:h-[18px] md:w-[18px]" />
                    : <Camera size={24} className="md:h-[18px] md:w-[18px]" />
                  }
                  <span className="hidden md:inline">Capture Selfie</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowTips((v) => !v)}
                className="flex flex-col items-center gap-1 md:hidden"
              >
                <div className={clsx(
                  'grid h-11 w-11 place-items-center rounded-full transition',
                  showTips
                    ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                )}>
                  <Lightbulb size={18} />
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Tips</span>
              </button>
            </div>

            {/* Tips: collapsible on mobile, always visible on desktop */}
            <ul className={clsx(
              'mt-4 space-y-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/50',
              showTips ? 'block' : 'hidden md:block',
            )}>
              <li className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                <Lightbulb size={12} className="text-emerald-500" />
                Quick Tips
              </li>
              {TIPS.map((tip) => (
                <li key={tip} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  {tip}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-3 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-3 text-xs font-medium text-emerald-600 dark:border-slate-800 dark:text-emerald-400">
            <ShieldCheck size={15} />
            Your photo is used only for verification
          </div>
        </div>
      </div>
    </div>
  )
}
