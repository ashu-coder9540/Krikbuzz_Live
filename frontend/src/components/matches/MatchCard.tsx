import { Link } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, MapPin } from 'lucide-react'
import type { Match } from '../../types/match.types'
import { useLiveMatch } from '../../hooks/useLiveMatch'
import { useSocket } from '../../hooks/useSocket'
import { active, matchTime, numberText, present } from '../../utils/matchPresentation'
import { MatchStatusBadge, TeamBadge } from './MatchUI'
import { RecentDeliveries } from './RecentDeliveries'

interface Props {
  item: Match
  subscribe: boolean
  featured?: boolean
  stale: boolean
}

export function MatchCard({ item, subscribe, featured = false, stale }: Props) {
  const view = useLiveMatch(subscribe ? item._id : null)
  const { status: connection } = useSocket()
  const game = present(item, view.match)
  const { status, live, teams, scoreFor, batting, result, chaseText } = game
  const warning = active(status) && (stale || view.error || view.needsResync || connection !== 'connected' ||
    (subscribe && view.subscriptionStatus === 'waiting'))
  const info = result || chaseText || (status === 'scheduled' ? 'Scheduled start' :
    status === 'cancelled' ? 'Match cancelled' : status === 'innings_break' ? 'Between innings' :
    status === 'paused' ? 'Play paused' : game.current ? 'Innings ' + game.current : 'Awaiting play')

  return <Link to={'/matches/' + (item.publicId ?? item._id)} data-match={item._id}
    className={'group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-navy-900 transition-colors hover:border-accent-400/60 ' +
      (featured ? 'featured p-5 sm:p-8' : 'p-5')}>
    <div className={featured ? 'relative max-w-2xl lg:w-2/3' : 'flex h-full flex-col'}>
      <div className="flex flex-wrap items-center gap-3">
        <MatchStatusBadge status={status} />
        {item.publicId === 'demo' && <span className="caption text-accent-400">Simulated cricket</span>}
        <span className="caption">{featured && 'Featured · '}{item.format}</span>
        {!featured && <ArrowUpRight size={18} aria-hidden className="ml-auto text-slate-400 group-hover:text-accent-400" />}
      </div>
      <h3 className={'mt-4 font-semibold ' + (featured ? 'text-xl sm:text-2xl' : 'text-base')}>{item.title}</h3>
      <div className="mt-1 flex items-center gap-1.5 text-sm text-slate-400">
        <MapPin size={14} className="shrink-0" aria-hidden />{item.venue}
      </div>
      <div className={'my-5 grid ' + (featured ? 'gap-4 sm:grid-cols-2 sm:gap-8' : 'gap-3')}>
        {teams.map(team => {
          const line = scoreFor(team._id)
          return <div key={team._id} className="flex min-w-0 items-center gap-3">
            <TeamBadge team={team} large={featured} />
            <div className={'min-w-0 flex-1 ' + (featured ? '' : 'flex items-center justify-between gap-2')}>
              <div className="font-semibold">
                {team.name}
                {team._id === batting?._id && game.running && <span aria-label="Batting" className="ml-1 text-accent-400">*</span>}
                <span className="sr-only"> {team.shortName}</span>
              </div>
              {line ? <div className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                <strong className={featured ? 'text-3xl sm:text-4xl' : 'text-lg'}>{numberText(line.runs)}/{numberText(line.wickets)}</strong>
                <span className="text-xs text-slate-300">{line.overs} ov</span>
              </div> : <span className="text-sm text-slate-400">{active(status) ? 'Yet to bat' : '—'}</span>}
            </div>
          </div>
        })}
      </div>
      <div className="mt-auto space-y-3 border-t border-white/10 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="font-medium text-slate-200">{info}</p>
          {featured && live?.currentRunRate != null && <span>CRR {numberText(live.currentRunRate, 2)}</span>}
        </div>
        {featured && live && <RecentDeliveries match={live} />}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <time dateTime={item.scheduledAt} className="flex items-center gap-2 text-xs text-slate-400">
            <CalendarDays size={14} aria-hidden />{matchTime(item.scheduledAt)}
          </time>
          {featured && <span className="inline-flex items-center gap-2 rounded-lg bg-accent-400 px-4 py-2.5 text-sm font-bold text-navy-950">{item.publicId === 'demo' ? 'Watch Live' : 'View match'} <ArrowUpRight size={16} /></span>}
        </div>
        {warning ? <p role="status" className="text-xs text-amber-300">Last known score · {view.isLoading ?
          'Recovering missed updates...' : view.error ? 'Unable to synchronize. Open match to retry.' : 'Updates interrupted'}</p> :
          active(status) && !subscribe && <p className="text-xs text-slate-400">Snapshot · Refreshes periodically</p>}
      </div>
    </div>
  </Link>
}
