import { predictionIntervalMs } from '../config/prediction.config.js'
import { Match } from '../models/match.model.js'
import { MatchPersistenceService } from '../services/match-persistence.service.js'
import { MatchSimulator } from './match-simulator.js'
import type { RandomGenerator } from './random-generator.js'
import type { BallProbabilityConfig } from './probability.config.js'
import type { SimulationEventPublisher } from './simulation-publisher.js'

interface SimulationEntry {
  matchId: string
  running: boolean
  generation: number
  timer: NodeJS.Timeout | null
  breakTimer: NodeJS.Timeout | null
  inFlight: Promise<void> | null
}

export class SimulationManager {
  private readonly entries = new Map<string, SimulationEntry>()
  private readonly starting = new Set<string>()

  constructor(
    private readonly persistence: MatchPersistenceService,
    private readonly random: RandomGenerator,
    private readonly publisher?: SimulationEventPublisher,
    private readonly probabilityConfig?: BallProbabilityConfig,
    private readonly simulationIntervalMs = predictionIntervalMs,
    private readonly inningsBreakMs = 10_000,
  ) {}

  private getSimulator(): MatchSimulator {
    return new MatchSimulator(
      this.persistence,
      this.random,
      this.publisher,
      this.probabilityConfig,
      this.simulationIntervalMs,
    )
  }

  isRunning(matchId: string): boolean {
    return this.entries.get(matchId)?.running ?? false
  }

  async start(matchId: string): Promise<boolean> {
    return this.startOnce(matchId, () => this.startPersisted(matchId))
  }

  private async startOnce(matchId: string, run: () => Promise<boolean>): Promise<boolean> {
    if (this.starting.has(matchId)) return false
    this.starting.add(matchId)
    try {
      return await run()
    } finally {
      this.starting.delete(matchId)
    }
  }

  private async startPersisted(matchId: string): Promise<boolean> {
    const existing = this.entries.get(matchId)
    if (existing?.running) return false

    const persisted = await this.persistence.loadMatch(matchId)
    if (!persisted || persisted.demoCycle || !persisted.simulationEnabled) return false
    if (persisted.status === 'paused') return false
    if (persisted.status === 'completed' || persisted.status === 'cancelled') return false

    if (persisted.status === 'scheduled') {
      await this.persistence.startMatch(matchId, this.simulationIntervalMs)
    }

    const entry: SimulationEntry = {
      matchId,
      running: true,
      generation: (existing?.generation ?? 0) + 1,
      timer: null,
      breakTimer: null,
      inFlight: null,
    }
    const latest = await this.persistence.loadMatch(matchId)
    if (!latest || (latest.status !== 'live' && latest.status !== 'innings_break')) return false
    this.entries.set(matchId, entry)
    if (latest.status === 'innings_break') {
      this.scheduleInningsBreak(entry)
    } else {
      this.scheduleNextDelivery(entry)
    }
    return true
  }

  async pause(matchId: string): Promise<void> {
    const entry = this.entries.get(matchId)
    if (entry) await this.stopScheduler(entry)
    await this.persistence.pauseMatch(matchId)
    if (this.entries.get(matchId) === entry) this.entries.delete(matchId)
  }

  async resume(matchId: string): Promise<boolean> {
    return this.startOnce(matchId, () => this.resumePersisted(matchId))
  }

  private async resumePersisted(matchId: string): Promise<boolean> {
    const existing = this.entries.get(matchId)
    if (existing?.running) return false

    const resumed = await this.persistence.resumeMatch(matchId)
    if (!resumed || (resumed.status !== 'live' && resumed.status !== 'innings_break')) return false

    const entry: SimulationEntry = {
      matchId,
      running: true,
      generation: (existing?.generation ?? 0) + 1,
      timer: null,
      breakTimer: null,
      inFlight: null,
    }
    this.entries.set(matchId, entry)
    if (resumed.status === 'innings_break') {
      this.scheduleInningsBreak(entry)
    } else {
      this.scheduleNextDelivery(entry)
    }
    return true
  }

  async stop(matchId: string): Promise<void> {
    await this.pause(matchId)
  }

  private async stopScheduler(entry: SimulationEntry): Promise<void> {
    entry.running = false
    entry.generation += 1
    this.clearEntryTimers(entry)
    await entry.inFlight
  }

  async stopAll(): Promise<void> {
    // Process shutdown must leave live and innings-break matches recoverable.
    await Promise.all(Array.from(this.entries.values(), async entry => {
      await this.stopScheduler(entry)
      if (this.entries.get(entry.matchId) === entry) this.entries.delete(entry.matchId)
    }))
  }

  async recoverPersistedMatches(): Promise<number> {
    const matches = await Match.find({
      simulationEnabled: true,
      demoCycle: { $exists: false },
      status: { $in: ['live', 'innings_break'] },
    })
      .select('_id')
      .lean()
      .exec()

    let recovered = 0
    for (const match of matches) {
      if (await this.start(String(match._id))) recovered += 1
    }
    return recovered
  }

  private scheduleNextDelivery(entry: SimulationEntry): void {
    this.clearEntryTimers(entry)
    if (!entry.running) return
    const generation = entry.generation
    entry.timer = setTimeout(() => {
      if (!entry.running || entry.generation !== generation) return
      const tick = (async () => {
        try {
          const committed = await this.getSimulator().runOneDelivery(entry.matchId)
          if (!entry.running || entry.generation !== generation) return
          if (!committed || committed.matchCompleted) {
            entry.running = false
            this.clearEntryTimers(entry)
            this.entries.delete(entry.matchId)
            return
          }
          if (committed.match.status === 'innings_break') {
            this.scheduleInningsBreak(entry)
          } else {
            this.scheduleNextDelivery(entry)
          }
        } catch (error) {
          this.publisher?.({
            type: 'simulation.error',
            matchId: entry.matchId,
            error,
          })
          if (entry.running && entry.generation === generation) {
            this.scheduleNextDelivery(entry)
          }
        }
      })()
      entry.inFlight = tick
      void tick.finally(() => {
        if (entry.inFlight === tick) entry.inFlight = null
      })
    }, this.simulationIntervalMs)
  }

  private scheduleInningsBreak(entry: SimulationEntry): void {
    this.clearEntryTimers(entry)
    if (!entry.running) return
    const generation = entry.generation
    entry.breakTimer = setTimeout(() => {
      if (!entry.running || entry.generation !== generation) return
      const transition = (async () => {
        try {
          await this.persistence.resumeAfterInningsBreak(entry.matchId, this.simulationIntervalMs)
          if (entry.running && entry.generation === generation) {
            this.scheduleNextDelivery(entry)
          }
        } catch (error) {
          this.publisher?.({
            type: 'simulation.error',
            matchId: entry.matchId,
            error,
          })
          if (entry.running && entry.generation === generation) {
            this.scheduleInningsBreak(entry)
          }
        }
      })()
      entry.inFlight = transition
      void transition.finally(() => {
        if (entry.inFlight === transition) entry.inFlight = null
      })
    }, this.inningsBreakMs)
  }

  private clearEntryTimers(entry: SimulationEntry): void {
    if (entry.timer) {
      clearTimeout(entry.timer)
      entry.timer = null
    }
    if (entry.breakTimer) {
      clearTimeout(entry.breakTimer)
      entry.breakTimer = null
    }
  }
}
