import { aiConfig } from '../config/env.js'
import { predictionIntervalMs } from '../config/prediction.config.js'
import { overKey } from '../utils/over-bucket.js'
import { lockWindows, openBall, openOver } from './opportunity.service.js'
import mongoose, { Types } from 'mongoose'
import { applyBallEvent } from '../engine/scoring.engine.js'
import type { ValidatedScoringEvent } from '../engine/event-validator.js'
import type {
  ScoringInningsState,
  ScoringMatchState,
} from '../types/cricket.types.js'
import { BallEvent } from '../models/ball-event.model.js'
import { Match } from '../models/match.model.js'

export class MatchVersionConflictError extends Error {
  constructor(message = 'Match version conflict') {
    super(message)
    this.name = 'MatchVersionConflictError'
  }
}

export class TransactionNotSupportedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TransactionNotSupportedError'
  }
}

export interface CommittedSimulationResult {
  streamSequence?: number
  demoCycle?: number
  match: ScoringMatchState
  event: ValidatedScoringEvent
  eventDocumentId: string
  matchVersion: number
  timestamp: string
  inningsCompleted: boolean
  matchCompleted: boolean
}

type PersistedMatch = {
  demoCycle?: number
  demoOffset?: number
  _id: Types.ObjectId
  __v: number
  title: string
  teamA: Types.ObjectId
  teamB: Types.ObjectId
  teamAPlayingXI: Types.ObjectId[]
  teamBPlayingXI: Types.ObjectId[]
  format: 'T20'
  status: 'scheduled' | 'live' | 'paused' | 'innings_break' | 'completed' | 'cancelled'
  innings: Array<{
    inningsNumber: 1 | 2
    battingTeam: Types.ObjectId
    bowlingTeam: Types.ObjectId
    runs: number
    wickets: number
    legalBalls: number
    striker?: Types.ObjectId
    nonStriker?: Types.ObjectId
    currentBowler?: Types.ObjectId
    previousBowler?: Types.ObjectId
    extras: { wides: number; noBalls: number; byes: number; legByes: number }
    battingStats: Array<{
      playerId: Types.ObjectId
      runs: number
      ballsFaced: number
      fours: number
      sixes: number
      isOut: boolean
      dismissalDetails?: {
        isWicket: boolean
        dismissalType?: 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped' | 'hit_wicket' | 'retired' | 'other'
        dismissedPlayerId?: Types.ObjectId
        bowlerId?: Types.ObjectId
      }
    }>
    bowlingStats: Array<{
      playerId: Types.ObjectId
      legalBalls: number
      runsConceded: number
      wickets: number
      maidens: number
      wides: number
      noBalls: number
    }>
    target: number | null
    isCompleted: boolean
    battingOrder?: Types.ObjectId[]
    nextBatterIndex?: number
    currentOverBowlerRuns?: number
    currentOverLegalBalls?: number
  }>
  currentInnings: 1 | 2 | null
  maxOvers: number
  lastEventSequence: number
  result: {
    type: 'win' | 'tie' | 'no_result' | null
    winnerTeamId: Types.ObjectId | null
    summary: string
  }
  simulationEnabled: boolean
}

function toScoringMatch(match: PersistedMatch): ScoringMatchState {
  return {
    matchId: String(match._id),
    format: 'T20',
    status: match.status,
    teamA: String(match.teamA),
    teamB: String(match.teamB),
    teamAPlayingXI: match.teamAPlayingXI.map(String),
    teamBPlayingXI: match.teamBPlayingXI.map(String),
    innings: match.innings.map((innings): ScoringInningsState => ({
      inningsNumber: innings.inningsNumber,
      battingTeam: String(innings.battingTeam),
      bowlingTeam: String(innings.bowlingTeam),
      runs: innings.runs,
      wickets: innings.wickets,
      legalBalls: innings.legalBalls,
      striker: innings.striker ? String(innings.striker) : null,
      nonStriker: innings.nonStriker ? String(innings.nonStriker) : null,
      currentBowler: innings.currentBowler ? String(innings.currentBowler) : null,
      previousBowler: innings.previousBowler ? String(innings.previousBowler) : null,
      extras: {
        wides: innings.extras?.wides ?? 0,
        noBalls: innings.extras?.noBalls ?? 0,
        byes: innings.extras?.byes ?? 0,
        legByes: innings.extras?.legByes ?? 0,
      },
      battingStats: innings.battingStats.map((stat) => ({
        playerId: String(stat.playerId),
        runs: stat.runs,
        ballsFaced: stat.ballsFaced,
        fours: stat.fours,
        sixes: stat.sixes,
        isOut: stat.isOut,
        dismissalDetails: stat.dismissalDetails
          ? {
              isWicket: stat.dismissalDetails.isWicket,
              dismissalType: stat.dismissalDetails.dismissalType,
              dismissedPlayerId: stat.dismissalDetails.dismissedPlayerId
                ? String(stat.dismissalDetails.dismissedPlayerId)
                : undefined,
              bowlerId: stat.dismissalDetails.bowlerId
                ? String(stat.dismissalDetails.bowlerId)
                : undefined,
            }
          : undefined,
      })),
      bowlingStats: innings.bowlingStats.map((stat) => ({
        playerId: String(stat.playerId),
        legalBalls: stat.legalBalls,
        runsConceded: stat.runsConceded,
        wickets: stat.wickets,
        maidens: stat.maidens,
        wides: stat.wides,
        noBalls: stat.noBalls,
      })),
      target: innings.target,
      isCompleted: innings.isCompleted,
      battingOrder: (innings.battingOrder ?? []).map(String),
      nextBatterIndex: innings.nextBatterIndex ?? 2,
      currentOverBowlerRuns: innings.currentOverBowlerRuns ?? 0,
      currentOverLegalBalls: innings.currentOverLegalBalls ?? 0,
    })),
    currentInnings: match.currentInnings,
    maxOvers: match.maxOvers,
    lastEventSequence: match.lastEventSequence,
    result: {
      type: match.result?.type ?? null,
      winnerTeamId: match.result?.winnerTeamId
        ? String(match.result.winnerTeamId)
        : null,
      summary: match.result?.summary ?? '',
    },
  }
}

function toObjectId(value: string): Types.ObjectId {
  return new Types.ObjectId(value)
}

function toPersistedInnings(
  innings: ScoringInningsState,
): PersistedMatch['innings'][number] {
  return {
    inningsNumber: innings.inningsNumber,
    battingTeam: toObjectId(innings.battingTeam),
    bowlingTeam: toObjectId(innings.bowlingTeam),
    runs: innings.runs,
    wickets: innings.wickets,
    legalBalls: innings.legalBalls,
    striker: innings.striker ? toObjectId(innings.striker) : undefined,
    nonStriker: innings.nonStriker ? toObjectId(innings.nonStriker) : undefined,
    currentBowler: innings.currentBowler
      ? toObjectId(innings.currentBowler)
      : undefined,
    previousBowler: innings.previousBowler
      ? toObjectId(innings.previousBowler)
      : undefined,
    extras: innings.extras,
    battingStats: innings.battingStats.map((stat) => ({
      playerId: toObjectId(stat.playerId),
      runs: stat.runs,
      ballsFaced: stat.ballsFaced,
      fours: stat.fours,
      sixes: stat.sixes,
      isOut: stat.isOut,
      dismissalDetails: stat.dismissalDetails
        ? {
            isWicket: stat.dismissalDetails.isWicket,
            dismissalType: stat.dismissalDetails.dismissalType,
            dismissedPlayerId: stat.dismissalDetails.dismissedPlayerId
              ? toObjectId(stat.dismissalDetails.dismissedPlayerId)
              : undefined,
            bowlerId: stat.dismissalDetails.bowlerId
              ? toObjectId(stat.dismissalDetails.bowlerId)
              : undefined,
          }
        : undefined,
    })),
    bowlingStats: innings.bowlingStats.map((stat) => ({
      playerId: toObjectId(stat.playerId),
      legalBalls: stat.legalBalls,
      runsConceded: stat.runsConceded,
      wickets: stat.wickets,
      maidens: stat.maidens,
      wides: stat.wides,
      noBalls: stat.noBalls,
    })),
    target: innings.target,
    isCompleted: innings.isCompleted,
    battingOrder: innings.battingOrder.map(toObjectId),
    nextBatterIndex: innings.nextBatterIndex,
    currentOverBowlerRuns: innings.currentOverBowlerRuns,
    currentOverLegalBalls: innings.currentOverLegalBalls,
  }
}

export class MatchPersistenceService {
  async loadMatch(matchId: string): Promise<PersistedMatch | null> {
    return Match.findById(matchId).lean<PersistedMatch>().exec()
  }

  async loadScoringMatch(matchId: string): Promise<ScoringMatchState | null> {
    const match = await this.loadMatch(matchId)
    return match ? toScoringMatch(match) : null
  }

  async startMatch(matchId: string, intervalMs = predictionIntervalMs): Promise<ScoringMatchState | null> {
    const match = await this.loadMatch(matchId)
    if (!match) return null
    if (match.status !== 'scheduled') return null

    const session = await mongoose.startSession()
    try {
      await session.withTransaction(async () => {
        const latest = await Match.findOne({
          _id: matchId,
          __v: match.__v,
          status: 'scheduled',
        }).session(session).exec()
        if (!latest) throw new MatchVersionConflictError()

        await lockWindows(matchId, session, 'winner')
        await openOver(matchId, 1, 0, session)
        await openBall(matchId, latest.lastEventSequence + 1, 1, intervalMs, session)

        const battingTeam =
          latest.toss.tossWinner
            ? latest.toss.tossDecision === 'bat'
              ? latest.toss.tossWinner
              : latest.toss.tossWinner.equals(latest.teamA)
                ? latest.teamB
                : latest.teamA
            : latest.teamA
        const bowlingTeam =
          String(battingTeam) === String(latest.teamA)
            ? latest.teamB
            : latest.teamA
        const battingXI =
          String(battingTeam) === String(latest.teamA)
            ? latest.teamAPlayingXI
            : latest.teamBPlayingXI
        const bowlingXI =
          String(battingTeam) === String(latest.teamA)
            ? latest.teamBPlayingXI
            : latest.teamAPlayingXI

        const firstInnings = {
          inningsNumber: 1 as const,
          battingTeam,
          bowlingTeam,
          runs: 0,
          wickets: 0,
          legalBalls: 0,
          striker: battingXI[0],
          nonStriker: battingXI[1],
          currentBowler: bowlingXI[0],
          previousBowler: undefined,
          extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
          battingStats: [],
          bowlingStats: [],
          target: null,
          isCompleted: false,
          battingOrder: battingXI,
          nextBatterIndex: 2,
          currentOverBowlerRuns: 0,
          currentOverLegalBalls: 0,
        }

        await Match.updateOne(
          { _id: matchId, __v: match.__v, status: 'scheduled' },
          {
            $set: {
              status: 'live',
              innings: [firstInnings],
              currentInnings: 1,
              lastEventSequence: 0,
              simulationEnabled: true,
              startedAt: new Date(),
            },
            $inc: { __v: 1 },
          },
          { session },
        ).exec()
      })
    } catch (error) {
      this.translateTransactionError(error)
      throw error
    } finally {
      await session.endSession()
    }
    return this.loadScoringMatch(matchId)
  }

  async pauseMatch(matchId: string): Promise<void> {
    await mongoose.connection.transaction(async session => {
      const result = await Match.updateOne(
        { _id: matchId, status: { $in: ['live', 'innings_break'] } },
        { $set: { status: 'paused' }, $inc: { __v: 1 } }, { session },
      )
      if (result.matchedCount) await lockWindows(matchId, session)
    })
  }

  async cancelMatch(matchId: string): Promise<boolean> {
    const match = await Match.findById(matchId).select('status').lean().exec()
    if (!match) return false
    if (['completed', 'cancelled'].includes(match.status)) {
      throw new MatchVersionConflictError('Match cannot be cancelled in its current state')
    }

    return mongoose.connection.transaction(async session => {
      const result = await Match.updateOne(
        { _id: matchId, status: match.status },
        { $set: { status: 'cancelled', completedAt: new Date() }, $inc: { __v: 1 } }, { session },
      )
      if (result.matchedCount) await lockWindows(matchId, session)
      return result.matchedCount === 1
    })
  }

  async resumeMatch(matchId: string): Promise<ScoringMatchState | null> {
    const match = await Match.findById(matchId).lean<PersistedMatch>().exec()
    if (!match || match.status !== 'paused') return null
    if (match.currentInnings === null && match.innings.length > 0) {
      await Match.updateOne(
        { _id: matchId, status: 'paused' },
        { $set: { status: 'innings_break', currentInnings: null }, $inc: { __v: 1 } },
      ).exec()
    } else {
      await Match.updateOne(
        { _id: matchId, status: 'paused' },
        { $set: { status: 'live' }, $inc: { __v: 1 } },
      ).exec()
    }
    return this.loadScoringMatch(matchId)
  }

  async resumeAfterInningsBreak(matchId: string, intervalMs = predictionIntervalMs): Promise<ScoringMatchState | null> {
    await mongoose.connection.transaction(async session => {
      const match = await Match.findOneAndUpdate(
        { _id: matchId, status: 'innings_break', currentInnings: null },
        { $set: { status: 'live', currentInnings: 2 }, $inc: { __v: 1 } }, { session },
      )
      if (match) {
        await openOver(matchId, 2, 0, session)
        await openBall(matchId, match.lastEventSequence + 1, 2, intervalMs, session)
      }
    })
    return this.loadScoringMatch(matchId)
  }

  // Commit the lock before drawing any random outcome, even if persistence later fails.
  async prepareDelivery(matchId: string): Promise<ScoringMatchState | null> {
    return mongoose.connection.transaction(async session => {
      const match = await Match.findOne({ _id: matchId, status: 'live' })
        .session(session).lean<PersistedMatch>()
      if (!match || !match.currentInnings) return null
      const innings = match.innings[match.currentInnings - 1]!
      const keys = [`ball:${match.lastEventSequence + 1}`]
      if (innings.legalBalls % 6 === 0) {
        keys.push(overKey(match.currentInnings, Math.floor(innings.legalBalls / 6)))
      }
      await lockWindows(matchId, session, keys)
      return toScoringMatch(match)
    })
  }

  async persistBallEvent(
    matchId: string,
    event: ValidatedScoringEvent,
    intervalMs = predictionIntervalMs,
  ): Promise<CommittedSimulationResult | null> {
    const session = await mongoose.startSession()
    let committed: CommittedSimulationResult | null = null
    try {
      await session.withTransaction(async () => {
        // A retried transaction may find the event already committed by another writer.
        committed = null
        const match = await Match.findById(matchId).lean<PersistedMatch>().session(session).exec()
        if (!match) return

        const stableEventId = `sim-${matchId}-${event.sequenceNumber}`
        const existing = await BallEvent.findOne({ eventId: stableEventId })
          .session(session)
          .lean()
          .exec()
        if (existing) return

        if (match.status !== 'live') return
        if (match.lastEventSequence + 1 !== event.sequenceNumber) {
          throw new MatchVersionConflictError()
        }

        await lockWindows(matchId, session, [
          `ball:${event.sequenceNumber}`, overKey(event.inningsNumber, event.overNumber),
        ])
        const scoringMatch = toScoringMatch(match)
        const scoringResult = applyBallEvent(scoringMatch, event)

        const updateResult = await Match.updateOne(
          {
            _id: matchId,
            __v: match.__v,
            status: 'live',
            lastEventSequence: match.lastEventSequence,
          },
          {
            $set: {
              status: scoringResult.match.status,
              innings: scoringResult.match.innings.map(toPersistedInnings),
              currentInnings: scoringResult.match.currentInnings,
              lastEventSequence: scoringResult.match.lastEventSequence,
              result: {
                type: scoringResult.match.result.type,
                winnerTeamId: scoringResult.match.result.winnerTeamId
                  ? toObjectId(scoringResult.match.result.winnerTeamId)
                  : null,
                summary: scoringResult.match.result.summary,
              },
              ...(scoringResult.matchCompleted
                ? { completedAt: new Date() }
                : {}),
            },
            $inc: { __v: 1 },
          },
          { session },
        ).exec()
        if (updateResult.matchedCount !== 1) {
          throw new MatchVersionConflictError()
        }

        const next = scoringResult.match
        if (scoringResult.inningsCompleted || scoringResult.matchCompleted) {
          await lockWindows(matchId, session)
        } else if (event.ballNumber === 1) {
          await openOver(matchId, event.inningsNumber, event.overNumber + 1, session)
        }
        if (next.status === 'live' && next.currentInnings) {
          await openBall(matchId, next.lastEventSequence + 1, next.currentInnings, intervalMs, session)
        }

        // The immutable cycle offset and version-checked local sequence
        // allocate a global number inside the same transaction as the score.
        if (match.demoCycle !== undefined && match.demoOffset === undefined) {
          throw new Error('Missing demo cycle offset')
        }
        const stream = match.demoOffset === undefined ? {} : {
          streamId: 'demo' as const, demoCycle: match.demoCycle,
          streamSequence: match.demoOffset + event.sequenceNumber,
        }
        const scored = next.innings.find(i => i.inningsNumber === event.inningsNumber)
        if (!scored) throw new Error('Missing scoring innings')
        const eventDocument = await BallEvent.create(
          [{
            matchId: toObjectId(matchId),
            ...stream,
            scoreAfter: { runs: scored.runs, wickets: scored.wickets },
            eventId: stableEventId,
            sequenceNumber: event.sequenceNumber,
            inningsNumber: event.inningsNumber,
            overNumber: event.overNumber,
            ballNumber: event.ballNumber,
            batterId: toObjectId(event.batterId),
            bowlerId: toObjectId(event.bowlerId),
            runsOffBat: event.runsOffBat,
            extras: event.extras,
            totalRuns: event.totalRuns,
            isLegalDelivery: event.isLegalDelivery,
            wicket: {
              isWicket: event.wicket.isWicket,
              dismissalType: event.wicket.dismissalType,
              dismissedPlayerId: event.wicket.dismissedPlayerId
                ? toObjectId(event.wicket.dismissedPlayerId)
                : undefined,
              bowlerId:
                event.wicket.isWicket &&
                event.wicket.dismissalType !== 'run_out'
                  ? toObjectId(event.bowlerId)
                  : undefined,
            },
            commentary: event.commentary ?? '',
            commentarySource: 'fallback',
            commentaryStatus: aiConfig.AI_ENABLED && !aiConfig.error ? 'pending' : 'done',
            commentaryAt: new Date(),
          }],
          { session },
        )

        const firstDocument = eventDocument[0]
        if (!firstDocument) throw new Error('BallEvent insert returned no document')

        committed = {
          ...stream,
          match: scoringResult.match,
          event,
          eventDocumentId: String(firstDocument._id),
          matchVersion: match.__v + 1,
          timestamp:
            firstDocument.createdAt instanceof Date
              ? firstDocument.createdAt.toISOString()
              : new Date().toISOString(),
          inningsCompleted: scoringResult.inningsCompleted,
          matchCompleted: scoringResult.matchCompleted,
        }
      })
    } catch (error) {
      this.translateTransactionError(error)
      throw error
    } finally {
      await session.endSession()
    }
    return committed
  }

  private translateTransactionError(error: unknown): void {
    const codeName =
      typeof error === 'object' &&
      error !== null &&
      'codeName' in error
        ? String(error.codeName)
        : ''
    const code =
      typeof error === 'object' &&
      error !== null &&
      'code' in error
        ? Number(error.code)
        : 0
    if (codeName === 'IllegalOperation' || code === 20) {
      throw new TransactionNotSupportedError(
        'MongoDB transactions are not supported by the active deployment',
      )
    }
  }
}
