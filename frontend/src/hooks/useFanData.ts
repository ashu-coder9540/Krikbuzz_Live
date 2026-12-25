import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { isAxiosError } from 'axios'

export function fanError(error: unknown) {
  const code = isAxiosError(error) ? error.response?.status : undefined
  if (code === 401) return 'Your session expired. Please sign in again.'
  if (code === 403) return 'Only fan accounts can submit predictions.'
  if (code === 429) return 'Too many requests. Please wait and try again.'
  return 'Could not load the latest data. Check your connection.'
}

// A changed key immediately hides old data. Same-key refreshes preserve the current view.
export function useFanData<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>, revision: number | string = 0) {
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>()
  // Forget the previous owner/filter even if a later render returns to the same key.
  if (result && result.key !== key) setResult(undefined)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt(n => n + 1), [])
  const execute = useEffectEvent(load)
  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    const { signal } = controller
    queueMicrotask(async () => {
      if (signal.aborted) return
      try {
        const data = await execute(signal)
        if (!signal.aborted) setResult({ key, data })
      } catch (error) {
        if (!signal.aborted) setResult(old => ({
          key, data: old?.key === key ? old.data : undefined, error: fanError(error),
        }))
      }
    })
    return () => controller.abort()
  }, [key, attempt, revision])
  return { ...(result?.key === key ? result : {}), retry }
}
