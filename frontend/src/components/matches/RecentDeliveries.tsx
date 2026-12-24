import type { Summary } from '../../services/match.service'

import { outcome } from '../../utils/deliveries'

export function RecentDeliveries({ match }: { match: Pick<Summary, 'matchId' | 'recentDeliveries'> }) {
  return <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
    <span className="caption">Recent balls</span>
    {match.recentDeliveries.length === 0 && <span className="text-sm text-slate-400">Awaiting first ball</span>}
    <ol aria-label="Recent deliveries" className="flex flex-wrap gap-1.5">
      {match.recentDeliveries.slice(-6).map(ball => {
        const [text, label, style] = outcome(ball)
        return <li key={ball.eventId ?? match.matchId + '-' + ball.sequenceNumber}
          className={'grid size-8 place-items-center rounded-full text-xs font-bold ' + style}>
          <span aria-hidden>{text}</span><span className="sr-only">{ball.deliveryNotation} · {label}</span>
        </li>
      })}
    </ol>
  </div>
}
