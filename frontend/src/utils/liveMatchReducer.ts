import type { Summary } from '../services/match.service'
import type { Delivery, Scorecard } from '../types/scorecard.types'
import type { MatchBallPayload, BroadcastMatchResult, MatchEvent, MatchWicketPayload } from '../types/socket.types'

export interface LiveMatch extends Omit<Summary, 'result'> {
  result: BroadcastMatchResult
  lastContiguousSequence: number
  scoreSequence: number
  lastEventId: string | null
  history: Delivery[]
  recoveryRevision: number
  recoveredScorecard?: Scorecard
  historyIncomplete: boolean
  latestWicket: MatchWicketPayload | null
  completedOver: number | null
  needsResync: boolean
  seen: MatchEvent['type'][]
}

export function delivery(ball: Omit<MatchBallPayload, 'matchVersion'>): Delivery {
  return {
    sequenceNumber: ball.sequenceNumber, deliveryNotation: ball.deliveryNotation,
    commentary: ball.commentary, eventId: ball.eventId, timestamp: ball.timestamp,
    batterId: ball.batterId, bowlerId: ball.bowlerId, inningsNumber: ball.inningsNumber,
    runs: { total: ball.totalRuns, offBat: ball.runsOffBat, extras: ball.extras },
    wicket: ball.wicket,
  }
}

export const historyLimit = 256

export function snapshot(summary: Summary, previous: LiveMatch | null, recovered: Delivery[] = [],
  historyIncomplete = false): LiveMatch {
  const rows = new Map<number, Delivery>()
  for (const row of [...(previous?.history ?? []), ...recovered, ...summary.recentDeliveries]) {
    rows.set(row.sequenceNumber, { ...rows.get(row.sequenceNumber), ...row })
  }
  const history = [...rows.values()].sort((a, b) => a.sequenceNumber - b.sequenceNumber).slice(-historyLimit)
  return {
    ...summary,
    history, historyIncomplete,
    lastContiguousSequence: historyIncomplete && previous ? previous.lastContiguousSequence : summary.lastEventSequence,
    scoreSequence: summary.lastEventSequence,
    lastEventId: history.at(-1)?.eventId ?? null,
    recoveryRevision: previous ? previous.recoveryRevision + 1 : 0,
    recentDeliveries: history.slice(-6),
    result: {
      type: summary.result.type,
      summary: summary.result.summary,
      winnerTeamId: summary.result.winner?.id ?? null,
    },
    latestWicket: null,
    completedOver: null,
    needsResync: historyIncomplete,
    seen: ['match:ball', 'match:score:update', 'match:status:update'],
  }
}

export function applyEvent(match: LiveMatch, event: MatchEvent): LiveMatch {
  const { matchId, sequenceNumber: seq, matchVersion: version } = event.payload
  if (matchId !== match.matchId || version < match.matchVersion
    || (seq !== null && seq < match.lastEventSequence)) return match

  // A single commit can emit several different notifications.
  const seen = version === match.matchVersion &&
    (seq === null || seq === match.lastEventSequence) ? match.seen : []
  if (seen.includes(event.type)) return match
  if (event.type === 'match:ball' && (event.payload.sequenceNumber <= match.lastContiguousSequence ||
      match.history.some(row => row.eventId === event.payload.eventId))) return match
  const next: LiveMatch = {
    ...match,
    matchVersion: version,
    lastEventSequence: seq ?? match.lastEventSequence,
    needsResync: match.needsResync || (seq !== null && seq > match.lastContiguousSequence + 1)
      || (seq === null && version > match.matchVersion + 1),
    seen: [...seen, event.type],
  }

  if ('score' in event.payload) {
    const { score, inningsNumber } = event.payload
    next.scoreSequence = event.payload.sequenceNumber
    next.currentScore = { runs: score.runs, wickets: score.wickets }
    next.currentOvers = score.overs
    next.currentRunRate = score.currentRunRate
    next.requiredRunRate = score.requiredRunRate
    next.target = score.target
    next.runsRequired = score.runsRequired
    next.remainingLegalBalls = score.remainingLegalBalls
    next.currentInnings = inningsNumber
  }
  if ('status' in event.payload) next.status = event.payload.status
  if ('result' in event.payload && event.payload.result) next.result = event.payload.result
  if (['completed', 'cancelled', 'innings_break'].includes(next.status)) next.currentInnings = null

  switch (event.type) {
    case 'match:score:update': {
      const { strikerId, nonStrikerId, currentBowlerId } = event.payload
      next.currentStriker = strikerId ? { id: strikerId } : null
      next.nonStriker = nonStrikerId ? { id: nonStrikerId } : null
      next.currentBowler = currentBowlerId ? { id: currentBowlerId } : null
      break
    }
    case 'match:ball': {
      const ball = event.payload
      if (ball.sequenceNumber === match.lastContiguousSequence + 1) {
        next.lastContiguousSequence = ball.sequenceNumber
      }
      next.lastEventId = ball.eventId
      next.history = [...match.history.slice(1 - historyLimit), delivery(ball)]
      next.recentDeliveries = next.history.slice(-6)
      break
    }
    case 'match:wicket':
      next.latestWicket = event.payload
      break
    case 'match:over:complete':
      next.completedOver = event.payload.overNumber
      break
  }
  return next
}
