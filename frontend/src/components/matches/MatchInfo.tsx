import type { Match } from '../../types/match.types'
import { matchTime, type Presentation } from '../../utils/matchPresentation'
import { TeamBadge } from './MatchUI'

export function MatchInfo({ item, game }: { item: Match; game: Presentation }) {
  const winner = game.teams.find(t => t._id === item.toss?.tossWinner)
  const toss = winner && item.toss?.tossDecision ? winner.name + ' chose to ' + item.toss.tossDecision : 'Not announced'
  return <div className="space-y-5">
    <section className="report">
      <h2 className="report-heading">Match information</h2>
      <dl className="grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries({
          Match: item.title, Format: item.format + ' · Simulation', Venue: item.venue,
          'Scheduled start': matchTime(item.scheduledAt), Toss: toss,
          Status: game.status.replace('_', ' '), Result: game.result || '—',
        }).map(([key, value]) => <div key={key}>
          <dt className="caption">{key}</dt><dd className="mt-1 first-letter:uppercase">{value}</dd>
        </div>)}
      </dl>
    </section>
    <div className="grid items-start gap-5 md:grid-cols-2">
      {game.teams.map(team => {
        const players = team._id === item.teamA._id ? item.teamAPlayingXI : item.teamBPlayingXI
        return <section className="report" key={team._id}>
          <h2 className="report-heading"><span className="flex items-center gap-3"><TeamBadge team={team} />{team.name}</span>
            <span className="caption">Playing XI</span></h2>
          {!players.length && <p className="p-5 text-slate-400">Lineup unavailable</p>}
          <ol>{players.map(player => <li key={player._id} className="report-row">
            <span>{player.jerseyNumber != null && <span className="mr-3 text-slate-400">#{player.jerseyNumber}</span>}{player.name}</span>
            <span className="text-right text-xs capitalize text-slate-400">{player.role?.replaceAll('_', ' ')}</span>
          </li>)}</ol>
        </section>
      })}
    </div>
  </div>
}
