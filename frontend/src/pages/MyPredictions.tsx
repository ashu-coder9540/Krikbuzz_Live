import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FanContext } from '../context/fan-context'
import { useSocket } from '../hooks/useSocket'
import { useFanData } from '../hooks/useFanData'
import { history, personalRank } from '../services/prediction.service'
import { fetchMatch } from '../services/match.service'
import type { Match } from '../types/match.types'
import type { PickStatus } from '../types/prediction.types'
import { ErrorState } from '../components/matches/MatchUI'
import { choiceLabel } from '../utils/choiceLabel'
import { FanSkeleton, GradeBadge, Pager } from '../components/predictions/FanUI'

const filters = ['ALL', 'PENDING', 'CORRECT', 'ADJACENT', 'INCORRECT', 'VOID'] as const

function Dashboard({ owner }: { owner: string }) {
  const { recovery, totals } = useContext(FanContext)
  const { socket } = useSocket()
  const [boardVersion, update] = useState(0)
  const rank = useFanData(owner, signal => personalRank(signal), recovery + boardVersion)
  useEffect(() => {
    let timer: number | undefined
    function changed() {
      if (timer === undefined) timer = window.setTimeout(() => { timer = undefined; update(v => v + 1) }, 650)
    }
    socket.on('leaderboard:updated', changed)
    return () => { socket.off('leaderboard:updated', changed); window.clearTimeout(timer) }
  }, [socket])
  const stats = totals.data
  return <>
    {rank.error && <ErrorState message={rank.error} retry={rank.retry} />}
    {totals.error && <ErrorState message={totals.error} retry={totals.retry} />}
    {!stats && !totals.error && <FanSkeleton />}
    {stats && <section aria-label="Points dashboard" className="report">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-linear-to-r from-accent-400/10 to-navy-900 p-5 sm:p-7">
        <div><p className="caption text-accent-400">Total points</p>
          <strong className="text-4xl tracking-tight text-amber-300">{stats.totalPoints}</strong></div>
        <Link to="/leaderboard"><p className="caption">Global rank</p>
          <strong className="text-xl">{rank.data ? rank.data.rank ? '#' + rank.data.rank : 'Unranked' : '—'} →</strong></Link>
      </div>
      <dl className="grid grid-cols-2 gap-px bg-white/10 sm:grid-cols-3 lg:grid-cols-6">
        {Object.entries({ Predictions: stats.totalPredictions, Correct: stats.correctPredictions,
          Adjacent: stats.adjacentPredictions, Incorrect: stats.incorrectPredictions, Pending: stats.pendingPredictions, Void: stats.voidPredictions,
          Accuracy: stats.accuracyPercent + '%' }).map(([label, value]) =>
          <div key={label} className="bg-navy-900 p-4"><dt className="text-sm text-slate-400">{label}</dt>
            <dd className="mt-1 text-xl font-bold">{value}</dd></div>)}
      </dl>
    </section>}
  </>
}

function History({ owner }: { owner: string }) {
  const { revision } = useContext(FanContext)
  const [filter, setFilter] = useState<PickStatus | 'ALL'>('ALL')
  const [cursors, setCursors] = useState<string[]>([])
  const cursor = cursors.at(-1)
  const [cache] = useState(() => new Map<string, Match>())
  const records = useFanData([owner, filter, cursor].join(':'), async signal => {
    const page = await history(signal, { status: filter === 'ALL' ? undefined : filter, cursor, limit: 10 })
    const ids = [...new Set(page.items.map(row => row.matchId))]
    const matches = new Map<string, Match>()
    await Promise.all(ids.map(async id => {
      try {
        const match = cache.get(id) ?? await fetchMatch(id, signal)
        if (signal.aborted) return
        matches.set(id, match)
        if (cache.size >= 40) cache.delete(cache.keys().next().value!)
        cache.set(id, match)
      } catch {
        // A missing match must not hide the owner's history.
      }
    }))
    return { ...page, matches }
  }, revision)
  const next = records.data?.pagination.nextCursor
  return <section aria-label="Prediction history" className="space-y-4">
    <div role="group" aria-label="Filter predictions" className="flex flex-wrap gap-2">
      {filters.map(key => <button className="report-choice capitalize" key={key} aria-pressed={filter === key}
        onClick={() => { setFilter(key); setCursors([]) }}>{key.toLowerCase()}</button>)}
    </div>
    {records.error && <ErrorState message={records.error} retry={records.retry} />}
    {!records.data && !records.error && <FanSkeleton />}
    {records.data && <div className="report">
      {!records.data.items.length && <p className="p-6 text-slate-300">No predictions here yet. <Link className="text-accent-400" to="/matches">Browse matches →</Link></p>}
      {records.data.items.map(pick => {
        const match = records.data?.matches.get(pick.matchId)
        const teams = match ? [match.teamA, match.teamB] : []
        return <article key={pick.id} className="grid items-center gap-3 border-b border-white/10 p-5 last:border-0 md:grid-cols-[1.5fr_1fr_1fr_auto]">
          <div><Link className="font-bold hover:text-accent-400" to={'/matches/' + pick.matchId}>
            {match?.title || 'Match ' + pick.matchId.slice(-6)}</Link>
            <p className="mt-1 text-xs text-slate-400"><time dateTime={pick.submittedAt}>{new Date(pick.submittedAt).toLocaleString()}</time></p></div>
          <div><p className="caption">{pick.over ? 'Innings ' + pick.innings + ' / Over ' + pick.over : pick.predictionType === 'MATCH_WINNER' ? 'Match winner' : 'Next ball · #' + pick.targetSequence}</p>
            <p className="mt-1 font-semibold">{choiceLabel(pick.selection, teams)}</p></div>
          <div><p className="caption">Actual outcome</p><p className="mt-1 text-sm text-slate-300">{pick.actualRuns != null ? pick.actualRuns + ' runs (' + pick.actualOutcome + ')' : pick.actualOutcome ?
            choiceLabel(pick.actualOutcome, teams) : pick.status === 'VOID' ? 'No result' : 'Awaiting result'}</p></div>
          <div className="flex items-center justify-between gap-4 md:min-w-36"><GradeBadge status={pick.status} />
            <strong className="text-sm text-amber-300">+{pick.pointsAwarded} pts</strong></div>
        </article>
      })}
      {(next || cursors.length > 0) && <Pager page={cursors.length + 1}
        next={next ? () => setCursors([...cursors, next]) : undefined}
        back={cursors.length ? () => setCursors(cursors.slice(0, -1)) : undefined} />}
    </div>}
  </section>
}

export default function MyPredictions() {
  const { user } = useContext(FanContext)
  if (!user) return null
  return <main className="match-shell" key={user.id}>
    <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">My predictions</h1>
    <Dashboard owner={user.id} />
    <History owner={user.id} />
  </main>
}
