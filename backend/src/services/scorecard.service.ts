import mongoose, { Types } from 'mongoose'
import { BallEvent } from '../models/ball-event.model.js'
import { Match, type IMatch, type IMatchInnings } from '../models/match.model.js'
import { Player, type IPlayer } from '../models/player.model.js'
import { Team, type ITeam } from '../models/team.model.js'
import type { BallEvent as BallEventData } from '../types/cricket.types.js'
import { AppError } from '../utils/AppError.js'
import {
  battingStrikeRate,
  bowlingEconomy,
  currentRunRate,
  legalBallsToOversNotation,
  remainingBalls,
  remainingRuns,
  requiredRunRate,
} from '../engine/cricket-calculations.js'
import { MatchEventHistoryService } from './match-event-history.service.js'

interface MatchSnapshot extends IMatch {
  _id: Types.ObjectId
  __v: number
}

interface TeamSnapshot extends Pick<ITeam, 'name' | 'shortName' | 'country'> {
  _id: Types.ObjectId
}

interface PlayerSnapshot extends Pick<IPlayer, 'name'> {
  _id: Types.ObjectId
}

interface EventSnapshot
  extends Pick<
    BallEventData,
    | 'eventId'
    | 'sequenceNumber'
    | 'inningsNumber'
    | 'overNumber'
    | 'ballNumber'
    | 'batterId'
    | 'bowlerId'
    | 'runsOffBat'
    | 'extras'
    | 'totalRuns'
    | 'isLegalDelivery'
    | 'wicket'
    | 'commentarySource'
    | 'commentary'
    | 'createdAt'
  > {
  _id: Types.ObjectId
}

interface ReadSnapshot {
  match: MatchSnapshot
  teams: Map<string, TeamSnapshot>
  players: Map<string, PlayerSnapshot>
}

type TeamView = {
  id: string
  name: string
  shortName: string
}

type PlayerView = {
  id: string
  name: string
}

type InningsStatus =
  | 'scheduled'
  | 'in_progress'
  | 'paused'
  | 'innings_break'
  | 'completed'
  | 'cancelled'

function idOf(value: Types.ObjectId | string | null | undefined): string | null {
  return value == null ? null : String(value)
}

function roundedRate(value: number): number {
  if (!Number.isFinite(value)) {
    throw new AppError('A match statistic could not be calculated', 500)
  }
  return Number(value.toFixed(2))
}

function requireTeam(
  teams: Map<string, TeamSnapshot>,
  id: Types.ObjectId | string,
): TeamSnapshot {
  const team = teams.get(String(id))
  if (!team) throw new AppError('Match team reference is missing', 500)
  return team
}

function requirePlayer(
  players: Map<string, PlayerSnapshot>,
  id: Types.ObjectId | string,
): PlayerSnapshot {
  const player = players.get(String(id))
  if (!player) throw new AppError('Match player reference is missing', 500)
  return player
}

function teamView(
  teams: Map<string, TeamSnapshot>,
  id: Types.ObjectId | string,
): TeamView {
  const team = requireTeam(teams, id)
  return { id: String(team._id), name: team.name, shortName: team.shortName }
}

function playerView(
  players: Map<string, PlayerSnapshot>,
  id: Types.ObjectId | string,
): PlayerView {
  const player = requirePlayer(players, id)
  return { id: String(player._id), name: player.name }
}

function matchResultView(
  match: MatchSnapshot,
  teams: Map<string, TeamSnapshot>,
) {
  return {
    type: match.result.type,
    winner: match.result.winnerTeamId
      ? teamView(teams, match.result.winnerTeamId)
      : null,
    summary: match.result.summary,
  }
}

function extrasTotal(extras: IMatchInnings['extras']): number {
  return extras.wides + extras.noBalls + extras.byes + extras.legByes
}

function inningsStatus(matchStatus: IMatch['status'], completed: boolean): InningsStatus {
  if (matchStatus === 'cancelled') return 'cancelled'
  if (completed) return 'completed'
  if (matchStatus === 'paused') return 'paused'
  if (matchStatus === 'scheduled') return 'scheduled'
  if (matchStatus === 'innings_break') return 'innings_break'
  return 'in_progress'
}

function buildInningsScorecard(
  snapshot: ReadSnapshot,
  innings: IMatchInnings,
) {
  const { match, teams, players } = snapshot
  const battingXI =
    String(innings.battingTeam) === String(match.teamA)
      ? match.teamAPlayingXI
      : match.teamBPlayingXI
  const battingOrder =
    innings.battingOrder.length > 0 ? innings.battingOrder : battingXI
  const battingStats = new Map(
    innings.battingStats.map((stat) => [String(stat.playerId), stat]),
  )
  const currentBatters = new Set(
    [idOf(innings.striker), idOf(innings.nonStriker)].filter(
      (id): id is string => id !== null,
    ),
  )

  const batting = battingOrder.map((playerId, index) => {
    const key = String(playerId)
    const stats = battingStats.get(key)
    const details = stats?.dismissalDetails
    const status = stats?.isOut
      ? 'dismissed'
      : currentBatters.has(key)
        ? 'batting'
        : stats
          ? 'not_out'
          : 'yet_to_bat'

    return {
      player: playerView(players, playerId),
      battingPosition: index + 1,
      runs: stats?.runs ?? 0,
      ballsFaced: stats?.ballsFaced ?? 0,
      fours: stats?.fours ?? 0,
      sixes: stats?.sixes ?? 0,
      strikeRate: roundedRate(
        battingStrikeRate(stats?.runs ?? 0, stats?.ballsFaced ?? 0),
      ),
      dismissal: details?.isWicket
        ? {
            type: details.dismissalType ?? null,
            dismissedPlayer: details.dismissedPlayerId
              ? playerView(players, details.dismissedPlayerId)
              : playerView(players, playerId),
            bowler: details.bowlerId
              ? playerView(players, details.bowlerId)
              : null,
          }
        : null,
      status,
      isCurrentStriker: key === idOf(innings.striker),
    }
  })

  const bowlingXI =
    String(innings.bowlingTeam) === String(match.teamA)
      ? match.teamAPlayingXI
      : match.teamBPlayingXI
  const bowlingStats = new Map(
    innings.bowlingStats.map((stat) => [String(stat.playerId), stat]),
  )
  const bowlerOrder = innings.bowlingStats.map((stat) => String(stat.playerId))
  const currentBowlerId = idOf(innings.currentBowler)
  if (currentBowlerId && !bowlerOrder.includes(currentBowlerId)) {
    bowlerOrder.push(currentBowlerId)
  }
  const bowling = bowlerOrder.map((playerId) => {
    const stats = bowlingStats.get(playerId)
    const legalBalls = stats?.legalBalls ?? 0
    return {
      player: playerView(players, playerId),
      legalBalls,
      overs: legalBallsToOversNotation(legalBalls),
      maidens: stats?.maidens ?? 0,
      runsConceded: stats?.runsConceded ?? 0,
      wickets: stats?.wickets ?? 0,
      wides: stats?.wides ?? 0,
      noBalls: stats?.noBalls ?? 0,
      economy: roundedRate(
        bowlingEconomy(stats?.runsConceded ?? 0, legalBalls),
      ),
      isCurrentBowler: playerId === currentBowlerId,
    }
  })

  if (bowling.some((row) => !bowlingXI.some((playerId) => String(playerId) === row.player.id))) {
    throw new AppError('Match bowling statistics reference a foreign player', 500)
  }

  return {
    inningsNumber: innings.inningsNumber,
    battingTeam: teamView(teams, innings.battingTeam),
    bowlingTeam: teamView(teams, innings.bowlingTeam),
    totalRuns: innings.runs,
    totalWickets: innings.wickets,
    legalBalls: innings.legalBalls,
    overs: legalBallsToOversNotation(innings.legalBalls),
    extras: {
      ...innings.extras,
      total: extrasTotal(innings.extras),
    },
    status: inningsStatus(match.status, innings.isCompleted),
    target: innings.target,
    batting,
    bowling,
  }
}

function compactPlayer(
  players: Map<string, PlayerSnapshot>,
  id: Types.ObjectId | string | null | undefined,
): PlayerView | null {
  return id === null || id === undefined ? null : playerView(players, id)
}

function eventOutcome(event: EventSnapshot): string {
  if (event.wicket.isWicket) {
    return event.wicket.dismissalType
      ? `Wicket (${event.wicket.dismissalType.replaceAll('_', ' ')})`
      : 'Wicket'
  }
  if (event.extras.wides > 0) return 'Wide'
  if (event.extras.noBalls > 0) return 'No-ball'
  if (event.totalRuns === 0) return 'Dot ball'
  if (event.runsOffBat === 4) return 'Four'
  if (event.runsOffBat === 6) return 'Six'
  return `${event.totalRuns} run${event.totalRuns === 1 ? '' : 's'}`
}

function formatCommentaryEvent(
  event: EventSnapshot,
  players: Map<string, PlayerSnapshot>,
) {
  const dismissedPlayerId =
    event.wicket.dismissedPlayerId ?? event.batterId
  return {
    eventId: event.eventId,
    timestamp: event.createdAt,
    sequenceNumber: event.sequenceNumber,
    inningsNumber: event.inningsNumber,
    deliveryNotation: `${event.overNumber}.${event.ballNumber}`,
    batter: playerView(players, event.batterId),
    bowler: playerView(players, event.bowlerId),
    outcome: eventOutcome(event),
    runs: {
      offBat: event.runsOffBat,
      extras: event.extras,
      total: event.totalRuns,
    },
    wicket: {
      isWicket: event.wicket.isWicket,
      dismissalType: event.wicket.dismissalType ?? null,
      dismissedPlayer: event.wicket.isWicket
        ? playerView(players, dismissedPlayerId)
        : null,
    },
    commentary: event.commentary,
    commentarySource: event.commentarySource ?? 'fallback',
  }
}

export function buildAdvancedInningsStatistics(
  innings: IMatchInnings,
  events: EventSnapshot[],
  players: Map<string, PlayerSnapshot>,
) {
  const inningsEvents = events.filter(
    (event) => event.inningsNumber === innings.inningsNumber,
  )
  const boundaries = inningsEvents.reduce(
    (total, event) => ({
      fours: total.fours + Number(event.runsOffBat === 4),
      sixes: total.sixes + Number(event.runsOffBat === 6),
    }),
    { fours: 0, sixes: 0 },
  )
  const extras = inningsEvents.reduce(
    (total, event) => ({
      wides: total.wides + event.extras.wides,
      noBalls: total.noBalls + event.extras.noBalls,
      byes: total.byes + event.extras.byes,
      legByes: total.legByes + event.extras.legByes,
    }),
    { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
  )
  const fallOfWickets: Array<{
    wicket: number
    runs: number
    deliveryNotation: string
    sequenceNumber: number
    dismissedPlayer: PlayerView
    dismissalType: string | null
  }> = []
  const previousPartnerships: Array<{
    partnershipNumber: number
    players: Array<PlayerView | null>
    runs: number
    legalBalls: number
    overs: number
  }> = []
  const battingOrder = innings.battingOrder.map(String)
  const pair: Array<string | null> = [
    battingOrder[0] ?? null,
    battingOrder[1] ?? null,
  ]
  const introduced = new Set(pair.filter((id): id is string => id !== null))
  let partnershipRuns = 0
  let partnershipLegalBalls = 0
  let wickets = 0
  let inningsRuns = 0
  let inningsLegalBalls = 0
  const overTotals = new Map<
    number,
    { runs: number; legalBalls: number; cumulativeRuns: number; cumulativeLegalBalls: number }
  >()

  for (const event of inningsEvents) {
    inningsRuns += event.totalRuns
    inningsLegalBalls += Number(event.isLegalDelivery)
    partnershipRuns += event.totalRuns
    partnershipLegalBalls += Number(event.isLegalDelivery)

    const over = overTotals.get(event.overNumber) ?? {
      runs: 0,
      legalBalls: 0,
      cumulativeRuns: 0,
      cumulativeLegalBalls: 0,
    }
    over.runs += event.totalRuns
    over.legalBalls += Number(event.isLegalDelivery)
    over.cumulativeRuns = inningsRuns
    over.cumulativeLegalBalls = inningsLegalBalls
    overTotals.set(event.overNumber, over)

    if (event.wicket.isWicket) {
      wickets += 1
      const dismissedId = String(event.wicket.dismissedPlayerId ?? event.batterId)
      fallOfWickets.push({
        wicket: wickets,
        runs: inningsRuns,
        deliveryNotation: `${event.overNumber}.${event.ballNumber}`,
        sequenceNumber: event.sequenceNumber,
        dismissedPlayer: playerView(players, dismissedId),
        dismissalType: event.wicket.dismissalType ?? null,
      })
      previousPartnerships.push({
        partnershipNumber: previousPartnerships.length + 1,
        players: pair.map((id) => (id ? playerView(players, id) : null)),
        runs: partnershipRuns,
        legalBalls: partnershipLegalBalls,
        overs: legalBallsToOversNotation(partnershipLegalBalls),
      })
      const position = pair.indexOf(dismissedId)
      const nextBatter = battingOrder.find((id) => !introduced.has(id)) ?? null
      if (nextBatter) introduced.add(nextBatter)
      if (position >= 0) pair[position] = nextBatter
      partnershipRuns = 0
      partnershipLegalBalls = 0
    }
  }

  if (
    innings.isCompleted &&
    (partnershipRuns > 0 || partnershipLegalBalls > 0)
  ) {
    previousPartnerships.push({
      partnershipNumber: previousPartnerships.length + 1,
      players: pair.map((id) => (id ? playerView(players, id) : null)),
      runs: partnershipRuns,
      legalBalls: partnershipLegalBalls,
      overs: legalBallsToOversNotation(partnershipLegalBalls),
    })
  }

  const overByOver = [...overTotals.entries()]
    .sort(([left], [right]) => left - right)
    .map(([overNumber, total]) => ({
      overNumber,
      runs: total.runs,
      legalBalls: total.legalBalls,
      cumulativeRuns: total.cumulativeRuns,
      cumulativeLegalBalls: total.cumulativeLegalBalls,
      overs: legalBallsToOversNotation(total.cumulativeLegalBalls),
      runRate: roundedRate(
        currentRunRate(total.cumulativeRuns, total.cumulativeLegalBalls),
      ),
    }))
  const currentPartnership =
    innings.isCompleted
      ? null
      : {
          partnershipNumber: previousPartnerships.length + 1,
          players: pair.map((id) => (id ? playerView(players, id) : null)),
          runs: partnershipRuns,
          legalBalls: partnershipLegalBalls,
          overs: legalBallsToOversNotation(partnershipLegalBalls),
        }

  return {
    inningsNumber: innings.inningsNumber,
    boundaryCount: {
      ...boundaries,
      total: boundaries.fours + boundaries.sixes,
    },
    dotBallCount: inningsEvents.filter((event) => event.totalRuns === 0).length,
    extras: { ...extras, total: Object.values(extras).reduce((sum, runs) => sum + runs, 0) },
    fallOfWickets,
    currentPartnership,
    previousPartnerships,
    overByOver,
  }
}

export class ScorecardService {
  constructor(
    private readonly eventHistory = new MatchEventHistoryService(),
  ) {}

  async getScorecard(matchId: string) {
    const snapshot = await this.loadSnapshot(matchId)
    return {
      matchId: String(snapshot.match._id),
      matchVersion: snapshot.match.__v,
      lastEventSequence: snapshot.match.lastEventSequence,
      title: snapshot.match.title,
      status: snapshot.match.status,
      innings: snapshot.match.innings.map((innings) =>
        buildInningsScorecard(snapshot, innings),
      ),
      result: matchResultView(snapshot.match, snapshot.teams),
    }
  }

  async getSummary(matchId: string) {
    const snapshot = await this.loadSnapshot(matchId)
    const { match, teams, players } = snapshot
    const currentInnings =
      match.currentInnings === null
        ? null
        : match.innings.find(
            (innings) => innings.inningsNumber === match.currentInnings,
          ) ?? null
    const displayInnings =
      currentInnings ?? match.innings.at(-1) ?? null
    const events = await this.getEventPage(snapshot, {
      afterSequence: Math.max(0, match.lastEventSequence - 6),
      limit: 6,
    })

    return {
      matchId: String(match._id),
      title: match.title,
      teams: [teamView(teams, match.teamA), teamView(teams, match.teamB)],
      venue: match.venue,
      format: match.format,
      status: match.status,
      toss: {
        winner: match.toss?.tossWinner
          ? teamView(teams, match.toss.tossWinner)
          : null,
        decision: match.toss?.tossDecision ?? null,
      },
      currentInnings: match.currentInnings,
      currentScore: displayInnings
        ? {
            runs: displayInnings.runs,
            wickets: displayInnings.wickets,
          }
        : null,
      currentOvers: displayInnings
        ? legalBallsToOversNotation(displayInnings.legalBalls)
        : null,
      currentRunRate: displayInnings
        ? roundedRate(currentRunRate(displayInnings.runs, displayInnings.legalBalls))
        : null,
      requiredRunRate: displayInnings?.target !== null && displayInnings
        ? roundedRate(
            requiredRunRate(
              displayInnings.target,
              displayInnings.runs,
              displayInnings.legalBalls,
            ),
          )
        : null,
      target: displayInnings?.target ?? null,
      runsRequired: displayInnings
        ? remainingRuns(displayInnings.target, displayInnings.runs)
        : null,
      remainingLegalBalls: displayInnings
        ? remainingBalls(displayInnings.legalBalls, match.maxOvers * 6)
        : null,
      currentStriker: compactPlayer(players, displayInnings?.striker),
      nonStriker: compactPlayer(players, displayInnings?.nonStriker),
      currentBowler: compactPlayer(players, displayInnings?.currentBowler),
      recentDeliveries: events.items.map((event) =>
        formatCommentaryEvent(event, players),
      ),
      lastEventSequence: match.lastEventSequence,
      matchVersion: match.__v,
      result: matchResultView(match, teams),
    }
  }

  async getStatistics(matchId: string) {
    const snapshot = await this.loadSnapshot(matchId)
    const events = await this.loadCommittedEvents(snapshot)
    this.assertEventTotalsMatchState(snapshot.match, events)
    return {
      matchId: String(snapshot.match._id),
      lastEventSequence: snapshot.match.lastEventSequence,
      matchVersion: snapshot.match.__v,
      innings: snapshot.match.innings.map((innings) =>
        buildAdvancedInningsStatistics(innings, events, snapshot.players),
      ),
    }
  }

  async getCommentary(
    matchId: string,
    query: { inningsNumber?: number; afterSequence: number; limit: number },
  ) {
    const snapshot = await this.loadSnapshot(matchId)
    const result = await this.eventHistory.getEvents(
      matchId,
      query,
      snapshot.match.lastEventSequence,
    )
    return {
      items: result.items.map((event) =>
        formatCommentaryEvent(event, snapshot.players),
      ),
      pagination: result.pagination,
    }
  }

  private async getEventPage(
    snapshot: ReadSnapshot,
    query: { afterSequence: number; limit: number },
  ) {
    return this.eventHistory.getEvents(
      String(snapshot.match._id),
      query,
      snapshot.match.lastEventSequence,
    )
  }

  private async loadSnapshot(matchId: string): Promise<ReadSnapshot> {
    if (!mongoose.Types.ObjectId.isValid(matchId)) {
      throw new AppError('Invalid match ID', 400)
    }

    const match = await Match.findById(matchId)
      .select(
        '_id __v title teamA teamB teamAPlayingXI teamBPlayingXI format venue scheduledAt status toss innings currentInnings maxOvers lastEventSequence result simulationEnabled startedAt completedAt createdAt updatedAt',
      )
      .lean<MatchSnapshot>()
      .exec()
    if (!match) throw new AppError('Match not found', 404)

    const teamIds = [String(match.teamA), String(match.teamB)]
    const playerIds = new Set([
      ...match.teamAPlayingXI.map(String),
      ...match.teamBPlayingXI.map(String),
    ])
    for (const innings of match.innings) {
      for (const stats of [...innings.battingStats, ...innings.bowlingStats]) {
        playerIds.add(String(stats.playerId))
        if ('dismissalDetails' in stats && stats.dismissalDetails?.bowlerId) {
          playerIds.add(String(stats.dismissalDetails.bowlerId))
        }
      }
      for (const playerId of [
        innings.striker,
        innings.nonStriker,
        innings.currentBowler,
      ]) {
        if (playerId) playerIds.add(String(playerId))
      }
    }

    const [teamRows, playerRows] = await Promise.all([
      Team.find({ _id: { $in: teamIds } })
        .select('_id name shortName country')
        .lean<TeamSnapshot[]>()
        .exec(),
      Player.find({ _id: { $in: [...playerIds] } })
        .select('_id name')
        .lean<PlayerSnapshot[]>()
        .exec(),
    ])
    const teams = new Map(teamRows.map((team) => [String(team._id), team]))
    const players = new Map(playerRows.map((player) => [String(player._id), player]))
    requireTeam(teams, match.teamA)
    requireTeam(teams, match.teamB)
    for (const playerId of playerIds) requirePlayer(players, playerId)

    return { match, teams, players }
  }

  private async loadCommittedEvents(snapshot: ReadSnapshot) {
    return BallEvent.find({
      matchId: snapshot.match._id,
      sequenceNumber: { $lte: snapshot.match.lastEventSequence },
    })
      .select(
        '_id sequenceNumber inningsNumber overNumber ballNumber batterId bowlerId runsOffBat extras totalRuns isLegalDelivery wicket commentary commentarySource createdAt',
      )
      .sort({ sequenceNumber: 1 })
      .lean<EventSnapshot[]>()
      .exec()
  }

  private assertEventTotalsMatchState(
    match: MatchSnapshot,
    events: EventSnapshot[],
  ): void {
    for (const innings of match.innings) {
      const inningsEvents = events.filter(
        (event) => event.inningsNumber === innings.inningsNumber,
      )
      const runs = inningsEvents.reduce((sum, event) => sum + event.totalRuns, 0)
      const balls = inningsEvents.reduce(
        (sum, event) => sum + Number(event.isLegalDelivery),
        0,
      )
      const wickets = inningsEvents.reduce(
        (sum, event) => sum + Number(event.wicket.isWicket),
        0,
      )
      const eventExtras = inningsEvents.reduce(
        (total, event) => ({
          wides: total.wides + event.extras.wides,
          noBalls: total.noBalls + event.extras.noBalls,
          byes: total.byes + event.extras.byes,
          legByes: total.legByes + event.extras.legByes,
        }),
        { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
      )
      const extrasMatch =
        eventExtras.wides === innings.extras.wides &&
        eventExtras.noBalls === innings.extras.noBalls &&
        eventExtras.byes === innings.extras.byes &&
        eventExtras.legByes === innings.extras.legByes
      if (
        runs !== innings.runs ||
        balls !== innings.legalBalls ||
        wickets !== innings.wickets ||
        !extrasMatch
      ) {
        throw new AppError(
          'Committed ball history does not match the saved innings score',
          500,
        )
      }
    }
  }
}
