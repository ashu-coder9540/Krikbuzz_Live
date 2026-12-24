import type { MatchBallPayload } from '../types/socket.types'
import type { Delivery } from '../types/scorecard.types'
import { delivery, historyLimit, snapshot, type LiveMatch } from '../utils/liveMatchReducer'
import { api } from './api'
import { fetchScorecard, fetchSummary } from './match.service'

type StoredBall = Omit<MatchBallPayload, 'timestamp' | 'deliveryNotation' | 'matchVersion'> & { createdAt: string }
interface EventPage {
  items: StoredBall[]
  pagination: { nextAfterSequence: number; hasMore: boolean }
}

// Fix the upper bound at the summary commit. Live traffic goes into the room buffer.
async function recoverHistory(previous: LiveMatch, target: number, signal: AbortSignal) {
  const { matchId } = previous
  let cursor = previous.lastContiguousSequence
  const rows: Delivery[] = []
  const ids = new Map(previous.history.map(row => [row.eventId, row.sequenceNumber]))
  for (let page = 0; cursor < target && page < 12; page++) {
    const limit = Math.min(50, target - cursor)
    const response = await api.get<{ data: EventPage }>('/matches/' + encodeURIComponent(matchId) + '/events', {
      params: { afterSequence: cursor, limit }, signal,
    })
    signal.throwIfAborted()
    const { items, pagination } = response.data.data
    const before = cursor
    for (const ball of items) {
      if (ball.matchId !== matchId || !ball.eventId) throw new Error('Invalid delivery')
      const known = ids.get(ball.eventId)
      if (known === ball.sequenceNumber && known <= cursor) continue
      if (ball.sequenceNumber !== cursor + 1 || (known != null && known !== ball.sequenceNumber)) {
        throw new Error('History gap')
      }
      ids.set(ball.eventId, ++cursor)
      rows.push(delivery({ ...ball, timestamp: ball.createdAt,
        deliveryNotation: ball.overNumber + '.' + ball.ballNumber }))
      if (rows.length > historyLimit) rows.shift()
      if (cursor === target) break
    }
    if (cursor === before || (cursor < target && (!pagination.hasMore || pagination.nextAfterSequence !== cursor))) {
      throw new Error('History unavailable')
    }
  }
  if (cursor < target) throw new Error('Recovery page limit reached')
  return rows
}

export async function reconcile(id: string, previous: LiveMatch | null, withCard: boolean, signal: AbortSignal) {
  const summary = await fetchSummary(id, signal)
  signal.throwIfAborted()
  if (!Number.isSafeInteger(summary.matchVersion) || !Number.isSafeInteger(summary.lastEventSequence) ||
      (previous && (summary.matchVersion < previous.matchVersion || summary.lastEventSequence < previous.lastEventSequence))) {
    throw new Error('Outdated summary')
  }
  if (!previous) return snapshot(summary, null)

  const rows = await recoverHistory(previous, summary.lastEventSequence, signal).catch(() => null)
  signal.throwIfAborted()
  const match = snapshot(summary, previous, rows ?? [], !rows)
  if (withCard) {
    const card = await fetchScorecard(id, signal)
    if (card.matchId !== id || !(card.matchVersion >= summary.matchVersion) ||
        !(card.lastEventSequence >= summary.lastEventSequence)) throw new Error('Outdated scorecard')
    match.recoveredScorecard = card
  }
  return match
}
