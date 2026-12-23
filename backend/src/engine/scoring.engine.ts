import type {
  ScoringMatchState,
  ScoringInningsState,
  ScoringWicketDetails,
} from '../types/cricket.types.js'
import { validateBallEvent, type ValidatedScoringEvent } from './event-validator.js'
import { initializeSecondInnings } from './innings.engine.js'
import { determineMatchResult } from './match-result.engine.js'

export interface ScoringResult {
  match: ScoringMatchState
  inningsCompleted: boolean
  matchCompleted: boolean
  replayed: boolean
}

function cloneMatch(match: ScoringMatchState): ScoringMatchState {
  return JSON.parse(JSON.stringify(match)) as ScoringMatchState
}

function ensureBattingStat(innings: ScoringInningsState, playerId: string) {
  let stat = innings.battingStats.find((item) => item.playerId === playerId)
  if (!stat) {
    stat = {
      playerId,
      runs: 0,
      ballsFaced: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
    }
    innings.battingStats.push(stat)
  }
  return stat
}

function ensureBowlingStat(innings: ScoringInningsState, playerId: string) {
  let stat = innings.bowlingStats.find((item) => item.playerId === playerId)
  if (!stat) {
    stat = {
      playerId,
      legalBalls: 0,
      runsConceded: 0,
      wickets: 0,
      maidens: 0,
      wides: 0,
      noBalls: 0,
    }
    innings.bowlingStats.push(stat)
  }
  return stat
}

function selectNextBatter(match: ScoringMatchState, innings: ScoringInningsState): string | null {
  const teamXI = innings.battingTeam === match.teamA
    ? match.teamAPlayingXI
    : match.teamBPlayingXI
  while (innings.nextBatterIndex < teamXI.length) {
    const candidate = teamXI[innings.nextBatterIndex]
    innings.nextBatterIndex += 1
    if (candidate && !innings.battingStats.some((stat) => stat.playerId === candidate && stat.isOut)) {
      return candidate
    }
  }
  return null
}

function overCompleted(innings: ScoringInningsState): boolean {
  return innings.legalBalls > 0 && innings.legalBalls % 6 === 0
}

export function applyBallEvent(
  inputMatch: ScoringMatchState,
  event: ValidatedScoringEvent,
): ScoringResult {
  validateBallEvent(inputMatch, event)
  const match = cloneMatch(inputMatch)
  const innings = match.innings.find((item) => item.inningsNumber === event.inningsNumber)
  if (!innings) throw new InvalidStateError('Current innings is unavailable')

  const batter = ensureBattingStat(innings, event.batterId)
  const bowler = ensureBowlingStat(innings, event.bowlerId)
  const extrasTotal =
    event.extras.wides + event.extras.noBalls + event.extras.byes + event.extras.legByes
  const totalRuns = event.runsOffBat + extrasTotal

  innings.runs += totalRuns
  innings.extras.wides += event.extras.wides
  innings.extras.noBalls += event.extras.noBalls
  innings.extras.byes += event.extras.byes
  innings.extras.legByes += event.extras.legByes

  batter.runs += event.runsOffBat
  if (event.runsOffBat === 4) batter.fours += 1
  if (event.runsOffBat === 6) batter.sixes += 1

  if (event.isLegalDelivery) {
    batter.ballsFaced += 1
  } else if (event.extras.noBalls > 0) {
    batter.ballsFaced += 0
  }

  bowler.wides += event.extras.wides
  bowler.noBalls += event.extras.noBalls

  if (event.isLegalDelivery) {
    innings.legalBalls += 1
    bowler.legalBalls += 1
    innings.currentOverLegalBalls += 1
  }

  const runsChargedToBowler =
    event.runsOffBat +
    event.extras.wides +
    event.extras.noBalls
  bowler.runsConceded += runsChargedToBowler
  innings.currentOverBowlerRuns += runsChargedToBowler

  let strikerChanges = event.runsOffBat % 2 === 1
  const hasRunningExtras = event.extras.byes > 0 || event.extras.legByes > 0
  if (hasRunningExtras) {
    const runningRuns = event.extras.byes + event.extras.legByes
    strikerChanges = runningRuns % 2 === 1
  }

  if (event.wicket.isWicket) {
    innings.wickets += 1
    const dismissedPlayerId =
      event.wicket.dismissalType === 'run_out'
        ? event.wicket.dismissedPlayerId ?? event.batterId
        : event.batterId
    const dismissedBatter = ensureBattingStat(innings, dismissedPlayerId)
    dismissedBatter.isOut = true
    const wicketDetails: ScoringWicketDetails = {
      isWicket: true,
      dismissalType: event.wicket.dismissalType,
      dismissedPlayerId,
      bowlerId:
        event.wicket.dismissalType === 'run_out'
          ? undefined
          : event.bowlerId,
    }
    dismissedBatter.dismissalDetails = wicketDetails
    if (event.wicket.dismissalType !== 'run_out') {
      bowler.wickets += 1
    }

    if (innings.wickets < 10) {
      const replacement = selectNextBatter(match, innings)
      if (innings.striker === dismissedPlayerId) {
        innings.striker = replacement
      } else if (innings.nonStriker === dismissedPlayerId) {
        innings.nonStriker = replacement
      }
    } else {
      if (innings.striker === dismissedPlayerId) innings.striker = null
      if (innings.nonStriker === dismissedPlayerId) innings.nonStriker = null
      if (innings.striker === null && innings.nonStriker === null) {
        innings.striker = null
        innings.nonStriker = null
      }
    }
  }

  if (strikerChanges && !innings.isCompleted) {
    const currentStriker = innings.striker
    innings.striker = innings.nonStriker
    innings.nonStriker = currentStriker
  }

  if (event.isLegalDelivery && overCompleted(innings)) {
    if (innings.currentOverBowlerRuns === 0) bowler.maidens += 1
    if (innings.striker && innings.nonStriker) {
      const currentStriker = innings.striker
      innings.striker = innings.nonStriker
      innings.nonStriker = currentStriker
    }
    innings.previousBowler = innings.currentBowler
    innings.currentBowler = null
    innings.currentOverBowlerRuns = 0
    innings.currentOverLegalBalls = 0
  } else {
    innings.currentBowler = event.bowlerId
  }

  match.lastEventSequence = event.sequenceNumber

  let inningsCompleted = false
  if (innings.legalBalls >= match.maxOvers * 6 || innings.wickets >= 10) {
    innings.isCompleted = true
    inningsCompleted = true
  }

  if (event.inningsNumber === 2 && innings.target !== null && innings.runs >= innings.target) {
    innings.isCompleted = true
    inningsCompleted = true
  }

  if (inningsCompleted) {
    if (event.inningsNumber === 1) {
      innings.striker = null
      innings.nonStriker = null
      innings.currentBowler = null
      match.status = 'innings_break'
      match.currentInnings = null
      match.innings = initializeSecondInnings(
        match.innings,
        innings.runs,
        match.teamA,
        match.teamB,
        match.teamAPlayingXI,
        match.teamBPlayingXI,
      )
    } else {
      innings.striker = null
      innings.nonStriker = null
      innings.currentBowler = null
      match.status = 'completed'
      match.currentInnings = null
      match.result = determineMatchResult(match)
    }
  }

  return {
    match,
    inningsCompleted,
    matchCompleted: match.status === 'completed',
    replayed: false,
  }
}

class InvalidStateError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidStateError'
  }
}
