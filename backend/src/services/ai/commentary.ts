import { z } from 'zod'
import { aiConfig } from '../../config/env.js'
import { BallEvent } from '../../models/ball-event.model.js'
import type { BallEvent as Ball } from '../../types/cricket.types.js'
import { tryGetSocketServer } from '../../sockets/socket-server.js'
import { viewerRooms } from '../demo-match.service.js'
import { generateStructured } from './ai.service.js'

// A constrained vocabulary makes every claim verifiable, including extras.
function facts(ball: Pick<Ball, 'totalRuns' | 'runsOffBat' | 'wicket' | 'extras'>) {
  const n = ball.totalRuns
  const label = ball.wicket.isWicket ? 'Wicket' : ball.extras.wides ? 'Wide' :
    ball.extras.noBalls ? 'No-ball' : ball.extras.byes ? 'Byes' : ball.extras.legByes ? 'Leg byes' :
    n === 0 ? 'Dot ball' : n === 4 ? 'FOUR' : n === 6 ? 'SIX' : 'Off the bat'
  const runs = n === 0 ? 'no runs' : n + (n === 1 ? ' run' : ' runs')
  return { label, runs }
}

// Accept only lines assembled from this delivery's two facts and neutral linking words.
function grounded(text: string, label: string, runs: string) {
  if (!text || text.length > 120 || /[\r\n]/.test(text)) return false
  const prefix = text.startsWith(label) && text.slice(label.length).match(/^(?:! |, | - |: )/)
  if (!prefix) return false
  const rest = text.slice(label.length + prefix[0].length)
  return rest.startsWith(runs) && /^(?: added| from this delivery| on this ball| for the batting side| on the board)?[.!]$/.test(rest.slice(runs.length))
}

// A malformed item becomes an unmatchable row, leaving valid siblings usable.
const line = z.strictObject({ id: z.string(), text: z.string() }).catch({ id: '', text: '' })
const batchSchema = z.strictObject({ lines: z.array(line) })
export async function generateLines(balls: Ball[]) {
  const records = balls.map(ball => ({
    id: String(ball._id), innings: ball.inningsNumber, sequence: ball.sequenceNumber,
    over: ball.overNumber + 1, ball: ball.ballNumber, total: ball.totalRuns, wicket: ball.wicket.isWicket,
    extras: ball.extras, offBat: ball.runsOffBat, ...facts(ball),
  }))
  const result = await generateStructured({
    feature: 'commentary', temperature: 0.6, maxOutputTokens: 1200,
    systemInstruction: 'Write one short cricket commentary line for each record. Copy its id. Compose text by joining the exact label, a separator (! or comma or colon followed by space), and the exact runs phrase. Optionally end with added, from this delivery, on this ball, for the batting side, or on the board. End in a period. Vary the rhythm. Never add other details.',
    prompt: JSON.stringify(records),
  }, batchSchema)
  const accepted = new Map<string, string>()
  if (!result.ok) return accepted
  for (const record of records) {
    const matches = result.value.lines.filter(row => row.id === record.id)
    const text = matches[0]?.text
    if (matches.length === 1 && text && grounded(text, record.label, record.runs)) accepted.set(record.id, text)
  }
  return accepted
}

// One worker per simulator process. MongoDB stores the backlog, never a growing JS queue.
export class CommentaryWorker {
  private running = false
  private timer?: NodeJS.Timeout
  private active?: Promise<void>

  start() {
    if (this.running || !aiConfig.AI_ENABLED || aiConfig.error) return
    this.running = true
    this.signal()
  }

  signal() {
    if (!this.running || this.timer || this.active) return
    this.timer = setTimeout(() => {
      this.timer = undefined
      void this.flush()
    }, aiConfig.AI_COMMENTARY_BATCH_MS)
    this.timer.unref()
  }

  flush() {
    if (!this.active) {
      this.active = this.processBatch().catch(() => {
        console.warn('Commentary batch failed. Pending rows will be retried.')
      }).finally(() => {
        this.active = undefined
        this.signal()
      })
    }
    return this.active
  }

  private async processBatch() {
    const now = new Date()
    const pending = { commentaryStatus: 'pending' as const, $or: [
      { commentaryLease: { $exists: false } }, { commentaryLease: { $lte: now } },
    ] }
    const batch = await BallEvent.find(pending).sort({ createdAt: 1 }).limit(8).lean()
    if (!batch.length) return
    const lease = new Date(Date.now() + aiConfig.AI_TIMEOUT_MS + 30000)
    const claimed: Ball[] = []
    for (const row of batch) {
      const claim = await BallEvent.updateOne({ ...pending, _id: row._id },
        { $set: { commentaryLease: lease }, $inc: { commentaryAttempts: 1 } })
      if (claim.modifiedCount) claimed.push(row)
    }
    const eligible = claimed.filter(row => (row.commentaryAttempts ?? 0) < 2)
    const lines = eligible.length ? await generateLines(eligible) : new Map<string, string>()
    for (const row of claimed) {
      const text = lines.get(String(row._id))
      const commentarySource = text ? 'AI' : 'fallback'
      const commentary = text ?? row.commentary
      const saved = await BallEvent.updateOne({
        _id: row._id, commentaryStatus: 'pending', commentaryLease: lease,
      }, { $set: { commentary, commentarySource, commentaryAt: new Date(), commentaryStatus: 'done' },
        $unset: { commentaryLease: 1 } })
      if (!saved.modifiedCount) continue
      const cycleId = String(row.matchId)
      const matchId = row.streamId ?? cycleId
      tryGetSocketServer()?.to(await viewerRooms(cycleId, matchId === 'demo')).emit('match:commentary:update', {
        matchId, cycleId, seq: row.streamSequence ?? row.sequenceNumber, sequenceNumber: row.sequenceNumber,
        commentary, commentarySource,
      })
    }
  }

  async stop() {
    this.running = false
    clearTimeout(this.timer)
    this.timer = undefined
    await this.active
  }
}

export const commentaryWorker = new CommentaryWorker()
