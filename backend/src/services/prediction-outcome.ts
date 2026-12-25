import { runBucket } from '../utils/over-bucket.js'
import { BallEvent } from '../models/ball-event.model.js'
import { Match } from '../models/match.model.js'
import type { BallEvent as Delivery } from '../types/cricket.types.js'
import type { PredictionOpportunityData } from '../types/prediction.types.js'
import { validSelection } from '../validators/prediction.validator.js'

export function deliveryOutcome(ball: Pick<Delivery,
  'runsOffBat' | 'extras' | 'totalRuns' | 'isLegalDelivery' | 'wicket'>) {
  const { runsOffBat, extras: { wides, noBalls, byes, legByes }, totalRuns, wicket } = ball
  if (![runsOffBat, wides, noBalls, byes, legByes, totalRuns].every(n => Number.isSafeInteger(n) && n >= 0) ||
      totalRuns !== runsOffBat + wides + noBalls + byes + legByes ||
      ball.isLegalDelivery !== (wides + noBalls === 0) || (wides && (noBalls || runsOffBat)) ||
      wicket.isWicket !== Boolean(wicket.dismissalType)) {
    throw new Error('Inconsistent delivery evidence')
  }
  if (wicket.isWicket) return 'WICKET'
  if (wides) return 'WIDE'
  if (noBalls) return 'NO_BALL'
  if (runsOffBat === 4 || runsOffBat === 6) return 'BOUNDARY'
  return totalRuns === 0 ? 'DOT' : 'RUNS'
}

// null means the target is still playable. Missing committed evidence is an error.
export async function resolveOutcome(window: PredictionOpportunityData) {
  const match = await Match.findById(window.matchId)
    .select('teamA teamB status result lastEventSequence currentInnings innings.legalBalls innings.isCompleted __v').lean().orFail()
  const finished = match.status === 'completed' || match.status === 'cancelled'
  if (window.predictionType === 'MATCH_WINNER') {
    if (![match.teamA, match.teamB].every(team => window.allowedSelections.some(id => team.equals(id)))) {
      throw new Error('Inconsistent winner options')
    }
    if (!finished) return null
    if (match.status === 'cancelled') return { status: 'VOID', voidReason: 'cancelled' } as const
    const { type, winnerTeamId } = match.result
    if ((type === 'tie' || type === 'no_result') && !winnerTeamId) {
      return { status: 'VOID', voidReason: type } as const
    }
    const actualOutcome = String(winnerTeamId)
    if (type !== 'win' || !validSelection('MATCH_WINNER', actualOutcome) ||
        ![match.teamA, match.teamB].some(id => id.equals(actualOutcome))) {
      throw new Error('Inconsistent match result')
    }
    return { status: 'RESOLVED', actualOutcome, outcomeMatchVersion: match.__v } as const
  }

  const { targetSequence, inningsNumber } = window
  if (window.predictionType === 'OVER_RUNS_BUCKET') {
    if (!inningsNumber || window.overNumber == null) throw new Error('Missing over target')
    const innings = match.innings[inningsNumber - 1]
    if (!innings || innings.legalBalls < (window.overNumber + 1) * 6) {
      if (!finished && !innings?.isCompleted) return null
      return { status: 'VOID', voidReason: 'Incomplete or unplayed over' } as const
    }
    // Use the committed cursor even if a later insert is visible during this read.
    const balls = await BallEvent.find({ matchId: match._id, inningsNumber, overNumber: window.overNumber,
      sequenceNumber: { $lte: match.lastEventSequence } }).sort({ sequenceNumber: 1 }).lean()
    const first = balls[0]
    const last = balls.at(-1)
    if (!first || !last || !last.isLegalDelivery) throw new Error('Missing over evidence')
    let actualRuns = 0
    let legal = 0
    for (const [i, ball] of balls.entries()) {
      if (ball.sequenceNumber !== first.sequenceNumber + i || ball.ballNumber !== legal + 1) {
        throw new Error('Non-contiguous over evidence')
      }
      deliveryOutcome(ball)
      actualRuns += ball.totalRuns
      if (ball.isLegalDelivery) legal++
    }
    if (legal !== 6) throw new Error('Incomplete committed over evidence')
    return { status: 'RESOLVED', actualOutcome: runBucket(actualRuns), actualRuns,
      firstSequence: first.sequenceNumber, lastSequence: last.sequenceNumber, outcomeEventId: last.eventId } as const
  }
  if (window.predictionType !== 'NEXT_BALL' || !targetSequence || !inningsNumber) {
    throw new Error('Unsupported target')
  }
  if (targetSequence > match.lastEventSequence) {
    const inningsEnded = inningsNumber === 1 &&
      (match.status === 'innings_break' || match.currentInnings === 2)
    if (!finished && !inningsEnded) return null
    return { status: 'VOID', voidReason: 'unplayed' } as const
  }
  const ball = await BallEvent.findOne({ matchId: match._id, sequenceNumber: targetSequence })
    .lean().orFail()
  if (ball.inningsNumber !== inningsNumber) throw new Error('Innings mismatch')
  return { status: 'RESOLVED', actualOutcome: deliveryOutcome(ball), outcomeEventId: ball.eventId } as const
}
