import { useCallback, useEffect, useState } from 'react'
import { useSocket } from './useSocket'
import { isAxiosError } from 'axios'
import { fetchMatch, fetchMatches } from '../services/match.service'
import type { Filter, Match, MatchPage } from '../types/match.types'

interface Resource<T> { data?: T; error?: string }
interface Listing extends MatchPage { featured?: Match }

// Pages are keyed by the query, so a new selection cannot display the old page.
function useResource<T>(load: (signal: AbortSignal) => Promise<T>, refresh: boolean) {
  const [resource, setResource] = useState<Resource<T>>({})
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let busy = false
    async function run() {
      if (busy || signal.aborted || document.hidden) return
      busy = true
      try {
        const data = await load(signal)
        if (!signal.aborted) setResource({ data })
      } catch (error) {
        const missing = isAxiosError(error) && error.response?.status === 404
        if (!signal.aborted) setResource(old => ({
          ...old, error: missing ? 'Match not found' : 'Could not update match data',
        }))
      } finally {
        busy = false
      }
    }
    queueMicrotask(run)
    const timer = refresh ? window.setInterval(run, 30000) : undefined
    document.addEventListener('visibilitychange', run)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', run)
    }
  }, [load, refresh, attempt])
  const reload = useCallback(() => retry(n => n + 1), [])
  return { ...resource, reload, retry: () => {
    setResource(old => ({ data: old.data }))
    reload()
  } }
}

function useCycleRefresh(enabled: boolean, reload: () => void) {
  const { socket } = useSocket()
  useEffect(() => {
    if (!enabled) return
    socket.on('demo:cycle', reload)
    socket.on('connect', reload)
    return () => {
      socket.off('demo:cycle', reload)
      socket.off('connect', reload)
    }
  }, [enabled, socket, reload])
}

export function useMatches(filter: Filter, page: number) {
  const load = useCallback(async (signal: AbortSignal): Promise<Listing> => {
    const result = await fetchMatches(filter, page, signal)
    let featured = result.items.find(item => item.publicId === 'demo') ??
      result.items.find(item => item.status === 'live')
    if (filter === 'All' && page === 1 && !featured && result.pagination.totalPages > 1) {
      featured = (await fetchMatches('Live', 1, signal, 1).catch(() => null))?.items[0]
    }
    return { ...result, featured }
  }, [filter, page])
  const pageData = useResource(load, true)
  useCycleRefresh(page === 1 && (filter === 'All' || filter === 'Live'), pageData.reload)
  return pageData
}

export function useMatchDetails(id: string) {
  const load = useCallback((signal: AbortSignal) => fetchMatch(id, signal), [id])
  const match = useResource(load, id === 'demo')
  useCycleRefresh(id === 'demo', match.reload)
  return match
}
