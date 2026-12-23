import type {
  DismissalType,
  Extras,
  ScoringMatchState,
} from '../types/cricket.types.js'

export interface ValidatedScoringEvent {
  sequenceNumber: number
  inningsNumber: 1 | 2
  overNumber: number
  ballNumber: number
  batterId: string
  bowlerId: string
  runsOffBat: number
  extras: Extras
  totalRuns: number
  isLegalDelivery: boolean
  wicket: {
    isWicket: boolean
    dismissalType?: DismissalType
    dismissedPlayerId?: string
  }
  commentary?: string
}

export class InvalidCricketEventError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidCricketEventError'
  }
}

export function validateBallEvent(
  match: ScoringMatchState,
  event: ValidatedScoringEvent,
): void {
  if (match.status !== 'live') {
    throw new InvalidCricketEventError('Ball events are only accepted for live matches')
  }
  if (match.currentInnings !== event.inningsNumber) {
    throw new InvalidCricketEventError('Event innings does not match the current innings')
  }
  if (event.sequenceNumber !== match.lastEventSequence + 1) {
    throw new InvalidCricketEventError('Event sequence is invalid')
  }

  const innings = match.innings.find((item) => item.inningsNumber === event.inningsNumber)
  if (!innings || innings.isCompleted) {
    throw new InvalidCricketEventError('Current innings is unavailable or completed')
  }
  if (innings.legalBalls >= match.maxOvers * 6) {
    throw new InvalidCricketEventError('Maximum legal deliveries already reached')
  }
  if (!Number.isInteger(event.overNumber) || event.overNumber < 0 || event.overNumber >= match.maxOvers) {
    throw new InvalidCricketEventError('Over number is invalid')
  }
  if (!Number.isInteger(event.ballNumber) || event.ballNumber < 1 || event.ballNumber > 6) {
    throw new InvalidCricketEventError('Ball number is invalid')
  }
  if (innings.wickets >= 10) {
    throw new InvalidCricketEventError('Ten wickets have already fallen')
  }

  if (![0, 1, 2, 3, 4, 6].includes(event.runsOffBat)) {
    throw new InvalidCricketEventError('Unsupported runs off bat')
  }

  const extras = event.extras
  if (event.totalRuns !== event.runsOffBat + extras.wides + extras.noBalls + extras.byes + extras.legByes) {
    throw new InvalidCricketEventError('Total runs do not match batter runs and extras')
  }
  for (const value of [extras.wides, extras.noBalls, extras.byes, extras.legByes]) {
    if (!Number.isInteger(value) || value < 0) {
      throw new InvalidCricketEventError('Extras must be non-negative integers')
    }
  }
  if (extras.wides > 0 && extras.noBalls > 0) {
    throw new InvalidCricketEventError('Wide and no-ball extras cannot be combined')
  }

  const hasPenaltyExtra = extras.wides > 0 || extras.noBalls > 0
  const hasBattingExtra = extras.byes > 0 || extras.legByes > 0
  if (hasPenaltyExtra && hasBattingExtra) {
    throw new InvalidCricketEventError('Penalty and batting extras cannot be combined')
  }
  if (extras.wides > 0 && event.runsOffBat !== 0) {
    throw new InvalidCricketEventError('Runs off bat are not supported on a wide')
  }
  if (extras.byes > 0 || extras.legByes > 0) {
    if (event.runsOffBat !== 0) {
      throw new InvalidCricketEventError('Byes and leg-byes cannot include runs off bat')
    }
  }

  const expectedLegal = extras.wides === 0 && extras.noBalls === 0
  if (event.isLegalDelivery !== expectedLegal) {
    throw new InvalidCricketEventError('Illegal delivery classification is inconsistent')
  }

  const battingXI = innings.inningsNumber === 1
    ? match.teamAPlayingXI
    : match.teamBPlayingXI
  const bowlingXI = innings.inningsNumber === 1
    ? match.teamBPlayingXI
    : match.teamAPlayingXI
  if (!battingXI.includes(event.batterId) || !battingXI.includes(innings.striker ?? '')) {
    throw new InvalidCricketEventError('Batter is not the active batter from the batting XI')
  }
  if (innings.striker !== event.batterId) {
    throw new InvalidCricketEventError('Event batter must be the current striker')
  }
  if (!bowlingXI.includes(event.bowlerId)) {
    throw new InvalidCricketEventError('Bowler is not in the bowling XI')
  }
  if (innings.currentBowler && innings.legalBalls % 6 !== 0 && innings.currentBowler !== event.bowlerId) {
    throw new InvalidCricketEventError('Different bowler submitted before the over ended')
  }
  if (innings.legalBalls % 6 === 0 && innings.previousBowler === event.bowlerId) {
    throw new InvalidCricketEventError('A bowler cannot bowl consecutive overs')
  }
  const bowlingStat = innings.bowlingStats.find((item) => item.playerId === event.bowlerId)
  if (bowlingStat && bowlingStat.legalBalls >= 24) {
    throw new InvalidCricketEventError('Bowler has exceeded the four-over allocation')
  }

  if (innings.wickets >= 10) {
    throw new InvalidCricketEventError('All-out innings has no remaining deliveries')
  }

  const { wicket } = event
  if (wicket.isWicket) {
    if (!event.isLegalDelivery) {
      throw new InvalidCricketEventError('Wickets cannot be combined with wide or no-ball extras')
    }
    if (!wicket.dismissalType) {
      throw new InvalidCricketEventError('Dismissal type is required')
    }
    if (wicket.dismissalType === 'retired') {
      throw new InvalidCricketEventError('Retired dismissal is unsupported in MVP')
    }
    if (wicket.dismissalType === 'run_out') {
      const dismissed = wicket.dismissedPlayerId
      if (!dismissed) {
        throw new InvalidCricketEventError('Run-out requires a dismissed player')
      }
      if (
        innings.striker !== dismissed &&
        innings.nonStriker !== dismissed
      ) {
        throw new InvalidCricketEventError('Run-out player must be active')
      }
    } else if (wicket.dismissedPlayerId && wicket.dismissedPlayerId !== event.batterId) {
      throw new InvalidCricketEventError('Only run-out may dismiss a non-striker')
    }
  } else if (wicket.dismissalType || wicket.dismissedPlayerId) {
    throw new InvalidCricketEventError('Dismissal details require a wicket')
  }
}
