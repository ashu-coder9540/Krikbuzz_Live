import type { PickStatus } from '../../types/prediction.types'

export function FanSkeleton() {
  return <div className="report space-y-4 p-5" role="status" aria-label="Loading predictions and rankings">
    {[1, 2, 3].map(n => <div key={n} className="h-9 rounded-lg bg-white/5 motion-safe:animate-pulse" />)}
  </div>
}

export function GradeBadge({ status }: { status: PickStatus }) {
  const style = {
    ADJACENT: 'text-sky-300 bg-sky-400/10',
    CORRECT: 'text-accent-400 bg-accent-400/10', INCORRECT: 'text-red-300 bg-red-400/10',
    PENDING: 'text-amber-300 bg-amber-400/10', VOID: 'text-slate-300 bg-white/5',
  }
  return <span className={'rounded-md px-2 py-1 text-xs font-bold capitalize ' + style[status]}>
    {status.toLowerCase()}
  </span>
}

export function Pager({ page, next, back }: { page: number; next?: () => void; back?: () => void }) {
  return <nav aria-label="Pages" className="flex items-center justify-between gap-2 border-t border-white/10 p-4 text-sm">
    <button className="report-choice disabled:opacity-40" disabled={!back} onClick={back}>Previous</button>
    <span className="text-slate-300">Page {page}</span>
    <button className="report-choice disabled:opacity-40" disabled={!next} onClick={next}>Next</button>
  </nav>
}
