import { useEffect, useRef, useState } from 'react'
import { trackingService } from '../services/trackingService'

const QUEUE_STORAGE_KEY = 'gps_pending_queue_v1'
const UPDATE_INTERVAL_MS = 30000

function readQueue() {
  try {
    const parsed = JSON.parse(localStorage.getItem(QUEUE_STORAGE_KEY) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeQueue(items) {
  try {
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(items.slice(-200)))
  } catch {
    // Ignore storage quota errors.
  }
}

function isSamePoint(a, b) {
  if (!a || !b) return false
  return Math.abs(a.latitude - b.latitude) < 0.00001 && Math.abs(a.longitude - b.longitude) < 0.00001
}

export function useLiveGpsTracking({ enabled, todayAttendance }) {
  const attendanceId = todayAttendance?.id ?? null
  const isShiftOpen = Boolean(enabled && attendanceId && todayAttendance?.check_in_at && !todayAttendance?.check_out_at)

  const [status, setStatus] = useState('idle') // idle | requesting | tracking | denied | unavailable | offline
  const [lastPoint, setLastPoint] = useState(null)
  const [pendingCount, setPendingCount] = useState(() => readQueue().length)
  const [error, setError] = useState('')

  const startedAttendanceRef = useRef(null)
  const activeAttendanceRef = useRef(null)
  const lastSentAtRef = useRef(0)
  const lastSentPointRef = useRef(null)
  const lastKnownPointRef = useRef(null)
  const syncingRef = useRef(false)

  const flushQueue = async (targetAttendanceId) => {
    if (syncingRef.current || !navigator.onLine) return
    const queue = readQueue()
    if (queue.length === 0) return

    const matching = queue.filter((item) => !targetAttendanceId || item.attendance_id === targetAttendanceId)
    if (matching.length === 0) return

    syncingRef.current = true
    try {
      await trackingService.sendLocation({
        attendance_id: matching[0].attendance_id,
        locations: matching.map(({ latitude, longitude, accuracy, recorded_at }) => ({
          latitude,
          longitude,
          accuracy,
          recorded_at,
        })),
      })
      const remaining = readQueue().filter((item) => item.attendance_id !== matching[0].attendance_id)
      writeQueue(remaining)
      setPendingCount(remaining.length)
    } catch {
      // Keep queued points for next retry.
    } finally {
      syncingRef.current = false
    }
  }

  useEffect(() => {
    const prevAttendanceId = activeAttendanceRef.current
    if (!isShiftOpen && prevAttendanceId) {
      const finalPoint = lastKnownPointRef.current
      trackingService.stop({
        attendance_id: prevAttendanceId,
        ...(finalPoint ? {
          latitude: finalPoint.latitude,
          longitude: finalPoint.longitude,
          accuracy: finalPoint.accuracy,
          recorded_at: finalPoint.recorded_at,
        } : {}),
      }).catch(() => {})
      activeAttendanceRef.current = null
      startedAttendanceRef.current = null
      setStatus('idle')
      setError('')
    }
  }, [isShiftOpen])

  useEffect(() => {
    if (!isShiftOpen || !attendanceId) return undefined

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unavailable')
      setError('GPS is not supported on this browser.')
      return undefined
    }

    activeAttendanceRef.current = attendanceId
    setStatus('requesting')
    setError('')

    const handleOnline = () => {
      flushQueue(attendanceId)
    }
    window.addEventListener('online', handleOnline)

    const sendOrQueuePoint = async (point, force = false) => {
      const nowMs = Date.now()
      const elapsed = nowMs - lastSentAtRef.current
      if (!force && elapsed < UPDATE_INTERVAL_MS) return
      if (!force && isSamePoint(lastSentPointRef.current, point) && elapsed < UPDATE_INTERVAL_MS * 2) return

      lastSentAtRef.current = nowMs
      lastSentPointRef.current = point

      if (startedAttendanceRef.current !== attendanceId) {
        try {
          await trackingService.start({
            attendance_id: attendanceId,
            latitude: point.latitude,
            longitude: point.longitude,
            accuracy: point.accuracy,
            recorded_at: point.recorded_at,
          })
          startedAttendanceRef.current = attendanceId
          setStatus('tracking')
          flushQueue(attendanceId)
          return
        } catch {
          // Fall through to queue if offline or network failed.
        }
      }

      if (!navigator.onLine) {
        const nextQueue = [...readQueue(), { attendance_id: attendanceId, ...point }]
        writeQueue(nextQueue)
        setPendingCount(nextQueue.length)
        setStatus('offline')
        return
      }

      try {
        await trackingService.sendLocation({
          attendance_id: attendanceId,
          ...point,
        })
        setStatus('tracking')
        flushQueue(attendanceId)
      } catch (err) {
        if (!err?.response) {
          const nextQueue = [...readQueue(), { attendance_id: attendanceId, ...point }]
          writeQueue(nextQueue)
          setPendingCount(nextQueue.length)
          setStatus('offline')
        }
      }
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const point = {
          latitude: Number(position.coords.latitude.toFixed(7)),
          longitude: Number(position.coords.longitude.toFixed(7)),
          accuracy: position.coords.accuracy ? Number(position.coords.accuracy.toFixed(2)) : null,
          recorded_at: new Date(position.timestamp || Date.now()).toISOString(),
        }
        lastKnownPointRef.current = point
        setLastPoint(point)
        setError('')
        const isFirst = startedAttendanceRef.current !== attendanceId
        sendOrQueuePoint(point, isFirst)
      },
      (geoErr) => {
        if (geoErr?.code === 1) {
          setStatus('denied')
          setError('Location permission denied.')
        } else {
          setStatus('unavailable')
          setError('GPS signal unavailable.')
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000,
      },
    )

    return () => {
      window.removeEventListener('online', handleOnline)
      navigator.geolocation.clearWatch(watchId)
    }
  }, [isShiftOpen, attendanceId])

  return {
    isActive: isShiftOpen,
    status,
    lastPoint,
    pendingCount,
    error,
  }
}
