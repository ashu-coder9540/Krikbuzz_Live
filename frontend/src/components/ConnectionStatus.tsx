import { useSocket } from '../hooks/useSocket'

const labels = {
  connected: ['Connected', 'text-accent-400'],
  connecting: ['Connecting', 'text-sky-300'],
  reconnecting: ['Reconnecting', 'text-amber-300'],
  disconnected: ['Disconnected', 'text-slate-300'],
  error: ['Connection error', 'text-red-300'],
}

export default function ConnectionStatus() {
  const { status, error } = useSocket()
  const [label, color] = labels[status]
  return (
    <span role="status" className={'inline-flex items-center gap-2 text-sm ' + color}>
      <span aria-hidden="true" className="size-2 rounded-full bg-current" />
      {label}{error && ' · ' + error}
    </span>
  )
}
