import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Loader2, RotateCcw, ScanFace, ShieldCheck, X } from 'lucide-react'
import clsx from 'clsx'
import { detectFaceInLiveFrame, preloadFaceDetector } from '../../utils/faceDetection'
import { detectPhonePhotoSpoofInVideo } from '../../utils/selfieSpoofDetection'
import { faceService } from '../../services/api'
import { apiError } from '../../utils/format'

const STEPS = [
  { key: 'center', title: 'Front Face', hint: 'មុខត្រង់ — សូមមើលត្រង់ទៅកាន់កាមេរ៉ា' },
  { key: 'left', title: 'Turn Left', hint: 'ងាកឆ្វេង — សូមផ្លាស់ទី ឬងាកមុខទៅឆ្វេងបន្តិច' },
  { key: 'right', title: 'Turn Right', hint: 'ងាកស្តាំ — សូមផ្លាស់ទី ឬងាកមុខទៅស្តាំបន្តិច' },
]

const SAMPLE_MS = 180
const TURN_THRESHOLD = 0.04

export default function FaceRegistrationModal({ open, onClose, onSaved, employeeId = null }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const busyRef = useRef(false)
  const baselineXRef = useRef(null)
  const samplesRef = useRef([])
  const stepIdxRef = useRef(0)
  const doneRef = useRef(false)

  const [cameraStatus, setCameraStatus] = useState('starting')
  const [stepIdx, setStepIdx] = useState(0)
  const [capturedCount, setCapturedCount] = useState(0)
  const [liveHint, setLiveHint] = useState('Initializing camera...')
  const [saving, setSaving] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [error, setError] = useState('')

  const resetFlow = useCallback(() => {
    busyRef.current = false
    baselineXRef.current = null
    samplesRef.current = []
    stepIdxRef.current = 0
    doneRef.current = false
    setStepIdx(0)
    setCapturedCount(0)
    setSaving(false)
    setCompleted(false)
    setError('')
    setLiveHint(STEPS[0].hint)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false

    const start = async () => {
      resetFlow()
      setCameraStatus('starting')
      preloadFaceDetector()
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 540 } },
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
        setCameraStatus('ready')
        setLiveHint(STEPS[0].hint)
      } catch (err) {
        setCameraStatus('error')
        setError(err?.message || 'Camera access was denied.')
      }
    }

    start()
    return () => {
      cancelled = true
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [open, resetFlow])

  useEffect(() => {
    if (!open || cameraStatus !== 'ready' || doneRef.current) return undefined

    let cancelled = false

    const tick = async () => {
      if (cancelled || busyRef.current || doneRef.current) return
      const video = videoRef.current
      if (!video || video.readyState < 2) return

      busyRef.current = true
      try {
        const spoof = detectPhonePhotoSpoofInVideo(video)
        if (spoof.suspicious) {
          setLiveHint('Use your real face, not a photo or screen')
          return
        }

        const result = await detectFaceInLiveFrame(video)
        if (cancelled || doneRef.current) return

        if (!result.detected || !result.metrics) {
          setLiveHint(result.reason === 'multiple_faces' ? 'Only one face allowed in frame' : 'Center your face inside the frame')
          return
        }

        if ((result.livenessScore !== null && result.livenessScore < 0.38) || (result.antispoofScore !== null && result.antispoofScore < 0.38)) {
          setLiveHint('សូមប្រាកដថាមុខមានពន្លឺគ្រប់គ្រាន់')
          return
        }

        if (!result.embedding || result.embedding.length < 64) {
          setLiveHint('សូមនៅស្ងៀម កំពុងស្កេនមុខ...')
          return
        }

        const idx = stepIdxRef.current
        const step = STEPS[idx]
        const { centerX, centerY } = result.metrics
        const centered = centerX >= 0.25 && centerX <= 0.75 && centerY >= 0.22 && centerY <= 0.75

        if (idx === 0) {
          if (!centered) {
            setLiveHint('សូមដាក់មុខឱ្យចំកណ្តាលស៊ុម')
            return
          }
          baselineXRef.current = centerX
        } else {
          const base = baselineXRef.current ?? 0.5
          // Video is visually mirrored (-scale-x-100): moving visually left increases raw centerX
          const visualDx = -(centerX - base)
          if (step.key === 'left' && visualDx > -TURN_THRESHOLD) {
            setLiveHint(step.hint)
            return
          }
          if (step.key === 'right' && visualDx < TURN_THRESHOLD) {
            setLiveHint(step.hint)
            return
          }
        }

        const nextSamples = [
          ...samplesRef.current,
          { label: step.key, embedding: result.embedding, model_version: 'human-faceres-1' },
        ]
        samplesRef.current = nextSamples
        setCapturedCount(nextSamples.length)
        setError('')

        if (idx < STEPS.length - 1) {
          const nextIdx = idx + 1
          stepIdxRef.current = nextIdx
          setStepIdx(nextIdx)
          setLiveHint(STEPS[nextIdx].hint)
          return
        }

        // All 3 samples captured -> auto-save immediately
        doneRef.current = true
        setSaving(true)
        setLiveHint('កំពុងរក្សាទុកទិន្នន័យមុខ...')
        const saved = await faceService.register({
          ...(employeeId ? { employee_id: employeeId } : {}),
          samples: nextSamples,
        })
        if (cancelled) return
        setCompleted(true)
        setSaving(false)
        setLiveHint('បានចុះឈ្មោះមុខដោយជោគជ័យ!')
        window.setTimeout(() => {
          if (!cancelled) onSaved?.(saved)
        }, 700)
      } catch (err) {
        doneRef.current = false
        setSaving(false)
        setError(apiError(err))
      } finally {
        busyRef.current = false
      }
    }

    const timer = window.setInterval(tick, SAMPLE_MS)
    tick()

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [open, cameraStatus, employeeId, onSaved])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-3 backdrop-blur-sm sm:p-6"
      onClick={() => { if (!saving) onClose() }}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-y-auto rounded-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
              <ScanFace size={20} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white sm:text-base">Face Registration</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {completed ? 'Completed & Saved' : `Step ${Math.min(stepIdx + 1, STEPS.length)} of ${STEPS.length} · ${STEPS[stepIdx]?.title}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="grid h-8 w-8 place-items-center rounded-xl border border-slate-200 text-slate-400 transition hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="relative h-[min(58dvh,420px)] min-h-[300px] w-full shrink-0 overflow-hidden bg-slate-950 sm:h-[440px]">
          <video
            ref={videoRef}
            playsInline
            muted
            className={clsx(
              'h-full w-full -scale-x-100 object-cover transition-opacity duration-300',
              cameraStatus === 'ready' ? 'opacity-100' : 'opacity-25',
            )}
          />

          {cameraStatus === 'starting' && (
            <div className="absolute inset-0 grid place-items-center text-white">
              <div className="flex flex-col items-center gap-2">
                <Loader2 size={28} className="animate-spin text-emerald-400" />
                <span className="text-xs font-semibold text-white/85">Opening camera…</span>
              </div>
            </div>
          )}

          {cameraStatus === 'ready' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className={clsx(
                'h-[76%] w-[68%] rounded-full border-[3px] shadow-[0_0_0_9999px_rgba(0,0,0,0.48)] transition-colors sm:w-[62%]',
                completed ? 'border-emerald-400' : 'border-emerald-400/90',
              )} />
            </div>
          )}

          <div className="absolute left-3.5 top-3.5 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 backdrop-blur-sm">
            <span className={clsx('h-2 w-2 rounded-full', completed ? 'bg-emerald-400' : 'animate-pulse bg-emerald-400')} />
            <span className="text-[10px] font-bold uppercase tracking-wider text-white">
              {completed ? 'Saved' : `${capturedCount}/${STEPS.length}`}
            </span>
          </div>

          <div className="absolute bottom-3.5 left-0 right-0 flex justify-center px-3">
            <span className="inline-flex max-w-[94%] items-center gap-2 rounded-full bg-black/70 px-4 py-1.5 text-center text-xs font-semibold text-white shadow-sm backdrop-blur-sm">
              {(saving || cameraStatus === 'starting') && <Loader2 size={13} className="shrink-0 animate-spin text-emerald-400" />}
              {completed && <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />}
              <span>{liveHint}</span>
            </span>
          </div>
        </div>

        {/* Footer Progress & Status */}
        <div className="space-y-3 p-4 sm:px-5">
          <div className="grid grid-cols-3 gap-2">
            {STEPS.map((step, i) => {
              const done = i < capturedCount
              const active = i === stepIdx && !completed
              return (
                <div
                  key={step.key}
                  className={clsx(
                    'h-1.5 rounded-full transition-colors',
                    done
                      ? 'bg-emerald-500'
                      : active
                        ? 'bg-emerald-300 dark:bg-emerald-700'
                        : 'bg-slate-200 dark:bg-slate-800',
                  )}
                />
              )
            })}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span className="flex-1">{error}</span>
              <button
                type="button"
                onClick={resetFlow}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-rose-700 shadow-2xs dark:bg-slate-900 dark:text-rose-300"
              >
                <RotateCcw size={11} />
                Retry
              </button>
            </div>
          )}

          <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <ShieldCheck size={14} />
            Auto-saves encrypted template once complete
          </div>
        </div>
      </div>
    </div>
  )
}
