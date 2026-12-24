import { useState } from 'react'
import { RefreshCw, Radio } from 'lucide-react'
import type { MatchStatus } from '../../types/socket.types'
import type { Team } from '../../types/match.types'
import ConnectionStatus from '../ConnectionStatus'
import type { SyncStatus } from '../../services/match-subscription.service'

const badges = {
  live: ['Live', 'bg-accent-400/10 text-accent-400'],
  scheduled: ['Upcoming', 'bg-amber-400/10 text-amber-300'],
  innings_break: ['Innings break', 'bg-sky-400/10 text-sky-300'],
  paused: ['Paused', 'bg-amber-400/10 text-amber-300'],
  completed: ['Completed', 'bg-slate-400/10 text-slate-300'],
  cancelled: ['Cancelled', 'bg-red-400/10 text-red-300'],
}

export function MatchStatusBadge({ status }: { status: MatchStatus }) {
  const [label, style] = badges[status]
  return <span className={'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-wider ' + style}>
    <span aria-hidden className="size-1.5 rounded-full bg-current" />{label}
  </span>
}

export function TeamBadge({ team, large = false }: { team: Team; large?: boolean }) {
  const [failed, setFailed] = useState('')
  const initials = team.shortName || team.name.slice(0, 3).toUpperCase()
  const colors = ['#60a5fa', '#fbbf24', '#f87171', '#34d399', '#c084fc', '#22d3ee']
  const color = team.primaryColor || colors[Array.from(initials).reduce((n, c) => n + c.charCodeAt(0), 0) % colors.length]
  return <span aria-hidden className={'team-mark ' + (large ? 'size-14 text-base sm:size-16' : 'size-10 text-xs')}
    style={{ color }}>
    {team.logoUrl && team.logoUrl !== failed
      ? <img alt="" src={team.logoUrl} className="size-full object-contain" onError={() => setFailed(team.logoUrl!)} />
      : <span className="text-white">{initials}</span>}
  </span>
}

export function SimulationBar({ sync }: { sync?: SyncStatus }) {
  return <div className="flex flex-wrap items-center justify-between gap-2">
    <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.14em] text-slate-400">
      <Radio size={16} aria-hidden /> Simulated cricket
    </span>
    <ConnectionStatus sync={sync} />
  </div>
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 px-5 py-3 text-sm text-amber-200">
    {message}
    {retry && <button onClick={retry} className="flex min-h-11 items-center gap-2 font-semibold"><RefreshCw size={16} />Retry</button>}
  </div>
}

export function Skeleton({ detail = false }: { detail?: boolean }) {
  return <div role="status" className={detail ? '' : 'match-grid'}>
    <span className="sr-only">Loading match data</span>
    {Array.from({ length: detail ? 1 : 3 }, (_, i) =>
      <div key={i} className="rounded-2xl border border-white/10 bg-navy-900 p-6 motion-safe:animate-pulse">
        <div className="mb-8 h-4 w-1/3 rounded bg-white/10" />
        <div className="mb-4 h-9 rounded bg-white/10" />
        <div className="h-9 rounded bg-white/10" />
        <div className="mt-8 h-4 w-2/3 rounded bg-white/10" />
      </div>)}
  </div>
}
