import type { Match } from '../types/match.types'
import type { LiveMatch } from './liveMatchReducer'
import type { MatchStatus } from '../types/socket.types'

export const active = (status: MatchStatus) =>
  status === 'live' || status === 'paused' || status === 'innings_break'

export function numberText(n: number | null | undefined, places = 0) {
  return typeof n === 'number' && Number.isFinite(n) ? n.toFixed(places) : '—'
}

export function matchTime(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
    timeZoneName: 'short',
  }) : 'Time to be confirmed'
}

export function present(item: Match, incoming: LiveMatch | null) {
  const live = incoming && incoming.lastEventSequence >= item.lastEventSequence &&
    (incoming.matchVersion == null || incoming.matchVersion >= item.__v ||
      incoming.lastEventSequence > item.lastEventSequence) ? incoming : null
  const status = live?.status ?? item.status
  const current = live?.currentInnings ?? (active(status) && status !== 'innings_break' ? item.currentInnings : null)
  const innings = item.innings.find(i => i.inningsNumber === current) ??
    (status === 'innings_break' ? item.innings[0] : item.innings.at(-1))
  const teams = [item.teamA, item.teamB]
  const first = item.innings[0]?.battingTeam
  const battingId = current === 2 && first ? teams.find(t => t._id !== first)?._id : innings?.battingTeam
  const batting = teams.find(t => t._id === battingId)
  const bowling = batting && teams.find(t => t._id !== battingId)
  const running = current != null && status !== 'scheduled'
  const target = live?.target ?? item.innings[1]?.target ?? innings?.target
  const chase = running && current === 2 && target != null
  // The engine can include the winning team's ObjectId in its result text.
  const final = live?.result.summary ? live.result : item.result
  const winner = teams.find(team => team._id === final.winnerTeamId)
  const result = winner && /^[a-f\d]{24}$/i.test(winner._id)
    ? final.summary.replaceAll(winner._id, () => winner.name)
    : final.summary
  const chaseText = chase && live?.runsRequired != null && live.remainingLegalBalls != null
    ? 'Need ' + numberText(live.runsRequired) + ' from ' + numberText(live.remainingLegalBalls) + ' balls'
    : chase ? 'Target ' + numberText(target) : ''
  function scoreFor(teamId: string) {
    if (status === 'scheduled') return null
    if (battingId === teamId && live?.currentScore && status !== 'innings_break' &&
        (live.currentInnings != null || status === 'completed' || status === 'cancelled')) {
      return { ...live.currentScore, overs: numberText(live.currentOvers, 1) }
    }
    const line = item.innings.find(i => i.battingTeam === teamId)
    if (!line || (!line.legalBalls && !line.runs && !line.wickets && teamId !== battingId)) return null
    // Format the persisted legal-ball count as cricket notation.
    return { ...line, overs: Number.isFinite(line.legalBalls)
      ? Math.floor(line.legalBalls / 6) + '.' + line.legalBalls % 6 : '—' }
  }
  return { teams, status, live, current, innings, batting, bowling, running, target, chase, result, chaseText, scoreFor }
}
export type Presentation = ReturnType<typeof present>
