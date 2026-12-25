import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Crown, Trophy } from 'lucide-react'
import { FanContext } from '../../context/fan-context'
import { useFanData } from '../../hooks/useFanData'
import { useSocket } from '../../hooks/useSocket'
import { personalRank, standings } from '../../services/prediction.service'
import { ErrorState } from '../matches/MatchUI'
import { FanSkeleton, Pager } from './FanUI'

export function Leaderboard({ matchId }: { matchId?: string }) {
  const { user, recovery } = useContext(FanContext)
  const { socket } = useSocket()
  const [page, setPage] = useState(1)
  const [version, bump] = useState(0)
  const scope = matchId ?? 'global'
  const board = useFanData(scope + ':' + page, signal => standings(signal, page, matchId), recovery + version)
  const mine = useFanData(user ? scope + user.id : null, signal => personalRank(signal, matchId), recovery + version)
  useEffect(() => {
    let timer: number | undefined
    function changed(event: { matchId: string }) {
      if ((matchId && event.matchId !== matchId) || timer !== undefined || document.hidden) return
      timer = window.setTimeout(() => { timer = undefined; bump(n => n + 1) }, 400)
    }
    socket.on('leaderboard:updated', changed)
    // Anonymous global viewers have no authenticated room or match subscription.
    const poll = !matchId && !user ? window.setInterval(() => {
      if (!document.hidden) bump(n => n + 1)
    }, 30000) : undefined
    return () => {
      socket.off('leaderboard:updated', changed)
      window.clearTimeout(timer)
      window.clearInterval(poll)
    }
  }, [socket, matchId, user])
  const data = board.data
  const entry = mine.data
  const Heading = matchId ? 'h2' : 'h1'
  const title = matchId ? 'Match leaderboard' : 'Global leaderboard'
  return <section aria-label={title} className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="caption mb-2 flex items-center gap-2 text-amber-300"><Trophy size={15} /> {matchId ? 'This match' : 'All matches'}</p>
        <Heading className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</Heading>
      </div>
      <Link className="text-sm font-bold text-accent-400" to={matchId ? '/leaderboard' : '/matches'}>
        {matchId ? 'Global leaderboard' : 'Explore matches'} →
      </Link>
    </div>
    {mine.error && <ErrorState message={mine.error} retry={mine.retry} />}
    {entry && <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-accent-400/25 bg-accent-400/5 p-5">
      <div><p className="caption text-accent-400">{matchId ? 'Your match rank' : 'Your global rank'}</p>
        <strong className="text-xl">{entry.rank ? '#' + entry.rank : 'Unranked'}</strong></div>
      <div className="text-sm"><strong className="text-xl">{entry.totalPoints}</strong> pts</div>
      <div className="text-sm">{entry.adjacentPredictions} adjacent / {entry.correctPredictions} correct · {entry.accuracyPercent}% accuracy</div>
      <Link className="text-sm font-semibold text-accent-400" to="/my-predictions">My predictions →</Link>
    </div>}
    {board.error && <ErrorState message={board.error} retry={board.retry} />}
    {!data && !board.error && <FanSkeleton />}
    {data && <>
      {page === 1 && data.items.length > 0 && <div className="grid gap-3 sm:grid-cols-3">
        {data.items.slice(0, 3).map(row => <div key={row.userId} className={'report flex items-center gap-3 p-4 sm:block sm:p-5 ' +
          (row.rank === 1 ? 'border-amber-300/40 bg-linear-to-br from-amber-300/10 to-navy-900' : '')}>
          <span className={'inline-flex shrink-0 items-center gap-1 text-lg font-bold ' + (row.rank === 1 ? 'text-amber-300' : 'text-slate-300')}>
            {row.rank === 1 && <Crown aria-hidden size={19} />}#{row.rank}</span>
          <p className="min-w-0 flex-1 truncate font-bold sm:my-3 sm:text-xl" title={row.displayName}>{row.displayName}</p>
          <p className="text-lg font-bold text-accent-400 sm:text-2xl">{row.totalPoints} <span className="text-sm">pts</span></p>
        </div>)}
      </div>}
      <div className="report">
        <h3 className="report-heading">Standings <span className="caption">{data.totalParticipants} participants</span></h3>
        {!data.items.length ? <p className="p-6 text-slate-300">{data.totalParticipants ? 'No more entries.' :
          'No predictions yet. The first pick will start the standings.'}</p> :
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm">
              <thead className="bg-navy-800 text-slate-300"><tr>
                {['Rank', 'Fan', 'Correct', 'Adjacent', 'Accuracy', 'Points'].map(h =>
                  <th key={h} className={'px-1 py-3 sm:px-5 ' + (h === 'Fan' ? 'text-left' : '')}>{h}</th>)}
              </tr></thead>
              <tbody>{data.items.map(row => <tr key={row.userId} className={'border-t border-white/5 ' +
                (user?.id === row.userId ? 'bg-accent-400/10' : '')}>
                <td className="px-1 py-4 sm:px-5">#{row.rank}</td>
                <th scope="row" className="max-w-28 px-1 text-left sm:max-w-72 sm:px-5">{row.displayName}
                  {user?.id === row.userId && <span className="ml-1 text-accent-400">(you)</span>}</th>
                <td className="px-1 sm:px-5">{row.correctPredictions}</td>
                <td className="px-1 sm:px-5">{row.adjacentPredictions}</td>
                <td className="px-1 sm:px-5">{row.accuracyPercent}%</td>
                <td className="px-2 font-bold text-amber-300 sm:px-5">{row.totalPoints}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        {(page > 1 || data.pagination.hasMore) && <Pager page={page} back={page > 1 ? () => setPage(page - 1) : undefined}
          next={data.pagination.hasMore ? () => setPage(page + 1) : undefined} />}
      </div>
    </>}
  </section>
}
