import type { Match } from '../../types/match.types'
import { numberText, type Presentation } from '../../utils/matchPresentation'
import { TeamBadge } from './MatchUI'
import { RecentDeliveries } from './RecentDeliveries'

export function LiveScoreboard({ item, game }: { item: Match; game: Presentation }) {
  const { batting, bowling, live, current, chase, status, running, result, target, scoreFor, innings } = game
  const players = [...item.teamAPlayingXI, ...item.teamBPlayingXI]
  function player(ref: { id: string; name?: string } | null | undefined, fallback?: string) {
    return ref?.name || players.find(p => p._id === (live ? ref?.id : fallback))?.name || '—'
  }
  const stats = [
    ['Current rate', running ? numberText(live?.currentRunRate, 2) : '—'],
    ['Required rate', chase ? numberText(live?.requiredRunRate, 2) : '—'],
    ['Target', numberText(target)],
    ['Runs needed', chase ? numberText(live?.runsRequired) : '—'],
    ['Balls left', running ? numberText(live?.remainingLegalBalls) : '—'],
  ]
  return <section aria-label="Scoreboard" className="overflow-hidden rounded-2xl border border-white/10 bg-navy-900 tabular-nums">
    <div className="border-b border-white/10 p-5 sm:p-8">
      <p className="caption">{current ? 'Innings ' + current : status.replace('_', ' ')}</p>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        {(batting && bowling ? [batting, bowling] : game.teams).map(team => {
          const line = scoreFor(team._id)
          return <div key={team._id} className="flex items-center gap-4">
            <TeamBadge team={team} large />
            <div>
              <h2 className="font-bold">{team.name}</h2>
              {running && <p className="text-sm text-accent-400">{team === batting ? 'Batting' : 'Bowling'}</p>}
              {line ? <p className="mt-1 text-3xl font-bold sm:text-4xl">
                {numberText(line.runs)}/{numberText(line.wickets)} <span className="text-sm font-normal text-slate-300">{line.overs} ov</span>
              </p> : <p className="text-slate-400">{running ? 'Yet to bat' : '—'}</p>}
            </div>
          </div>
        })}
      </div>
      {(result || game.chaseText) && <p role="status" className="mt-6 font-semibold text-accent-400">{result || game.chaseText}</p>}
    </div>
    {status !== 'scheduled' && status !== 'cancelled' && <>
      <dl className="grid grid-cols-2 gap-5 border-b border-white/10 p-5 sm:grid-cols-5 sm:p-8">
        {stats.map(([label, value]) => <div key={label}><dt className="text-sm text-slate-400">{label}</dt><dd className="mt-1 text-xl font-semibold">{value}</dd></div>)}
      </dl>
      {running && <dl className="grid gap-5 border-b border-white/10 p-5 sm:grid-cols-3 sm:p-8">
        {[
          ['Striker', player(live?.currentStriker, innings?.striker)],
          ['Non-striker', player(live?.nonStriker, innings?.nonStriker)],
          ['Bowler', player(live?.currentBowler, innings?.currentBowler)],
        ].map(([label, name]) => <div key={label}><dt className="caption">{label}</dt><dd className="mt-1 font-semibold">{name}</dd></div>)}
      </dl>}
      {live && <div className="p-5 sm:p-8"><RecentDeliveries match={live} /></div>}
    </>}
  </section>
}
