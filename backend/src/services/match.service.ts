import { latestDemo } from './demo-match.service.js'
import { settlementWorker } from './settlement-worker.js'
import { openWinner } from './opportunity.service.js'
import mongoose, { Types } from 'mongoose'
import { AppError } from '../utils/AppError.js'
import { Match } from '../models/match.model.js'
import { Team } from '../models/team.model.js'
import { Player } from '../models/player.model.js'
import { MatchPersistenceService } from './match-persistence.service.js'
import { simulationManager } from '../simulator/simulation-runtime.js'
import { MatchEventHistoryService } from './match-event-history.service.js'
import { matchBroadcaster } from '../sockets/match-broadcaster.js'

export interface CreateMatchInput {
  title: string
  teamAId: string
  teamBId: string
  teamAPlayingXI: string[]
  teamBPlayingXI: string[]
  format: 'T20'
  venue: string
  scheduledAt: string
  simulationEnabled: boolean
  toss?: {
    tossWinnerId: string
    tossDecision: 'bat' | 'bowl'
  }
}

function publicMatchQuery() {
  return Match.find()
    .populate('teamA', 'name shortName country primaryColor logoUrl')
    .populate('teamB', 'name shortName country primaryColor logoUrl')
    .populate('teamAPlayingXI', 'name role jerseyNumber')
    .populate('teamBPlayingXI', 'name role jerseyNumber')
}

export class MatchService {
  private readonly eventHistory = new MatchEventHistoryService()

  constructor(private readonly persistence = new MatchPersistenceService()) {}

  async listMatches(input: {
    status?: string
    teamId?: string
    page: number
    limit: number
    sort: string
  }) {
    const filter: Record<string, unknown> = {}
    if (input.status) filter.status = input.status
    if (input.teamId) {
      filter.$or = [{ teamA: input.teamId }, { teamB: input.teamId }]
    }

    const skip = (input.page - 1) * input.limit
    const sort: Record<string, 1 | -1> = input.sort.startsWith('-')
      ? { scheduledAt: -1 }
      : { scheduledAt: 1 }
    // Pin the active cycle once, ahead of ordinary pagination. Completed
    // cycles remain addressable by ObjectId without flooding the dashboard.
    const current = await latestDemo().select('_id')
    const demo = current && await publicMatchQuery().findOne({ ...filter, _id: current._id }).lean()
    const pinned = demo ? 1 : 0
    filter.demoCycle = { $exists: false }
    const capacity = input.limit - (skip === 0 ? pinned : 0)
    const [matches, ordinaryCount] = await Promise.all([
      capacity === 0 ? [] : publicMatchQuery()
        .where(filter)
        .sort(sort)
        .skip(Math.max(0, skip - pinned))
        .limit(capacity)
        .lean()
        .exec(),
      Match.countDocuments(filter).exec(),
    ])

    return {
      items: demo && skip === 0 ? [{
        ...demo, id: 'demo', publicId: 'demo', streamSequence: (demo.demoOffset ?? 0) + demo.lastEventSequence,
      }, ...matches] : matches,
      pagination: {
        page: input.page,
        limit: input.limit,
        total: ordinaryCount + pinned,
        totalPages: Math.ceil((ordinaryCount + pinned) / input.limit),
      },
    }
  }

  async getMatch(id: string) {
    const match = await Match.findById(id)
      .populate('teamA', 'name shortName country primaryColor logoUrl')
      .populate('teamB', 'name shortName country primaryColor logoUrl')
      .populate('teamAPlayingXI', 'name role jerseyNumber')
      .populate('teamBPlayingXI', 'name role jerseyNumber')
      .lean()
      .exec()
    if (!match) throw new AppError('Match not found', 404)
    return match
  }

  async createMatch(input: CreateMatchInput, createdById: string) {
    if (!Types.ObjectId.isValid(createdById)) {
      throw new AppError('Invalid authenticated user', 401)
    }
    if (input.teamAId === input.teamBId) {
      throw new AppError('Team A and Team B must be different', 400)
    }

    const [teamA, teamB] = await Promise.all([
      Team.findById(input.teamAId).lean().exec(),
      Team.findById(input.teamBId).lean().exec(),
    ])
    if (!teamA) throw new AppError('Team A not found', 404)
    if (!teamB) throw new AppError('Team B not found', 404)

    const [teamAPlayers, teamBPlayers] = await Promise.all([
      Player.find({
        _id: { $in: input.teamAPlayingXI },
        teamId: input.teamAId,
      })
        .select('_id')
        .lean()
        .exec(),
      Player.find({
        _id: { $in: input.teamBPlayingXI },
        teamId: input.teamBId,
      })
        .select('_id')
        .lean()
        .exec(),
    ])

    if (teamAPlayers.length !== 11) {
      throw new AppError('Team A playing XI contains missing or foreign players', 400)
    }
    if (teamBPlayers.length !== 11) {
      throw new AppError('Team B playing XI contains missing or foreign players', 400)
    }

    if (
      input.toss &&
      input.toss.tossWinnerId !== input.teamAId &&
      input.toss.tossWinnerId !== input.teamBId
    ) {
      throw new AppError('Toss winner must be one of the match teams', 400)
    }

    const scheduledAt = new Date(input.scheduledAt)
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new AppError('Scheduled date is invalid', 400)
    }

    const match = new Match({
      title: input.title,
      teamA: input.teamAId,
      teamB: input.teamBId,
      teamAPlayingXI: input.teamAPlayingXI,
      teamBPlayingXI: input.teamBPlayingXI,
      format: input.format,
      venue: input.venue,
      scheduledAt,
      status: 'scheduled',
      toss: input.toss
        ? {
            tossWinner: input.toss.tossWinnerId,
            tossDecision: input.toss.tossDecision,
          }
        : {},
      innings: [],
      currentInnings: null,
      maxOvers: 20,
      lastEventSequence: 0,
      result: {
        type: null,
        winnerTeamId: null,
        summary: '',
      },
      simulationEnabled: input.simulationEnabled,
      createdBy: createdById,
    })

    await mongoose.connection.transaction(async session => {
      await match.save({ session })
      await openWinner(match, session)
    })
    return this.getMatch(String(match._id))
  }

  async startMatch(id: string) {
    const scheduledMatch = await Match.findById(id).lean().exec()
    if (!scheduledMatch) throw new AppError('Match not found', 404)
    if (scheduledMatch.status !== 'scheduled') {
      throw new AppError('Only scheduled matches can be started', 409)
    }

    const started = await simulationManager.start(id)
    if (!started) throw new AppError('Match could not be started', 409)
    const match = await this.getMatch(id)
    matchBroadcaster.publishLifecycle(
      id,
      match.status,
      Number(match.__v ?? 0),
      match.result
        ? {
            type: match.result.type,
            winnerTeamId: match.result.winnerTeamId
              ? String(match.result.winnerTeamId)
              : null,
            summary: match.result.summary,
          }
        : null,
    )
    return match
  }

  async pauseMatch(id: string) {
    const currentMatch = await Match.findById(id).lean().exec()
    if (!currentMatch) throw new AppError('Match not found', 404)
    if (currentMatch.status !== 'live' && currentMatch.status !== 'innings_break') {
      throw new AppError('Only live or innings-break matches can be paused', 409)
    }
    await simulationManager.pause(id)
    const updatedMatch = await this.getMatch(id)
    matchBroadcaster.publishLifecycle(
      id,
      updatedMatch.status,
      Number(updatedMatch.__v ?? 0),
    )
    return updatedMatch
  }

  async resumeMatch(id: string) {
    const currentMatch = await Match.findById(id).lean().exec()
    if (!currentMatch) throw new AppError('Match not found', 404)
    if (currentMatch.status !== 'paused') {
      throw new AppError('Only paused matches can be resumed', 409)
    }
    const resumed = await simulationManager.resume(id)
    if (!resumed) throw new AppError('Match could not be resumed', 409)
    const updatedMatch = await this.getMatch(id)
    matchBroadcaster.publishLifecycle(
      id,
      updatedMatch.status,
      Number(updatedMatch.__v ?? 0),
    )
    return updatedMatch
  }

  async cancelMatch(id: string) {
    const currentMatch = await Match.findById(id).lean().exec()
    if (!currentMatch) throw new AppError('Match not found', 404)
    if (currentMatch.status === 'completed' || currentMatch.status === 'cancelled') {
      throw new AppError('Completed or cancelled matches cannot be cancelled', 409)
    }
    const cancelled = await this.persistence.cancelMatch(id)
    await simulationManager.stop(id)
    if (!cancelled) throw new AppError('Match could not be cancelled', 409)
    const match = await this.getMatch(id)
    settlementWorker.signal({
      type: 'match.status', matchId: id, status: 'cancelled', matchVersion: Number(match.__v ?? 0), result: null,
    })
    matchBroadcaster.publishLifecycle(
      id,
      match.status,
      Number(match.__v ?? 0),
    )
    return match
  }

  async getEvents(
    id: string,
    input: {
      inningsNumber?: number
      afterSequence: number
      limit: number
    },
    committedThroughSequence?: number,
  ) {
    return this.eventHistory.getEvents(id, input, committedThroughSequence)
  }
}
