import { useEffect, useRef } from 'react'
import type { MatchStatus } from '../types/socket.types'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useMatchDetails } from '../hooks/useMatches'
import { useLiveMatch } from '../hooks/useLiveMatch'
import { useSocket } from '../hooks/useSocket'
import { active, matchTime, present } from '../utils/matchPresentation'
import { ErrorState, MatchStatusBadge, SimulationBar, Skeleton } from '../components/matches/MatchUI'
import { LiveScoreboard } from '../components/matches/LiveScoreboard'
import { PredictionPanel } from '../components/predictions/PredictionPanel'
import { MatchTabs } from '../components/matches/MatchTabs'

function Details({ id }: { id: string }) {
  const resource = useMatchDetails(id)
  return <Cycle key={resource.data?._id ?? id} id={resource.data?._id ?? id} resource={resource} />
}

function Cycle({ id, resource }: { id: string; resource: ReturnType<typeof useMatchDetails> }) {
  const { data: item, error, retry, reload } = resource
  const feed = useLiveMatch(item ? id : null, true)
  const connection = useSocket()
  // A status broadcast does not contain the new innings or the previous
  // innings totals. Refresh at phase boundaries and after recovery.
  const phase = feed.match?.status
  const revision = feed.match?.recoveryRevision ?? 0
  const lastRevision = useRef(0)
  const previous = useRef<MatchStatus | undefined>(undefined)
  useEffect(() => {
    if (!phase) return
    const from = previous.current ?? item?.status
    previous.current = phase
    const recovered = revision !== lastRevision.current
    lastRevision.current = revision
    if (recovered || (from !== phase && (from === 'scheduled' || from === 'innings_break' ||
        phase === 'innings_break' || phase === 'completed'))) reload()
  }, [phase, revision, item?.status, reload])
  if (!item) return error ? <ErrorState message={error} retry={retry} /> : <Skeleton detail />
  const game = present(item, feed.match)
  const winner = game.teams.find(t => t._id === item.toss?.tossWinner)
  const stale = active(game.status) && (connection.status !== 'connected' || feed.subscriptionStatus !== 'subscribed')
  return <>
    <SimulationBar sync={feed.syncStatus} />
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {item.publicId === 'demo' && <span className="caption text-accent-400">Simulated cricket &middot; Cycle {item.demoCycle}</span>}
        <MatchStatusBadge status={game.status} /><span className="caption">{item.format}</span>
      </div>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{item.title}</h1>
      <p className="text-sm text-slate-300">{item.venue} · {matchTime(item.scheduledAt)}</p>
    </div>
    {error && <ErrorState message={error} retry={retry} />}
    {feed.syncStatus === 'synchronizing' ?
      <p className="text-sm text-amber-300">Showing last known score.</p> :
      (stale || feed.needsResync || feed.error) && (!feed.isLoading || connection.status === 'error') &&
      <ErrorState message={(feed.error || 'Connection lost') + '. Showing last known score.'}
        retry={feed.error ? feed.refresh : undefined} />}
    <MatchTabs item={item} game={game}>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        {!item.demoCycle && (game.status === 'live' || game.status === 'scheduled') &&
          <a href="#predictions" className="justify-self-start text-sm font-bold text-accent-400 lg:hidden">
            Jump to predictions &darr;
          </a>}
        <LiveScoreboard item={item} game={game} />
        <div className="min-w-0 space-y-5">
          {!item.demoCycle && <PredictionPanel matchId={id} teams={game.teams} status={game.status}
            sequence={game.live?.lastEventSequence ?? item.lastEventSequence} />}
          <aside className="rounded-2xl border border-white/10 bg-navy-900 p-6">
            <h2 className="text-lg font-bold">Match information</h2>
            <dl className="mt-5 space-y-5 text-sm">
              <div><dt className="caption">Toss</dt><dd className="mt-1">{winner && item.toss?.tossDecision ?
                winner.name + ' chose to ' + item.toss.tossDecision : 'Not announced'}</dd></div>
              <div><dt className="caption">Venue</dt><dd className="mt-1">{item.venue}</dd></div>
              <div><dt className="caption">Scheduled start</dt><dd className="mt-1">{matchTime(item.scheduledAt)}</dd></div>
            </dl>
            {feed.isLoading && <p role="status" className="mt-4 text-sm text-slate-400">Syncing score…</p>}
          </aside>
        </div>
      </div>
    </MatchTabs>
  </>
}

export default function MatchDetailsPage() {
  const id = useParams().matchId?.toLowerCase() ?? ''
  return <main className="match-shell">
    <Link to="/matches" className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-300 hover:text-white">
      <ArrowLeft size={16} /> All matches
    </Link>
    {id === 'demo' || /^[a-f0-9]{24}$/.test(id) ? <Details key={id} id={id} /> : <ErrorState message="Invalid match ID" />}
  </main>
}
