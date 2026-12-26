import { cricketSeedData } from '../data/cricket-seed.data.js'
import { Match } from '../models/match.model.js'
import { Team } from '../models/team.model.js'
import { Player } from '../models/player.model.js'
import { BallEvent } from '../models/ball-event.model.js'
import type { MatchPersistenceService } from './match-persistence.service.js'

// The highest unique cycle is the durable alias pointer. A scheduled cycle
// left by a restart is resumed, never replaced by another blank match.
export function latestDemo() {
  return Match.findOne({ demoCycle: { $exists: true } }).sort({ demoCycle: -1 })
}

// Async enrichment and moderation may finish after the alias moves.
export async function viewerRooms(id: string, demo: boolean) {
  const rooms = ['match:' + id]
  if (demo && String((await latestDemo().select('_id').lean())?._id) === id) rooms.push('match:demo')
  return rooms
}

async function squad(code: string) {
  const seed = cricketSeedData.find(item => item.shortName === code)!
  const { players, ...fields } = seed
  const team = await Team.findOne({ shortName: code }) ?? await Team.create(fields)
  const roster = await Player.find({ teamId: team._id }).sort({ jerseyNumber: 1 }).limit(11)
  for (const player of players) {
    if (roster.length >= 11) break
    if (roster.some(row => row.name === player.name)) continue
    let jerseyNumber = player.jerseyNumber
    while (roster.some(row => row.jerseyNumber === jerseyNumber)) jerseyNumber = jerseyNumber % 999 + 1
    roster.push(await Player.create({ ...player, jerseyNumber, teamId: team._id }))
  }
  if (roster.length < 11) throw new Error('Incomplete demo squad: ' + code)
  return { team: team._id, xi: roster.slice(0, 11).map(player => player._id) }
}

export class DemoConflict extends Error {}

export async function ensureDemo(engine: MatchPersistenceService, interval: number) {
  let match = await latestDemo()
  const previous = match?.demoOffset ?? 0
  const cursor = previous + (match?.lastEventSequence ?? 0)
  const tail = await BallEvent.findOne({ streamId: 'demo' }).sort({ streamSequence: -1 })
    .select('streamSequence matchId sequenceNumber').lean()
  if ((tail?.streamSequence ?? 0) !== cursor || (match && (
    match.demoOffset === undefined ||
    (match.lastEventSequence > 0 && (String(tail?.matchId) !== match.id ||
      tail?.sequenceNumber !== match.lastEventSequence)) ||
    await BallEvent.countDocuments({ matchId: match._id }) !== match.lastEventSequence ||
    await BallEvent.exists({ matchId: match._id, $or: [
      { sequenceNumber: { $gt: match.lastEventSequence } },
      { streamId: { $ne: 'demo' } }, { demoCycle: { $ne: match.demoCycle } },
      { $expr: { $ne: ['$streamSequence', { $add: ['$sequenceNumber', previous] }] } },
    ] })
  ))) {
    throw new DemoConflict('Demo cursor mismatch at ' + match?.id + ' sequence ' + cursor)
  }

  if (!match || match.status === 'completed') {
    const [a, b] = match
      ? [{ team: match.teamA, xi: match.teamAPlayingXI }, { team: match.teamB, xi: match.teamBPlayingXI }]
      : await Promise.all([squad('IND'), squad('AUS')])
    match = await Match.create({
      demoCycle: (match?.demoCycle ?? 0) + 1, demoOffset: cursor,
      title: 'India vs Australia', venue: 'Simulated cricket', scheduledAt: new Date(),
      teamA: a.team, teamB: b.team, teamAPlayingXI: a.xi, teamBPlayingXI: b.xi,
      simulationEnabled: true, format: 'T20',
    })
  }
  if (match.status === 'scheduled') await engine.startMatch(match.id, interval)
  else if (match.status === 'innings_break') await engine.resumeAfterInningsBreak(match.id, interval)
  else if (match.status !== 'live') throw new DemoConflict('Unexpected demo state: ' + match.status)
  return { matchId: String(match._id), cycle: match.demoCycle!, streamSequence: cursor }
}
