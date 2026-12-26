import { useState } from 'react'
import { useCommentary } from '../../hooks/useCommentary'
import type { Match } from '../../types/match.types'
import type { Delivery, Innings } from '../../types/scorecard.types'
import { deliveryFilters, matchesFilter, outcome, type DeliveryFilter } from '../../utils/deliveries'
import { ErrorState, Skeleton } from '../matches/MatchUI'

interface Props {
  item: Match
  innings: Innings
  sequence: number
  secondStarted: boolean
  recent: Delivery[]
}

export function CommentaryFeed({ item, innings, sequence, secondStarted, recent }: Props) {
  const [filter, setFilter] = useState<DeliveryFilter>('All')
  const feed = useCommentary(item._id, innings, sequence, secondStarted, recent)
  const players = [...item.teamAPlayingXI, ...item.teamBPlayingXI]
  const name = (id?: string) => players.find(p => p._id === id)?.name ?? '—'
  const visible = feed.rows.filter(ball => matchesFilter(ball, filter))

  return <section aria-label="Ball-by-ball commentary" className="space-y-4">
    <div role="group" aria-label="Filter deliveries" className="flex flex-wrap gap-2">
      {deliveryFilters.map(option => <button key={option} aria-pressed={filter === option}
        className="report-choice" onClick={() => setFilter(option)}>{option}</button>)}
    </div>
    {feed.failed && <ErrorState message="Could not load commentary." retry={feed.retry} />}
    {feed.loading && <Skeleton detail />}
    {!feed.loading && !feed.failed && !visible.length && <p className="report p-6 text-slate-300">
      {feed.rows.length ? 'No matching deliveries on this page.' : 'No deliveries recorded yet.'}
    </p>}
    {!feed.loading && !!visible.length && <ol aria-label="Deliveries, newest first" className="report divide-y divide-white/10">
      {visible.map(ball => {
        const [chip, label, style] = outcome(ball)
        const batter = ball.batter?.name ?? name(ball.batterId)
        const bowler = ball.bowler?.name ?? name(ball.bowlerId)
        const text = ball.commentary
          .replaceAll('Batter ' + (ball.batter?.id ?? ball.batterId), () => batter)
          .replaceAll('Bowler ' + (ball.bowler?.id ?? ball.bowlerId), () => bowler)
        return <li key={item._id + '-' + ball.sequenceNumber} className="flex items-start gap-3 p-4 sm:gap-6 sm:p-6">
          <div className="flex w-12 shrink-0 flex-col items-center gap-2 text-sm font-bold tabular-nums">
            {ball.deliveryNotation}
            <span aria-hidden className={'grid size-10 place-items-center rounded-full ' + style}>{chip}</span>
          </div>
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <strong className={'rounded-md px-2 py-1 text-xs uppercase ' + style}>{ball.outcome || label}</strong>
              {ball.commentarySource === 'AI' && <span className="caption text-accent-400">AI commentary</span>}
              <span className="caption">Innings {ball.inningsNumber} · #{ball.sequenceNumber}</span>
              {ball.timestamp && <time className="text-xs text-slate-400" dateTime={ball.timestamp}>
                {new Date(ball.timestamp).toLocaleTimeString()}</time>}
            </div>
            <p className="text-sm font-semibold">{bowler} to {batter}</p>
            <p className="leading-relaxed text-slate-300">{text}</p>
          </div>
        </li>
      })}
    </ol>}
    <div className="flex flex-wrap justify-center gap-2">
      {feed.latest && <button className="report-choice" onClick={feed.latest}>Latest</button>}
      {feed.newer && <button className="report-choice" onClick={feed.newer}>Newer deliveries</button>}
      {feed.older && <button className="report-choice" onClick={feed.older}>Older deliveries</button>}
    </div>
  </section>
}
