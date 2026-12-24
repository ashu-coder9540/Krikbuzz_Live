import { useCallback, useSyncExternalStore } from 'react'
import { readRoom, refreshRoom, subscribe } from '../services/match-subscription.service'
import { useSocket } from './useSocket'

export function useLiveMatch(matchId: string | null, withCard = false) {
  const { socket } = useSocket()
  const id = matchId?.trim().toLowerCase() ?? ''
  const listen = useCallback((notify: () => void) => subscribe(socket, id, notify, withCard), [socket, id, withCard])
  const view = useSyncExternalStore(listen, () => readRoom(id))
  return {
    ...view,
    refresh: () => refreshRoom(id),
    latestCommentary: view.match?.recentDeliveries.at(-1)?.commentary ?? null,
    needsResync: !!view.match && (view.match.needsResync || view.syncStatus === 'synchronizing' || view.syncStatus === 'failed'),
  }
}
