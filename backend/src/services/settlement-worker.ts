import mongoose, { type Types } from 'mongoose'
import { PredictionOpportunity as Window } from '../models/prediction-opportunity.model.js'
import type { SimulationEvent } from '../simulator/simulation-publisher.js'
import { PredictionEvaluator } from './prediction-evaluation.service.js'
import { lockWindows } from './opportunity.service.js'

const pageSize = 20
const supported = ['MATCH_WINNER', 'NEXT_BALL', 'OVER_RUNS_BUCKET'] as const

export class SettlementWorker {
  private timer?: NodeJS.Timeout
  private active?: Promise<void>
  private cursor?: { closesAt: Date, id: Types.ObjectId }
  private readonly signals = new Set<string>()
  private sweepDue = false

  constructor(private readonly evaluator = new PredictionEvaluator()) {}

  start() {
    if (this.timer) return
    this.timer = setInterval(() => this.schedule(), 5000)
    this.timer.unref()
    this.schedule()
  }

  signal(event: SimulationEvent) {
    if (event.type === 'ball.committed' || event.type === 'match.completed' ||
        (event.type === 'match.status' && event.status === 'cancelled')) {
      this.schedule(event.matchId)
    }
  }

  private schedule(matchId?: string) {
    if (!this.timer) return
    if (!matchId || this.signals.size >= 64) this.sweepDue = true
    else this.signals.add(matchId)
    if (this.active) return
    this.active = this.drain().finally(() => {
      this.active = undefined
      if (this.sweepDue || this.signals.size) this.schedule()
    })
  }

  private async drain() {
    while (this.sweepDue || this.signals.size) {
      const id = this.sweepDue ? undefined : this.signals.values().next().value
      if (id) this.signals.delete(id)
      else this.sweepDue = false
      try {
        await this.reconcile(id)
      } catch {
        console.error('Settlement scan failed. Will retry on next sweep.')
      }
    }
  }

  async stop() {
    clearInterval(this.timer)
    this.timer = undefined
    this.signals.clear()
    this.sweepDue = false
    await this.active
  }

  async reconcile(matchId?: string) {
    const scope = { ...(matchId && { matchId }), predictionType: { $in: [...supported] } }
    const expired = await Window.find({
      ...scope, status: 'OPEN', $expr: { $lte: ['$closesAt', '$$NOW'] },
    })
      .sort({ closesAt: 1, _id: 1 }).limit(pageSize).select('matchId opportunityKey').lean()
    for (const item of expired) {
      await mongoose.connection.transaction(session => lockWindows(String(item.matchId), session, item.opportunityKey))
    }

    // Rotate past unresolved winner windows so long matches cannot block later deliveries.
    const cursor = matchId ? undefined : this.cursor
    const locked = await Window.find({ ...scope, status: 'LOCKED', ...(cursor && { $or: [
      { closesAt: { $gt: cursor.closesAt } },
      { closesAt: cursor.closesAt, _id: { $gt: cursor.id } },
    ] }) }).sort({ closesAt: 1, _id: 1 }).limit(pageSize).select('closesAt').lean()
    const last = locked.at(-1)
    if (!matchId) this.cursor = last && locked.length === pageSize
      ? { closesAt: last.closesAt, id: last._id } : undefined

    const ready = await Window.find({ ...scope, workStatus: 'READY',
      $or: [{ nextAttemptAt: null }, { nextAttemptAt: { $lte: new Date() } }],
    }).sort({ nextAttemptAt: 1, _id: 1 }).limit(pageSize).select('_id').lean()

    for (const item of [...locked, ...ready]) {
      try {
        await this.evaluator.evaluate(item._id)
      } catch (error) {
        const conflict = error instanceof mongoose.mongo.MongoServerError && error.code === 11000
        console.error(conflict ? 'Ledger conflict requires review' : 'Settlement failed', String(item._id))
        // Locked evidence gaps stay in the rotating scan. READY jobs get durable backoff.
        const job = await Window.findOne({ _id: item._id, workStatus: 'READY' }).select('attempts').lean()
        if (!job) continue
        const delay = Math.min(300_000, 5000 * 2 ** Math.min(job.attempts, 6))
        await Window.updateOne({ _id: item._id, workStatus: 'READY', attempts: job.attempts }, {
          $inc: { attempts: 1 }, $set: { nextAttemptAt: new Date(Date.now() + delay + Math.random() * 1000) },
        })
      }
    }
  }
}

export const settlementWorker = new SettlementWorker()
