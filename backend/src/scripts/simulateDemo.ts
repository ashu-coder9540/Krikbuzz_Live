import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDB } from '../config/db.js'
import { BallEvent } from '../models/ball-event.model.js'
import { Match } from '../models/match.model.js'
import { Player } from '../models/player.model.js'
import { Team } from '../models/team.model.js'
import { User } from '../models/user.model.js'
import { MatchPersistenceService } from '../services/match-persistence.service.js'
import { SeededRandomGenerator } from '../simulator/random-generator.js'
import { SimulationManager } from '../simulator/simulation-manager.js'
import type { SimulationEvent } from '../simulator/simulation-publisher.js'

async function waitForCompletion(
  persistence: MatchPersistenceService,
  matchId: string,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const match = await persistence.loadMatch(matchId)
    if (match?.status === 'completed') return
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error('Timed out waiting for the demonstration match')
}

async function simulateDemo(): Promise<void> {
  await connectDB()

  const india = await Team.findOne({ shortName: 'IND' }).exec()
  const australia = await Team.findOne({ shortName: 'AUS' }).exec()
  const creator = await User.findOne({}).exec()
  if (!india || !australia || !creator) {
    throw new Error('Seed cricket teams and at least one user before demo')
  }

  const indiaXI = await Player.find({ teamId: india._id }).limit(11).select('_id').lean().exec()
  const australiaXI = await Player.find({ teamId: australia._id }).limit(11).select('_id').lean().exec()
  if (indiaXI.length !== 11 || australiaXI.length !== 11) {
    throw new Error('Seeded playing XIs must contain 11 players each')
  }

  const match = await Match.create({
    title: `Demo simulation ${new Date().toISOString()}`,
    teamA: india._id,
    teamB: australia._id,
    teamAPlayingXI: indiaXI.map((player) => player._id),
    teamBPlayingXI: australiaXI.map((player) => player._id),
    format: 'T20',
    venue: 'Simulation Arena',
    scheduledAt: new Date(),
    status: 'scheduled',
    toss: { tossWinner: india._id, tossDecision: 'bat' },
    innings: [],
    currentInnings: null,
    maxOvers: 20,
    lastEventSequence: 0,
    result: { type: null, winnerTeamId: null, summary: '' },
    simulationEnabled: true,
    createdBy: creator._id,
  })

  const publisher = (event: SimulationEvent): void => {
    if (event.type === 'ball.committed') {
      const innings = event.result.match.innings.find(
        (item) => item.inningsNumber === event.result.event.inningsNumber,
      )
      if (innings) {
        console.info(
          `Over ${event.result.event.overNumber}.${event.result.event.ballNumber} - ${innings.runs}/${innings.wickets} (${innings.legalBalls} legal balls)`,
        )
      }
    } else if (event.type === 'innings.completed') {
      console.info(`Innings ${event.inningsNumber} completed`)
    } else if (event.type === 'match.completed') {
      console.info(`Match completed: ${event.result.summary}`)
    } else if (event.type === 'simulation.error') {
      console.error('Simulation error:', event.error)
    }
  }

  const persistence = new MatchPersistenceService()
  const manager = new SimulationManager(
    persistence,
    new SeededRandomGenerator(2026),
    publisher,
    undefined,
    5,
    100,
  )

  await manager.start(String(match._id))
  await waitForCompletion(persistence, String(match._id), 300_000)
  await manager.stopAll()

  const events = await BallEvent.find({ matchId: match._id })
    .sort({ sequenceNumber: 1 })
    .lean()
    .exec()
  const finalMatch = await persistence.loadMatch(String(match._id))
  const firstInnings = finalMatch?.innings[0]
  const secondInnings = finalMatch?.innings[1]
  const expectedSequences = Array.from({ length: events.length }, (_, index) => index + 1)
  const actualSequences = events.map((event) => event.sequenceNumber)
  const sequenceMatches =
    actualSequences.length === expectedSequences.length &&
    actualSequences.every((sequence, index) => sequence === expectedSequences[index])
  const firstHistoryRuns = events
    .filter((event) => event.inningsNumber === 1)
    .reduce((sum, event) => sum + event.totalRuns, 0)
  const secondHistoryRuns = events
    .filter((event) => event.inningsNumber === 2)
    .reduce((sum, event) => sum + event.totalRuns, 0)
  const historyMatchesMatch =
    firstHistoryRuns === (firstInnings?.runs ?? 0) &&
    (!secondInnings || secondHistoryRuns === secondInnings.runs)
  if (!sequenceMatches || !historyMatchesMatch) {
    throw new Error('Persisted delivery history does not match the final match state')
  }
  console.info(
    `Demo complete: ${events.length} events, sequences consistent: ${sequenceMatches}, history totals consistent: ${historyMatchesMatch}, final result: ${finalMatch?.result.summary ?? 'unknown'}, innings: ${firstInnings?.runs ?? 0}/${firstInnings?.wickets ?? 0}${secondInnings ? ` and ${secondInnings.runs}/${secondInnings.wickets}` : ''}`,
  )
}

simulateDemo()
  .catch((error: unknown) => {
    const message =
      error instanceof Error ? error.message : 'Unknown demo simulation error'
    console.error(`Demo simulation failed: ${message}`)
    process.exitCode = 1
  })
  .finally(async () => {
    await mongoose.disconnect()
  })
