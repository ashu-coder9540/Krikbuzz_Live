import { useEffect, useState } from 'react'

// Clamp resynchronization to the earliest deadline for this opportunity.
// The caller keys the form by opportunity ID.
export function useCountdown(deadline: number, expiryOnly = false) {
  const [end, setEnd] = useState(deadline)
  if (deadline < end) setEnd(deadline)
  const [cutoff] = useState(() => performance.now() + deadline - Date.now())
  const [remaining, setRemaining] = useState(() => Math.max(0, deadline - Date.now()))
  useEffect(() => {
    let timer: number | undefined
    const tick = () => {
      window.clearTimeout(timer)
      const left = Math.max(0, Math.ceil(Math.min(end - Date.now(), cutoff - performance.now())))
      setRemaining(old => Math.min(old, left))
      if (left && !document.hidden) timer = window.setTimeout(tick, expiryOnly ? left : (left % 1000) || 1000)
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [end, cutoff, expiryOnly])
  const seconds = Math.ceil(remaining / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    expired: !seconds, urgent: seconds <= 5,
    time: (seconds >= 3600 ? Math.floor(seconds / 3600) + ':' : '') +
      pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60),
    isClosed: () => !seconds || Date.now() >= end || performance.now() >= cutoff,
  }
}
