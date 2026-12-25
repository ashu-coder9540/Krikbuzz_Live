import type { MatchPersistenceService, CommittedSimulationResult } from '../services/match-persistence.service.js'
import type { RandomGenerator } from './random-generator.js'
import { generateBallEvent } from './ball-generator.js'
import { defaultBallProbabilityConfig, validateProbabilityConfig, type BallProbabilityConfig } from './probability.config.js'
import type { SimulationEventPublisher } from './simulation-publisher.js'

export class MatchSimulator {
  constructor(
    private readonly persistence: MatchPersistenceService,
    private readonly random: RandomGenerator,
    private readonly publisher?: SimulationEventPublisher,
    private readonly probabilityConfig: BallProbabilityConfig = defaultBallProbabilityConfig,
    private readonly intervalMs?: number,
  ) {
    validateProbabilityConfig(probabilityConfig)
  }

  async runOneDelivery(matchId: string): Promise<CommittedSimulationResult | null> {
    const match = await this.persistence.prepareDelivery(matchId)
    if (!match || match.status !== 'live' || match.currentInnings === null) {
      return null
    }

    const event = generateBallEvent(
      match,
      this.random,
      this.probabilityConfig,
    )
    const committed = await this.persistence.persistBallEvent(matchId, event, this.intervalMs)
    if (!committed) return null

    this.publisher?.({
      type: 'ball.committed',
      matchId,
      result: committed,
    })
    this.publisher?.({
      type: 'match.updated',
      matchId,
      status: committed.match.status,
    })
    if (committed.inningsCompleted) {
      const inningsNumber = event.inningsNumber
      this.publisher?.({ type: 'innings.completed', matchId, inningsNumber })
    }
    if (committed.matchCompleted) {
      this.publisher?.({
        type: 'match.completed',
        matchId,
        result: committed.match.result,
      })
    }
    return committed
  }
}
