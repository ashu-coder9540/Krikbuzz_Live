import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { RequestHandler } from 'express'
import { BallEvent } from '../models/ball-event.model.js'
import { Match } from '../models/match.model.js'
import { normalizeMatchId } from '../sockets/match-room.js'
import type { BallEvent as StoredBall } from '../types/cricket.types.js'
import { AppError } from '../utils/AppError.js'
import { latestDemo } from './demo-match.service.js'
import type { CommittedSimulationResult } from './match-persistence.service.js'

export function parseCursor(value: unknown = '0') {
  if (typeof value !== 'string' || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new AppError('since must be a nonnegative safe integer', 400)
  }
  return Number(value)
}

export async function highWater(id: string) {
  const match = await (id === 'demo' ? latestDemo() : Match.findById(id))
    .select('demoOffset lastEventSequence').lean()
  if (!match) throw new AppError('Match not found', 404)
  const end = match.lastEventSequence + (id === 'demo' ? match.demoOffset! : 0)
  if (!Number.isSafeInteger(end) || end < 0) throw new Error('Invalid stream cursor')
  return end
}

export function publicBall(matchId: string, cycleId: string, seq: number,
  ball: StoredBall | CommittedSimulationResult['event'], timestamp: string, score?: StoredBall['scoreAfter']) {
  const { wides, noBalls, byes, legByes } = ball.extras
  return {
    type: 'ball', seq, matchId, cycleId, innings: ball.inningsNumber,
    over: ball.overNumber + 1, ball: ball.ballNumber,
    batter: String(ball.batterId), bowler: String(ball.bowlerId),
    runs: ball.totalRuns, runsOffBat: ball.runsOffBat, extras: { wides, noBalls, byes, legByes },
    legal: ball.isLegalDelivery, wicket: ball.wicket.isWicket,
    score: score ? { runs: score.runs, wickets: score.wickets } : null,
    commentary: ball.commentary ?? '',
    commentarySource: 'commentarySource' in ball ? ball.commentarySource ?? 'fallback' : 'fallback', timestamp,
  }
}

// Keyset reads stop at the Match cursor even if a stray higher row exists.
export async function* replay(id: string, since: number, end: number) {
  let cursor = since
  while (cursor < end) {
    const range = { $gt: cursor, $lte: end }
    const query = id === 'demo'
      ? BallEvent.find({ streamId: 'demo', streamSequence: range }).sort({ streamSequence: 1 })
      : BallEvent.find({ matchId: id, sequenceNumber: range }).sort({ sequenceNumber: 1 })
    const rows = await query.limit(128).maxTimeMS(5000).lean()
    if (!rows.length) throw new AppError('Ball history unavailable', 503)
    for (const row of rows) {
      const seq = id === 'demo' ? row.streamSequence : row.sequenceNumber
      if (seq !== cursor + 1) throw new AppError('Ball sequence gap', 503)
      cursor = seq
      yield publicBall(id, String(row.matchId), seq, row, row.createdAt.toISOString(), row.scoreAfter)
    }
  }
}

export const listBalls: RequestHandler = async (req, res) => {
  const id = res.locals.demo ? 'demo' : normalizeMatchId(req.params.id)
  if (!id) throw new AppError('Invalid match ID', 400)
  const since = parseCursor(req.query.since)
  const end = await highWater(id)
  const history = replay(id, since, end)
  // Validate the first batch before sending headers. Later failures abort
  // the stream so a partial response cannot parse as successful JSON.
  const first = await history.next()
  res.type('json').set('Cache-Control', 'no-store')
  async function* json() {
    yield '{"balls":['
    if (!first.done) yield JSON.stringify(first.value)
    for await (const ball of history) yield ',' + JSON.stringify(ball)
    yield ']}'
  }
  await pipeline(Readable.from(json()), res)
}
