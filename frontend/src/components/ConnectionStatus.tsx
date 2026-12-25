import { useSocket } from '../hooks/useSocket'
import type { SyncStatus } from '../services/match-subscription.service'

const labels = {
  connected: ['Live updates connected', 'text-accent-400'],
  connecting: ['Connecting', 'text-sky-300'],
  reconnecting: ['Reconnecting to live match...', 'text-amber-300'],
  disconnected: ['Connection lost. Showing last known score.', 'text-slate-300'],
  synchronizing: ['Recovering missed updates...', 'text-amber-300'],
  recovered: ['Live match synchronized', 'text-accent-400'],
  failed: ['Unable to synchronize.', 'text-red-300'],
  error: ['Connection error', 'text-red-300'],
}

export default function ConnectionStatus({ sync }: { sync?: SyncStatus }) {
  const { socket, status, error, sessionExpired } = useSocket()
  const [label, color] = labels[status === 'connected' && sync && sync !== 'idle' ? sync : status]
  return (
    <span role="status" className={'inline-flex items-center gap-2 text-sm ' + color}>
      <span aria-hidden="true" className="size-2 rounded-full bg-current" />
      {label}{sessionExpired && ' (session expired, viewing as guest)'}{error && ' · ' + error}
      {(status === 'error' || status === 'disconnected') &&
        <button className="min-h-11 underline" onClick={() => socket.connect()}>Retry</button>}
    </span>
  )
}
