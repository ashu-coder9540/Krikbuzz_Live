import { useCallback, useEffect, useState, type PropsWithChildren } from 'react'
import { CheckCircle2, CircleMinus, X, XCircle } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useSocket } from '../hooks/useSocket'
import { useFanData } from '../hooks/useFanData'
import { summary } from '../services/prediction.service'
import type { Evaluation, PointsUpdate } from '../types/prediction.types'
import { FanContext } from './fan-context'

function Awards({ refresh }: { refresh: () => void }) {
  const { socket } = useSocket()
  const [notice, setNotice] = useState<Evaluation>()
  useEffect(() => {
    const seen = new Set<string>()
    let timer: number | undefined
    let dismiss: number | undefined
    const remember = (key: string) => {
      if (seen.has(key)) return false
      seen.add(key)
      if (seen.size > 256) seen.delete(seen.values().next().value!)
      return true
    }
    function update(event: PointsUpdate) {
      if (!remember('update:' + event.ledgerId) || timer !== undefined) return
      timer = window.setTimeout(() => { timer = undefined; refresh() }, 150)
    }
    function evaluated(event: Evaluation) {
      update(event)
      if (!remember('notice:' + event.predictionId)) return
      setNotice(event)
      window.clearTimeout(dismiss)
      dismiss = window.setTimeout(() => setNotice(undefined), 5500)
    }
    socket.on('prediction:evaluated', evaluated)
    socket.on('prediction:points:updated', update)
    return () => {
      socket.off('prediction:evaluated', evaluated)
      socket.off('prediction:points:updated', update)
      window.clearTimeout(timer)
      window.clearTimeout(dismiss)
    }
  }, [socket, refresh])
  if (!notice) return null
  const adjacent = notice.status === 'ADJACENT'
  const correct = notice.status === 'CORRECT'
  const Icon = correct || adjacent ? CheckCircle2 : notice.status === 'VOID' ? CircleMinus : XCircle
  return <div role="status" className="fixed bottom-5 right-4 z-50 flex max-w-[calc(100%-2rem)] items-center gap-3 rounded-2xl border border-white/15 bg-navy-800 p-4 text-sm shadow-2xl">
    <Icon className={adjacent ? 'text-sky-300' : correct ? 'text-accent-400' : notice.status === 'VOID' ? 'text-slate-300' : 'text-red-300'} aria-hidden />
    <div><p className="caption">{notice.over ? 'Over ' + notice.over : notice.predictionType === 'NEXT_BALL' ? 'Next ball' : 'Match winner'}</p>
      <strong>{adjacent ? 'Adjacent bucket +' + notice.pointsAwarded + ' pts' : correct ? 'Correct prediction · +' + notice.pointsAwarded + ' pts' :
        notice.status === 'VOID' ? 'Prediction void' : 'Incorrect prediction'}</strong></div>
    <button aria-label="Dismiss result" onClick={() => setNotice(undefined)} className="p-2"><X size={16} /></button>
  </div>
}

export function FanProvider({ children }: PropsWithChildren) {
  const { user } = useAuth()
  const { socket } = useSocket()
  const [revision, setRevision] = useState(0)
  const [recovery, setRecovery] = useState(0)
  const refresh = useCallback(() => setRevision(n => n + 1), [])
  const totals = useFanData(user?.id ?? null, summary, revision)
  useEffect(() => {
    let connected = socket.connected
    function recover() {
      setRecovery(n => n + 1)
      refresh()
    }
    function online() {
      if (connected) recover()
      connected = true
    }
    function visible() {
      if (!document.hidden) recover()
    }
    function offline() { connected = true }
    socket.on('disconnect', offline)
    socket.on('connect', online)
    document.addEventListener('visibilitychange', visible)
    return () => {
      socket.off('disconnect', offline)
      socket.off('connect', online)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [socket, refresh])
  return <FanContext.Provider value={{ user, totals, revision, recovery, refresh }}>
    {children}
    {user && <Awards key={user.id} refresh={refresh} />}
  </FanContext.Provider>
}
