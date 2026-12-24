import type { Broadcasts, LiveSocket, MatchEvent } from '../types/socket.types'
import { applyEvent, type LiveMatch } from '../utils/liveMatchReducer'
import { reconcile } from './match-recovery.service'

export type SyncStatus = 'idle' | 'synchronizing' | 'recovered' | 'failed'
interface View {
  syncStatus: SyncStatus
  match: LiveMatch | null
  subscriptionStatus: 'idle' | 'waiting' | 'joining' | 'subscribed' | 'error'
  isLoading: boolean
  error: string | null
}
const empty: View = { syncStatus: 'idle', match: null, subscriptionStatus: 'idle', isLoading: false, error: null }

function createRoom(socket: LiveSocket, matchId: string) {
  const listeners = new Set<() => void>()
  let view: View = { ...empty, subscriptionStatus: 'waiting', isLoading: true }
  let request: AbortController | undefined
  let buffer: MatchEvent[] | null = null
  const details = new Set<() => void>()
  let joined = false
  let timer: number | undefined
  let droppedVersion = -1

  function update(change: Partial<View>) {
    view = { ...view, ...change }
    listeners.forEach(notify => notify())
  }

  function receive(event: MatchEvent) {
    if (event.payload.matchId !== matchId) return
    if (buffer) {
      if (buffer.length >= 128) {
        droppedVersion = Math.max(droppedVersion, buffer.shift()!.payload.matchVersion)
      }
      buffer.push(event)
    } else if (view.match && view.subscriptionStatus === 'subscribed') {
      const match = applyEvent(view.match, event)
      if (match === view.match) return
      update({ match })
      if (match.needsResync) join()
      else checkPair(match)
    }
  }

  // Ball and score notifications travel separately. Give peers time to arrive.
  function checkPair(match: LiveMatch) {
    if (match.scoreSequence === match.lastEventSequence && match.lastContiguousSequence === match.lastEventSequence) {
      window.clearTimeout(timer)
      timer = undefined
    } else if (timer === undefined) {
      timer = window.setTimeout(join, 350)
    }
  }

  function cancel() {
    request?.abort()
    request = undefined
    buffer = null
    window.clearTimeout(timer)
    timer = undefined
  }

  function disconnected() {
    cancel()
    joined = false
    update({ subscriptionStatus: 'waiting', syncStatus: 'idle', isLoading: false, error: null })
  }

  function join() {
    if (request || !socket.connected) return
    cancel()
    request = new AbortController()
    const { signal } = request
    const previous = view.match
    buffer = []
    droppedVersion = -1
    update({ subscriptionStatus: joined ? 'subscribed' : 'joining', isLoading: true,
      syncStatus: previous ? 'synchronizing' : 'idle', error: null })
    void attempt(signal, previous, 0)
  }

  async function attempt(signal: AbortSignal, previous: LiveMatch | null, retry: number) {
    let message = 'Room subscription timed out'
    let rejected = false
    let candidate: LiveMatch | undefined
    try {
      if (!joined) {
        const ack = await socket.timeout(5000).emitWithAck('match:join', { matchId })
        if (signal.aborted) return
        if (!ack.success || ack.data.matchId !== matchId) {
          rejected = true
          message = ack.success ? 'Unexpected room acknowledgement' : ack.error.message
          throw new Error(message)
        }
        joined = true
        update({ subscriptionStatus: 'subscribed' })
      }
      message = 'Unable to load match summary'
      let match = await reconcile(matchId, previous, details.size > 0, signal)
      if (signal.aborted || !buffer) return
      if (droppedVersion > match.matchVersion) throw new Error('Buffer overflow')
      const baseline = match.matchVersion
      buffer.sort((a, b) => a.payload.matchVersion - b.payload.matchVersion)
      for (const event of buffer) {
        if (event.payload.matchVersion > baseline) match = applyEvent(match, event)
      }
      if (match.historyIncomplete) {
        candidate = match
        message = 'Some delivery history is unavailable'
        throw new Error(message)
      }
      if (match.needsResync || match.lastContiguousSequence !== match.lastEventSequence ||
          match.scoreSequence !== match.lastEventSequence ||
          (match.recoveredScorecard?.matchVersion ?? 0) > match.matchVersion) {
        throw new Error('Another gap during recovery')
      }
      cancel()
      update({ match, isLoading: false, syncStatus: previous ? 'recovered' : 'idle' })
    } catch {
      if (signal.aborted) return
      if (!rejected && retry < 2 && (previous || droppedVersion >= 0 || buffer?.length)) {
        timer = window.setTimeout(() => void attempt(signal, previous, retry + 1), 500 * 2 ** retry)
        return
      }
      cancel()
      update({ match: candidate ?? previous, subscriptionStatus: 'error', syncStatus: 'failed',
        isLoading: false, error: previous && !candidate && !rejected ? 'Unable to synchronize' : message })
    }
  }

  const handlers: { [K in keyof Broadcasts]: (payload: Broadcasts[K]) => void } = {
    'match:ball': payload => receive({ type: 'match:ball', payload }),
    'match:score:update': payload => receive({ type: 'match:score:update', payload }),
    'match:wicket': payload => receive({ type: 'match:wicket', payload }),
    'match:over:complete': payload => receive({ type: 'match:over:complete', payload }),
    'match:innings:complete': payload => receive({ type: 'match:innings:complete', payload }),
    'match:status:update': payload => receive({ type: 'match:status:update', payload }),
    'match:complete': payload => receive({ type: 'match:complete', payload }),
  }
  const events = Object.keys(handlers) as (keyof Broadcasts)[]
  events.forEach(name => socket.on(name, handlers[name]))
  socket.on('connect', join).on('disconnect', disconnected)
  if (socket.connected) void join()

  return {
    listeners, details,
    read: () => view,
    refresh: () => {
      if (!socket.connected) socket.connect()
      else if (socket.connected && !view.isLoading) void join()
    },
    close() {
      cancel()
      events.forEach(name => socket.off(name, handlers[name]))
      socket.off('connect', join).off('disconnect', disconnected)
      if (socket.connected) socket.timeout(5000).emit('match:leave', { matchId }, () => {})
    },
  }
}

const rooms = new Map<string, ReturnType<typeof createRoom>>()
export const readRoom = (id: string) => rooms.get(id)?.read() ?? empty
export const refreshRoom = (id: string) => rooms.get(id)?.refresh()

export function subscribe(socket: LiveSocket, id: string, notify: () => void, withCard: boolean) {
  if (!id) return () => {}
  const room = rooms.get(id) ?? createRoom(socket, id)
  rooms.set(id, room)
  room.listeners.add(notify)
  if (withCard) room.details.add(notify)
  return () => {
    room.listeners.delete(notify)
    room.details.delete(notify)
    // StrictMode can immediately reacquire the same subscription.
    queueMicrotask(() => {
      if (!room.listeners.size && rooms.get(id) === room) {
        rooms.delete(id)
        room.close()
      }
    })
  }
}
