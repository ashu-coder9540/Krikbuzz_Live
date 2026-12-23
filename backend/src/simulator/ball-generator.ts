import type {
  DismissalType,
  ScoringMatchState,
} from '../types/cricket.types.js'
import type { ValidatedScoringEvent } from '../engine/event-validator.js'
import type { BallProbabilityConfig } from './probability.config.js'
import type { RandomGenerator } from './random-generator.js'

export type BallOutcome =
  | 'dot'
  | 'single'
  | 'double'
  | 'triple'
  | 'four'
  | 'six'
  | 'wicket'
  | 'wide'
  | 'noBall'

export function generateBallOutcome(
  config: BallProbabilityConfig,
  random: RandomGenerator,
): BallOutcome {
  const roll = random.next() * 100
  let cumulative = 0
  const entries: Array<[BallOutcome, number]> = [
    ['dot', config.dot],
    ['single', config.single],
    ['double', config.double],
    ['triple', config.triple],
    ['four', config.four],
    ['six', config.six],
    ['wicket', config.wicket],
    ['wide', config.wide],
    ['noBall', config.noBall],
  ]
  for (const [outcome, probability] of entries) {
    cumulative += probability
    if (roll < cumulative) return outcome
  }
  return 'dot'
}

export function generateBallEvent(
  match: ScoringMatchState,
  random: RandomGenerator,
  probabilityConfig: BallProbabilityConfig,
): ValidatedScoringEvent {
  if (match.status !== 'live' || match.currentInnings === null) {
    throw new Error('Match is not eligible for ball generation')
  }

  const innings = match.innings.find(
    (item) => item.inningsNumber === match.currentInnings,
  )
  if (!innings || innings.isCompleted || !innings.striker) {
    throw new Error('Active innings or striker is unavailable')
  }

  const outcome = generateBallOutcome(probabilityConfig, random)
  const runsByOutcome: Partial<Record<BallOutcome, number>> = {
    dot: 0,
    single: 1,
    double: 2,
    triple: 3,
    four: 4,
    six: 6,
  }
  const runsOffBat = runsByOutcome[outcome] ?? 0
  const isWide = outcome === 'wide'
  const isNoBall = outcome === 'noBall'

  let bowlerId = innings.currentBowler
  if (!bowlerId) {
    const bowlingXI =
      innings.inningsNumber === 1
        ? match.teamBPlayingXI
        : match.teamAPlayingXI
    const candidates = bowlingXI.filter(
      (playerId) =>
        playerId !== innings.previousBowler &&
        (innings.bowlingStats.find((stat) => stat.playerId === playerId)?.legalBalls ?? 0) < 24,
    )
    bowlerId =
      candidates[Math.floor(random.next() * candidates.length)] ??
      bowlingXI[0] ??
      null
  }
  if (!bowlerId) throw new Error('Eligible bowler is unavailable')

  const wicket: {
    isWicket: boolean
    dismissalType?: DismissalType
    dismissedPlayerId?: string
  } = { isWicket: false }
  if (outcome === 'wicket') {
    const isRunOut = random.next() < 0.15
    if (isRunOut) {
      const dismissedPlayerId =
        random.next() < 0.7
          ? innings.striker ?? ''
          : innings.nonStriker ?? innings.striker ?? ''
      wicket.isWicket = true
      wicket.dismissalType = 'run_out'
      wicket.dismissedPlayerId = dismissedPlayerId
    } else {
      const dismissalTypes: DismissalType[] = [
        'bowled',
        'caught',
        'lbw',
        'stumped',
        'hit_wicket',
      ]
      wicket.isWicket = true
      wicket.dismissalType =
        dismissalTypes[Math.floor(random.next() * dismissalTypes.length)]
      wicket.dismissedPlayerId = innings.striker
    }
  }

  const extras = {
    wides: isWide ? 1 : 0,
    noBalls: isNoBall ? 1 : 0,
    byes: 0,
    legByes: 0,
  }
  const isLegalDelivery = !isWide && !isNoBall
  const totalRuns =
    runsOffBat + extras.wides + extras.noBalls

  return {
    sequenceNumber: match.lastEventSequence + 1,
    inningsNumber: innings.inningsNumber,
    overNumber: Math.floor(innings.legalBalls / 6),
    ballNumber: (innings.legalBalls % 6) + 1,
    batterId: innings.striker,
    bowlerId,
    runsOffBat,
    extras,
    totalRuns,
    isLegalDelivery,
    wicket,
    commentary: buildCommentary(
      outcome,
      innings.striker,
      bowlerId,
      runsOffBat,
    ),
  }
}

export function buildCommentary(
  outcome: BallOutcome,
  batterId: string,
  bowlerId: string,
  runsOffBat: number,
): string {
  const batter = batterLabel(batterId)
  const bowler = bowlerLabel(bowlerId)
  switch (outcome) {
    case 'dot':
      return `${bowler} to ${batter}: dot ball.`
    case 'single':
      return `${batter} takes a single against ${bowler}.`
    case 'double':
      return `${batter} works it for two against ${bowler}.`
    case 'triple':
      return `${batter} races for three against ${bowler}.`
    case 'four':
      return `${batter} finds the boundary for four against ${bowler}.`
    case 'six':
      return `${batter} sends it for six against ${bowler}.`
    case 'wicket':
      return `Wicket! ${bowler} dismisses ${batter}.`
    case 'wide':
      return `${bowler} bowls a wide.`
    case 'noBall':
      return `${bowler} bowls a no ball.`
  }
}

function batterLabel(playerId: string): string {
  return `Batter ${playerId}`
}

function bowlerLabel(playerId: string): string {
  return `Bowler ${playerId}`
}
