import type { SimulationEvent } from '../simulator/simulation-publisher.js'
import type {
  MatchStatus,
  ScoringMatchState,
  ScoringInningsState,
  Extras,
} from '../types/cricket.types.js'
import {
  currentRunRate,
  legalBallsToOversNotation,
  remainingBalls,
  remainingRuns,
  requiredRunRate,
} from '../engine/cricket-calculations.js'
import { matchRoomName } from './match-room.js'
import { tryGetSocketServer } from './socket-server.js'
import type {
  MatchBallPayload,
  MatchCompletePayload,
  MatchInningsCompletePayload,
  MatchOverCompletePayload,
  MatchScoreSnapshot,
  MatchScoreUpdatePayload,
  MatchStatusUpdatePayload,
  MatchWicketPayload,
  BroadcastMatchResult,
} from './match-broadcast.types.js'

function safeRound(value: number): number {
  return Number.isFinite(value) ? Number(value.toFixed(2)) : 0
}

function scoreSnapshot(
  match: ScoringMatchState,
  innings: ScoringInningsState,
): MatchScoreSnapshot {
  const runsRemaining = remainingRuns(innings.target, innings.runs)
  const ballsRemaining = remainingBalls(
    innings.legalBalls,
    match.maxOvers * 6,
  )
  return {
    runs: innings.runs,
    wickets: innings.wickets,
    legalBalls: innings.legalBalls,
    overs: legalBallsToOversNotation(innings.legalBalls),
    target: innings.target,
    runsRequired: runsRemaining,
    remainingLegalBalls: ballsRemaining,
    currentRunRate: safeRound(
      currentRunRate(innings.runs, innings.legalBalls),
    ),
    requiredRunRate: safeRound(
      requiredRunRate(
        innings.target,
        innings.runs,
        innings.legalBalls,
        match.maxOvers * 6,
      ),
    ),
  }
}

function extrasFromEvent(extras: Extras): Extras {
  return {
    wides: extras.wides,
    noBalls: extras.noBalls,
    byes: extras.byes,
    legByes: extras.legByes,
  }
}

export class MatchBroadcaster {
  private readonly publishQueues = new Map<string, Promise<void>>()

  publish(event: SimulationEvent): void {
    const io = tryGetSocketServer()
    if (!io) return

    const previous = this.publishQueues.get(event.matchId) ?? Promise.resolve()
    const next = previous
      .catch(() => undefined)
      .then(() => this.publishEvent(io, event))

    this.publishQueues.set(event.matchId, next)
    void next.finally(() => {
      if (this.publishQueues.get(event.matchId) === next) {
        this.publishQueues.delete(event.matchId)
      }
    })
  }

  publishLifecycle(
    matchId: string,
    status: MatchStatus,
    matchVersion: number,
    result: BroadcastMatchResult | null = null,
  ): void {
    this.publish({
      type: 'match.status',
      matchId,
      status,
      matchVersion,
      result,
    } as SimulationEvent)
  }

  private publishEvent(
    io: NonNullable<ReturnType<typeof tryGetSocketServer>>,
    event: SimulationEvent,
  ): void {
    try {
      const target = matchRoomName(event.matchId)
      const room = event.type === 'ball.committed' && event.result.demoCycle
        ? [target, matchRoomName('demo')] : target

      if (event.type === 'ball.committed') {
        const committed = event.result
        const match = committed.match
        const innings = match.innings.find(
          (item) => item.inningsNumber === committed.event.inningsNumber,
        )
        if (!innings) return

        const score = scoreSnapshot(match, innings)
        const timestamp = committed.timestamp
        const eventId = `sim-${event.matchId}-${committed.event.sequenceNumber}`
        const matchVersion = committed.matchVersion
        const ballPayload: MatchBallPayload = {
          ...(committed.demoCycle && { demoCycle: committed.demoCycle, streamSequence: committed.streamSequence }),
          matchId: event.matchId,
          eventId,
          matchVersion,
          sequenceNumber: committed.event.sequenceNumber,
          inningsNumber: committed.event.inningsNumber,
          overNumber: committed.event.overNumber,
          ballNumber: committed.event.ballNumber,
          deliveryNotation: `${committed.event.overNumber}.${committed.event.ballNumber}`,
          batterId: committed.event.batterId,
          bowlerId: committed.event.bowlerId,
          runsOffBat: committed.event.runsOffBat,
          extras: extrasFromEvent(committed.event.extras),
          totalRuns: committed.event.totalRuns,
          isLegalDelivery: committed.event.isLegalDelivery,
          wicket: {
            isWicket: committed.event.wicket.isWicket,
            dismissalType: committed.event.wicket.dismissalType,
            dismissedPlayerId: committed.event.wicket.dismissedPlayerId,
          },
          commentary: committed.event.commentary ?? '',
          timestamp,
        }

        io.to(room).emit('match:ball', ballPayload)

        const scorePayload: MatchScoreUpdatePayload = {
          matchId: event.matchId,
          matchVersion,
          sequenceNumber: committed.event.sequenceNumber,
          inningsNumber: committed.event.inningsNumber,
          status: match.status,
          score,
          strikerId: innings.striker,
          nonStrikerId: innings.nonStriker,
          currentBowlerId: innings.currentBowler,
          timestamp,
        }
        io.to(room).emit('match:score:update', scorePayload)

        if (committed.event.wicket.isWicket) {
          io.to(room).emit('match:wicket', {
            matchId: event.matchId,
            eventId,
            matchVersion,
            sequenceNumber: committed.event.sequenceNumber,
            inningsNumber: committed.event.inningsNumber,
            wicket: {
              isWicket: true,
              dismissalType: committed.event.wicket.dismissalType,
              dismissedPlayerId: committed.event.wicket.dismissedPlayerId,
            },
            score,
            timestamp,
          } satisfies MatchWicketPayload)
        }

        if (
          committed.event.isLegalDelivery &&
          innings.legalBalls > 0 &&
          innings.legalBalls % 6 === 0
        ) {
          io.to(room).emit('match:over:complete', {
            matchId: event.matchId,
            eventId,
            matchVersion,
            sequenceNumber: committed.event.sequenceNumber,
            inningsNumber: committed.event.inningsNumber,
            overNumber: Math.floor(innings.legalBalls / 6) - 1,
            score,
            timestamp,
          } satisfies MatchOverCompletePayload)
        }

        if (committed.inningsCompleted) {
          const nextInnings =
            committed.event.inningsNumber === 1 &&
            match.innings.some((item) => item.inningsNumber === 2)
              ? 2
              : null
          io.to(room).emit('match:innings:complete', {
            matchId: event.matchId,
            eventId,
            matchVersion,
            sequenceNumber: committed.event.sequenceNumber,
            inningsNumber: committed.event.inningsNumber,
            status: match.status,
            score,
            nextInnings,
            target: innings.target,
            timestamp,
          } satisfies MatchInningsCompletePayload)
        }

        if (committed.matchCompleted) {
          io.to(room).emit('match:status:update', {
            matchId: event.matchId,
            matchVersion,
            status: 'completed',
            sequenceNumber: committed.event.sequenceNumber,
            timestamp,
            result: {
              type: committed.match.result.type,
              winnerTeamId: committed.match.result.winnerTeamId,
              summary: committed.match.result.summary,
            },
          } satisfies MatchStatusUpdatePayload)
          io.to(room).emit('match:complete', {
            matchId: event.matchId,
            eventId,
            matchVersion,
            sequenceNumber: committed.event.sequenceNumber,
            status: 'completed',
            result: match.result,
            timestamp,
          } satisfies MatchCompletePayload)
        }
        return
      }

      if (event.type === 'match.status') {
        io.to(room).emit('match:status:update', {
          matchId: event.matchId,
          matchVersion: event.matchVersion,
          status: event.status,
          sequenceNumber: null,
          timestamp: new Date().toISOString(),
          result: event.result,
        } satisfies MatchStatusUpdatePayload)
      }
    } catch (error) {
      console.error('Socket.IO match broadcast failed', {
        matchId: event.matchId,
        eventType: event.type,
        error: error instanceof Error ? error.message : 'Unknown broadcast error',
      })
    }
  }
}

export const matchBroadcaster = new MatchBroadcaster()
