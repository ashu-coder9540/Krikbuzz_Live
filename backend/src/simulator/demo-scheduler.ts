import { MatchPersistenceService } from '../services/match-persistence.service.js'
import { DemoConflict, ensureDemo } from '../services/demo-match.service.js'
import { MatchSimulator } from './match-simulator.js'
import type { RandomGenerator } from './random-generator.js'
import type { SimulationEventPublisher } from './simulation-publisher.js'

type Cycle = Awaited<ReturnType<typeof ensureDemo>>

export class DemoScheduler {
  private readonly engine = new MatchPersistenceService()
  private readonly simulator: MatchSimulator
  private timer?: NodeJS.Timeout
  private active?: Promise<void>
  private running = false
  private current?: Cycle

  constructor(private readonly interval: number, random: RandomGenerator,
    publish: SimulationEventPublisher, private readonly announce: (cycle: Cycle) => void) {
    this.simulator = new MatchSimulator(this.engine, random, publish, undefined, interval)
  }

  start() {
    if (!this.running) {
      this.running = true
      this.active = this.run(true)
    }
    return this.active
  }

  private async recover() {
    this.current = await ensureDemo(this.engine, this.interval)
    this.announce(this.current)
  }

  private async run(initial = false) {
    const deadline = performance.now() + this.interval
    try {
      if (!this.current) await this.recover()
      if (!initial && this.running) {
        const id = this.current!.matchId
        const result = await this.simulator.runOneDelivery(id)
        if (!result || result.matchCompleted) {
          this.current = undefined
          await this.recover()
        } else if (result.match.status === 'innings_break') {
          await this.engine.resumeAfterInningsBreak(id, this.interval)
        }
      }
    } catch (error) {
      const conflict = error instanceof DemoConflict ||
        (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000)
      if (initial || conflict) {
        this.running = false
        if (initial) throw error
        console.error('Demo stopped. Inspect sequence consistency', this.current?.matchId)
      } else {
        console.error('Demo tick failed. Recovering from committed state', this.current?.matchId)
      }
      this.current = undefined
    }
    // Only arm the next timer after the entire tick, including rollover, settles.
    if (this.running) {
      this.timer = setTimeout(() => {
        this.active = this.run()
      }, Math.max(0, deadline - performance.now()))
    }
  }

  async stop() {
    this.running = false
    clearTimeout(this.timer)
    await this.active
    this.current = undefined
  }
}
