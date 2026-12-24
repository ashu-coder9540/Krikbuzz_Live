import type { Summary } from '../../services/match.service'

type Ball = Summary['recentDeliveries'][number]

function outcome({ runs, wicket }: Ball) {
  const { total, extras } = runs
  if (wicket.isWicket) return ['W', 'Wicket', 'bg-red-500/20 text-red-200']
  if (extras?.wides || extras?.noBalls) {
    const wide = !!extras.wides
    return [(wide ? 'Wd' : 'Nb') + (total > 1 ? total : ''), (wide ? 'Wide' : 'No ball') + ', ' + total + ' total', 'bg-amber-400/15 text-amber-200']
  }
  if (total === 0) return ['•', 'Dot ball', 'bg-white/5 text-slate-300']
  const style = runs.offBat === 6 ? 'bg-violet-400/25 text-violet-200' :
    runs.offBat === 4 ? 'bg-accent-400/20 text-accent-400' : 'bg-white/10 text-white'
  return [String(total), total + (total === 1 ? ' run' : ' runs'), style]
}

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
