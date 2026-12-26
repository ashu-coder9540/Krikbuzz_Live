import type { Delivery } from '../types/scorecard.types'

export function outcome({ runs, wicket }: Delivery) {
  const { total, extras } = runs
  if (wicket.isWicket) return ['W', 'Wicket', 'bg-red-500/20 text-red-200']
  if (extras?.wides || extras?.noBalls) {
    const wide = !!extras.wides
    return [(wide ? 'Wd' : 'Nb') + (total > 1 ? total : ''), (wide ? 'Wide' : 'No ball') + ', ' + total + ' total', 'bg-amber-400/15 text-amber-200']
  }
  if (total === 0) return ['•', 'Dot ball', 'bg-white/5 text-slate-300']
  const style = runs.offBat === 6 ? 'bg-violet-400/25 text-violet-200' :
    runs.offBat === 4 ? 'bg-accent-400/20 text-accent-400' : 'bg-white/10 text-white'
  return [String(total), runs.offBat === 4 ? 'Four' : runs.offBat === 6 ? 'Six' :
    total + (total === 1 ? ' run' : ' runs'), style]
}

export const deliveryFilters = ['All', 'Boundaries', 'Wickets', 'Extras'] as const
export type DeliveryFilter = typeof deliveryFilters[number]
export function matchesFilter(ball: Delivery, filter: DeliveryFilter) {
  switch (filter) {
    case 'Boundaries': return [4, 6].includes(ball.runs.offBat)
    case 'Wickets': return ball.wicket.isWicket
    case 'Extras': return ball.runs.total > ball.runs.offBat
    default: return true
  }
}

export const pageSize = 20

// One sequence per committed ball within a match, including illegal balls.
// REST supplies names, while the socket adds event IDs and timestamps.
export function mergeDeliveries(history: Delivery[], incoming: Delivery[], innings: number) {
  const bySequence = new Map<number, Delivery>()
  for (const ball of [...history, ...incoming]) {
    if (ball.inningsNumber !== innings) continue
    const previous = bySequence.get(ball.sequenceNumber)
    bySequence.set(ball.sequenceNumber, { ...previous, ...ball,
      ...(previous?.commentarySource === 'AI' && { commentary: previous.commentary, commentarySource: 'AI' }),
    })
  }
  return [...bySequence.values()].sort((a, b) => b.sequenceNumber - a.sequenceNumber).slice(0, pageSize)
}
