import type { Summary } from '../services/match.service'
import type { BroadcastMatchResult, MatchEvent, MatchWicketPayload } from '../types/socket.types'

export interface LiveMatch extends Omit<Summary, 'result'> {
  result: BroadcastMatchResult
  matchVersion: number | null
  latestWicket: MatchWicketPayload | null
  completedOver: number | null
  needsResync: boolean
  seen: MatchEvent['type'][]
}

export function snapshot(summary: Summary, previous: LiveMatch | null): LiveMatch {
  if (previous && summary.lastEventSequence < previous.lastEventSequence) {
    return { ...previous, needsResync: true }
  }
  return {
    ...summary,
    recentDeliveries: summary.recentDeliveries.slice(-6),
    result: {
      type: summary.result.type,
      summary: summary.result.summary,
      winnerTeamId: summary.result.winner?.id ?? null,
    },
    latestWicket: null,
    completedOver: null,
    matchVersion: previous?.matchVersion ?? null,
    needsResync: false,
    seen: [],
  }
}

export function applyEvent(match: LiveMatch, event: MatchEvent): LiveMatch {
  const { matchId, sequenceNumber: seq, matchVersion: version } = event.payload
  if (matchId !== match.matchId || version < (match.matchVersion ?? -1)
    || (seq !== null && seq < match.lastEventSequence)) return match

  // A single commit can emit several different notifications.
  const seen = version === match.matchVersion &&
    (seq === null || seq === match.lastEventSequence) ? match.seen : []
  if (seen.includes(event.type)) return match
  const next: LiveMatch = {
    ...match,
    matchVersion: version,
    lastEventSequence: seq ?? match.lastEventSequence,
    needsResync: match.needsResync || (seq !== null && seq > match.lastEventSequence + 1),
    seen: [...seen, event.type],
  }

  if ('score' in event.payload) {
    const { score, inningsNumber } = event.payload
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
      const last = match.recentDeliveries.at(-1)?.sequenceNumber ?? 0
      if (ball.sequenceNumber <= last) break
      if (ball.sequenceNumber > last + 1) next.needsResync = true
      next.recentDeliveries = [...match.recentDeliveries.slice(-5), {
        sequenceNumber: ball.sequenceNumber,
        deliveryNotation: ball.deliveryNotation,
        commentary: ball.commentary,
        eventId: ball.eventId,
        timestamp: ball.timestamp,
        batterId: ball.batterId,
        bowlerId: ball.bowlerId,
        inningsNumber: ball.inningsNumber,
        runs: { total: ball.totalRuns, offBat: ball.runsOffBat, extras: ball.extras },
        wicket: ball.wicket,
      }]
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
