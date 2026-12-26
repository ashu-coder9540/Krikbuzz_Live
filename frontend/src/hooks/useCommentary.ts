import { useContext, useEffect, useState } from 'react'
import { SocketContext } from '../context/socket-context'
import type { CommentaryUpdate } from '../types/socket.types'
import { fetchCommentary } from '../services/match.service'
import type { Delivery, Innings } from '../types/scorecard.types'
import { mergeDeliveries, pageSize } from '../utils/deliveries'

interface Page { rows: Delivery[]; floor: number; end: number }

// The API pages forward from an exclusive cursor. Find the innings boundary
// once, then request exact, non-overlapping windows backwards from the end.
export async function readWindow(id: string, innings: Innings, last: number,
  secondStarted: boolean, signal: AbortSignal, end?: number, floor = 0): Promise<Page> {
  let upper = end ?? last
  if (end == null && secondStarted) {
    const [first] = await fetchCommentary(id, 2, 0, 1, signal)
    const boundary = first ? first.sequenceNumber - 1 : last
    if (innings === 1) upper = Math.min(last, boundary)
    else floor = boundary
  }
  const after = Math.max(floor, upper - pageSize)
  const rows = upper > after ? await fetchCommentary(id, innings, after, upper - after, signal) : []
  return { rows: mergeDeliveries([], rows.filter(b => b.sequenceNumber <= upper), innings), floor, end: upper }
}

export function useCommentary(id: string, innings: Innings, sequence: number,
  secondStarted: boolean, recent: Delivery[]) {
  // The parent keys this hook's panel by match and innings.
  const [anchor, setAnchor] = useState(() => ({ last: sequence, secondStarted }))
  const [cursor, setCursor] = useState<{ end: number; floor: number; ceiling: number }>()
  const [page, setPage] = useState<Page>()
  const [live, setLive] = useState<Delivery[]>([])
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const socket = useContext(SocketContext)?.socket
  const [updates, setUpdates] = useState<CommentaryUpdate[]>([])
  useEffect(() => {
    if (!socket) return
    function patch(update: CommentaryUpdate) {
      if (update.cycleId !== id) return
      setUpdates(old => [...old.filter(v => v.sequenceNumber !== update.sequenceNumber), update].slice(-60))
    }
    function recover() {
      if (!cursor) setAnchor({ last: sequence, secondStarted })
      retry(n => n + 1)
    }
    socket.on('match:commentary:update', patch)
    socket.on('connect', recover)
    return () => {
      socket.off('match:commentary:update', patch)
      socket.off('connect', recover)
    }
  }, [socket, id, cursor, sequence, secondStarted])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    queueMicrotask(async () => {
      if (signal.aborted) return
      try {
        const result = await readWindow(id, innings, anchor.last, anchor.secondStarted,
          signal, cursor?.end, cursor?.floor)
        if (!signal.aborted) setPage(result)
      } catch {
        if (!signal.aborted) setFailed(true)
      }
    })
    return () => controller.abort()
  }, [id, innings, anchor, cursor, attempt])

  useEffect(() => {
    if (cursor || !recent.length) return
    let active = true
    queueMicrotask(() => {
      if (active) setLive(previous => mergeDeliveries(previous, recent, innings))
    })
    return () => { active = false }
  }, [recent, innings, cursor])

  const rows = cursor ? page?.rows ?? [] : mergeDeliveries(page?.rows ?? [], live, innings)
  const oldest = rows.at(-1)?.sequenceNumber
  const latest = innings === 1 && secondStarted ? cursor?.ceiling ?? page?.end ?? sequence : sequence
  function navigate(end?: number) {
    setFailed(false)
    setPage(undefined)
    if (end == null) {
      setLive([])
      setAnchor({ last: sequence, secondStarted })
      setCursor(undefined)
    } else setCursor({ end, floor: page?.floor ?? 0, ceiling: latest })
  }
  return {
    rows: rows.map(row => {
      const update = updates.find(v => v.sequenceNumber === row.sequenceNumber)
      return update ? { ...row, commentary: update.commentary, commentarySource: update.commentarySource } : row
    }), failed, loading: !failed && !page,
    retry: () => { setFailed(false); retry(n => n + 1) },
    older: page && oldest && oldest > page.floor + 1 ? () => navigate(oldest - 1) : null,
    newer: cursor && page && cursor.end + pageSize < latest ? () => navigate(cursor.end + pageSize) : null,
    latest: cursor ? () => navigate() : null,
  }
}
