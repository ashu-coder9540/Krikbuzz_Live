import { useEffect, useRef, useState } from 'react'
import type { Scorecard, Statistics } from '../types/scorecard.types'

interface Resource<T> { data?: T; revision?: string; error?: string }

// One worker per open report. If the match advances during a request,
// replace the pending revision, never build a queue of individual balls.
export function useMatchReport<T extends Scorecard | Statistics>(
  id: string, active: boolean, sequence: number, revision: string,
  load: (id: string, signal: AbortSignal) => Promise<T>,
) {
  const [resource, setResource] = useState<Resource<T>>({})
  const [attempt, setAttempt] = useState(0)
  const request = useRef<(key: string, seq: number) => void>(() => {})

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const { signal } = controller
    let pending: { key: string; seq: number } | undefined
    let running = false
    let timer: number | undefined

    async function execute() {
      if (!pending || signal.aborted) return
      const { key, seq } = pending
      pending = undefined
      running = true
      try {
        const data = await load(id, signal)
        if (signal.aborted || pending) return
        if (data.matchId !== id || ('lastEventSequence' in data && data.lastEventSequence < seq)) {
          throw new Error('Outdated response')
        }
        setResource({ data, revision: key })
      } catch {
        if (!signal.aborted && !pending) {
          setResource(previous => ({ ...previous, error: 'Could not refresh this report. Values may be outdated.' }))
        }
      } finally {
        running = false
        if (pending && !signal.aborted) timer = window.setTimeout(execute, 150)
      }
    }

    request.current = (key, seq) => {
      const scheduled = !!pending || running
      pending = { key, seq }
      if (!scheduled) timer = window.setTimeout(execute, 120)
    }
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [active, id, load])

  useEffect(() => {
    if (active && resource.revision !== revision) request.current(revision, sequence)
  }, [active, revision, sequence, resource.revision, attempt])

  return {
    ...resource,
    refreshing: !resource.error && resource.revision !== revision,
    retry: () => {
      setResource(old => ({ data: old.data }))
      setAttempt(n => n + 1)
    },
  }
}
