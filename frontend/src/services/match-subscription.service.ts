import type { Broadcasts, LiveSocket, MatchEvent } from '../types/socket.types'
import { applyEvent, snapshot, type LiveMatch } from '../utils/liveMatchReducer'
import { fetchSummary } from './match.service'

interface View {
  match: LiveMatch | null
  subscriptionStatus: 'idle' | 'waiting' | 'joining' | 'subscribed' | 'error'
  isLoading: boolean
  error: string | null
}
const empty: View = { match: null, subscriptionStatus: 'idle', isLoading: false, error: null }

function createRoom(socket: LiveSocket, matchId: string) {
  const listeners = new Set<() => void>()
  let view: View = { ...empty, subscriptionStatus: 'waiting', isLoading: true }
  let request: AbortController | undefined
  let buffer: MatchEvent[] | null = null
  let overflow = false

  function update(change: Partial<View>) {
    view = { ...view, ...change }
    listeners.forEach(notify => notify())
  }

  function receive(event: MatchEvent) {
    if (event.payload.matchId !== matchId) return
    if (buffer) {
      if (buffer.length >= 128) {
        buffer.shift()
        overflow = true
      }
      buffer.push(event)
    } else if (view.match && view.subscriptionStatus === 'subscribed') {
      const match = applyEvent(view.match, event)
      if (match !== view.match) update({ match })
    }
  }

  function disconnected() {
    request?.abort()
    buffer = null
    update({ subscriptionStatus: 'waiting', isLoading: false })
  }

  async function join() {
    request?.abort()
    request = new AbortController()
    const { signal } = request
    buffer = []
    overflow = false
    update({ subscriptionStatus: 'joining', isLoading: true, error: null })
    let message = 'Room subscription timed out'
    try {
      const ack = await socket.timeout(5000).emitWithAck('match:join', { matchId })
      if (signal.aborted) return
      if (!ack.success || ack.data.matchId !== matchId) {
        message = ack.success ? 'Unexpected room acknowledgement' : ack.error.message
        throw new Error(message)
      }
      update({ subscriptionStatus: 'subscribed' })
      message = 'Unable to load match summary'
      const summary = await fetchSummary(matchId, signal)
      if (signal.aborted) return
      let match = snapshot(summary, view.match)
      for (const event of buffer) {
        // REST already includes the score and deliveries up to its sequence.
        // Status changes without a ball must still be reconciled.
        if (event.payload.sequenceNumber === summary.lastEventSequence &&
            (event.type === 'match:score:update' || event.type === 'match:ball')) {
          const version = event.payload.matchVersion
          if (version > (match.matchVersion ?? -1)) {
            match = { ...match, matchVersion: version, seen: [event.type] }
          } else if (version === match.matchVersion && !match.seen.includes(event.type)) {
            match = { ...match, seen: [...match.seen, event.type] }
          }
          continue
        }
        match = applyEvent(match, event)
      }
      if (overflow) match = { ...match, needsResync: true }
      buffer = null
      update({ match, isLoading: false })
    } catch {
      if (signal.aborted) return
      buffer = null
      update({ subscriptionStatus: 'error', isLoading: false, error: message })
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
    listeners,
    read: () => view,
    refresh: () => {
      if (!socket.active) socket.connect()
      else if (socket.connected && !view.isLoading) void join()
    },
    close() {
      request?.abort()
      events.forEach(name => socket.off(name, handlers[name]))
      socket.off('connect', join).off('disconnect', disconnected)
      if (socket.connected) socket.timeout(5000).emit('match:leave', { matchId }, () => {})
    },
  }
}

const rooms = new Map<string, ReturnType<typeof createRoom>>()
export const readRoom = (id: string) => rooms.get(id)?.read() ?? empty
export const refreshRoom = (id: string) => rooms.get(id)?.refresh()

export function subscribe(socket: LiveSocket, id: string, notify: () => void) {
  if (!id) return () => {}
  const room = rooms.get(id) ?? createRoom(socket, id)
  rooms.set(id, room)
  room.listeners.add(notify)
  return () => {
    room.listeners.delete(notify)
    // StrictMode can immediately reacquire the same subscription.
    queueMicrotask(() => {
      if (!room.listeners.size && rooms.get(id) === room) {
        rooms.delete(id)
        room.close()
      }
    })
  }
}
