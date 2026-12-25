// @vitest-environment jsdom
import { StrictMode, type PropsWithChildren } from 'react'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SocketProvider } from '../context/SocketProvider'
import { AuthProvider } from '../context/AuthContext'
import { api } from '../services/api'
import { socketOrigin } from '../services/endpoints'
import ConnectionStatus from '../components/ConnectionStatus'
import LiveMatchTestPage from '../pages/LiveMatchTestPage'
import { useLiveMatch } from './useLiveMatch'
import { useSocket } from './useSocket'
import { useAuth } from './useAuth'
import { tokenStorage } from '../utils/tokenStorage'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import MatchDetailsPage from '../pages/MatchDetailsPage'

const fake = vi.hoisted(() => {
  class Events {
    handlers = new Map<string, Set<(value: unknown) => void>>()
    on(key: string, fn: (value: unknown) => void) {
      if (!this.handlers.has(key)) this.handlers.set(key, new Set())
      this.handlers.get(key)!.add(fn)
      return this
    }
    off(key: string, fn: (value: unknown) => void) {
      this.handlers.get(key)?.delete(fn)
      return this
    }
    fire(key: string, value?: unknown) {
      this.handlers.get(key)?.forEach(fn => fn(value))
    }
  }
  return Object.assign(new Events(), {
    auth: {} as Record<string, unknown> | ((send: (auth: unknown) => void) => void),
    io: new Events(), active: false, connected: false,
    timeout: vi.fn().mockReturnThis(), emit: vi.fn(), emitWithAck: vi.fn(),
    connect: vi.fn(), disconnect: vi.fn(),
  })
})
const initializations = vi.hoisted(() => [] as unknown[][])
vi.mock('socket.io-client', () => ({
  io: (...args: unknown[]) => {
    initializations.push(args)
    return fake
  },
}))

const id = '507f1f77bcf86cd799439011'
const other = '507f1f77bcf86cd799439012'
const summary = (matchId = id, sequence = 0) => ({ data: { data: { summary: {
  matchId, title: 'India vs Australia', status: 'live', currentInnings: 1,
  currentScore: { runs: sequence, wickets: 0 }, currentOvers: 0,
  matchVersion: sequence + 1, lastEventSequence: sequence, result: { type: null, winner: null, summary: '' },
  recentDeliveries: sequence ? [{ sequenceNumber: sequence, inningsNumber: 1, eventId: 'e' + sequence, commentary: 'Single',
    runs: { total: 1 }, wicket: { isWicket: false } }] : [],
} } } })
const ball = (sequenceNumber: number) => ({
  matchId: id, sequenceNumber, matchVersion: sequenceNumber + 1,
  inningsNumber: 1, eventId: 'e' + sequenceNumber, totalRuns: 4,
  commentary: 'Boundary ' + sequenceNumber, wicket: { isWicket: false },
})
const score = { ...ball(1), status: 'live', score: { runs: 4, wickets: 1, overs: 0.1 } }

function wrapper({ children }: PropsWithChildren) {
  return <StrictMode><AuthProvider><SocketProvider>{children}</SocketProvider></AuthProvider></StrictMode>
}

function connect() {
  fake.connected = true
  fake.fire('connect')
}
function drop() {
  fake.connected = false
  fake.fire('disconnect')
}
const get = vi.spyOn(api, 'get')
beforeEach(() => {
  fake.connect.mockImplementation(() => { fake.active = true; connect() })
  fake.disconnect.mockImplementation(() => {
    fake.active = false
    if (fake.connected) drop()
  })
  fake.emitWithAck.mockImplementation(async (_, data) => ({ success: true, data }))
  get.mockResolvedValue(summary())
})
afterEach(async () => {
  cleanup()
  await Promise.resolve()
  vi.useRealTimers()
  vi.clearAllMocks()
  tokenStorage.clear()
})

async function live() {
  const hook = renderHook((key: string) => useLiveMatch(key), { wrapper, initialProps: id })
  await act(async () => {})
  return hook
}

describe('live match integration', () => {
  it('keeps one subscription and manual innings selection across tabs and deliveries', async () => {
    const teamA = { _id: 'a', shortName: 'IND', name: 'India' }
    const teamB = { _id: 'b', shortName: 'AUS', name: 'Australia' }
    const item = { _id: id, teamA, teamB, title: 'Test match', status: 'live', teamAPlayingXI: [], teamBPlayingXI: [],
      lastEventSequence: 0, __v: 0, currentInnings: 1, result: { summary: '' },
      innings: [{ inningsNumber: 1, battingTeam: 'a', bowlingTeam: 'b', legalBalls: 0, runs: 0, wickets: 0 }] }
    get.mockResolvedValueOnce({ data: { data: { match: item } } })
    render(<MemoryRouter initialEntries={['/matches/' + id]}>
      <Routes><Route path="/matches/:matchId" element={<MatchDetailsPage />} /></Routes>
    </MemoryRouter>, { wrapper })
    await act(async () => {})
    const tab = (name: string) => screen.getByRole('tab', { name })
    fireEvent.keyDown(tab('Live'), { key: 'ArrowRight' })
    expect(tab('Scorecard').getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByText('Australia · 2nd innings'))
    act(() => fake.fire('match:score:update', score))
    expect(screen.getByText('This innings has not started yet.')).toBeTruthy()
    fireEvent.click(tab('Match Info'))
    expect(screen.getAllByText('Playing XI')).toHaveLength(2)
    fireEvent.click(tab('Commentary'))
    expect(screen.getByText('Australia · 2nd innings').getAttribute('aria-pressed')).toBe('true')
    expect(fake.emitWithAck).toHaveBeenCalledTimes(1)
    expect(fake.handlers.get('match:ball')?.size).toBe(1)
  })

  it('initializes once with automatic connection disabled', () => {
    expect(initializations).toEqual([[socketOrigin(api.defaults.baseURL!, import.meta.env.VITE_SOCKET_URL),
      expect.objectContaining({ autoConnect: false, reconnection: true,
        transports: ['websocket', 'polling'], tryAllTransports: true })]])
  })

  it('uses the backend origin for sockets and respects same-origin proxies and overrides', () => {
    expect(socketOrigin('http://localhost:5000/api')).toBe('http://localhost:5000')
    expect(socketOrigin('https://api.example.org/v1/api', ' ')).toBe('https://api.example.org')
    expect(socketOrigin('/api')).toBe(window.location.origin)
    expect(socketOrigin('/api', 'https://live.example.org/')).toBe('https://live.example.org')
  })

  it('disconnects on page exit and restores one socket after back navigation', async () => {
    const view = renderHook(() => useSocket(), { wrapper })
    await act(async () => {})
    expect(fake.connected).toBe(true)
    const count = fake.connect.mock.calls.length
    act(() => { window.dispatchEvent(new PageTransitionEvent('pagehide')) })
    expect(fake.connected).toBe(false)
    const restore = () => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await act(async () => { restore(); restore() })
    expect(fake.connect).toHaveBeenCalledTimes(count + 1)
    view.unmount()
    await act(async () => { restore() })
    expect(fake.connected).toBe(false)
  })

  it('rejoins once on manual retry after automatic retries are exhausted', async () => {
    function LiveStatus() {
      useLiveMatch(id)
      return <ConnectionStatus />
    }
    render(<LiveStatus />, { wrapper })
    await act(async () => {})
    act(() => {
      drop()
      fake.io.fire('reconnect_failed')
    })
    expect(screen.getByText(/Automatic retries exhausted/)).toBeTruthy()
    fake.connect.mockClear()
    fake.emitWithAck.mockClear()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry' })) })
    expect(fake.connect).toHaveBeenCalledTimes(1)
    expect(fake.emitWithAck).toHaveBeenCalledExactlyOnceWith('match:join', { matchId: id })
  })

  it('connects once in StrictMode, joins and loads one REST snapshot', async () => {
    const { result } = await live()
    expect(fake.connect).toHaveBeenCalledTimes(1)
    expect(fake.emitWithAck).toHaveBeenCalledExactlyOnceWith('match:join', { matchId: id })
    expect(get).toHaveBeenCalledExactlyOnceWith('/matches/' + id + '/summary', expect.anything())
    expect(result.current.subscriptionStatus).toBe('subscribed')
    expect(result.current.match?.title).toBe('India vs Australia')
  })

  it('keeps distinct same-sequence events without double counting', async () => {
    const { result } = await live()
    act(() => {
      fake.fire('match:ball', ball(1))
      fake.fire('match:ball', ball(1))
      fake.fire('match:score:update', score)
      fake.fire('match:wicket', { ...score, wicket: { isWicket: true } })
      fake.fire('match:over:complete', { ...score, overNumber: 0 })
    })
    expect(result.current.latestCommentary).toBe('Boundary 1')
    expect(result.current.match?.recentDeliveries).toHaveLength(1)
    expect(result.current.match?.latestWicket?.wicket.isWicket).toBe(true)
    expect(result.current.match?.completedOver).toBe(0)
    expect(result.current.match?.currentScore).toEqual({ runs: 4, wickets: 1 })
  })

  it('handles pause without a delivery and rejects a stale version', async () => {
    const { result } = await live()
    act(() => {
      fake.fire('match:score:update', score)
      fake.fire('match:status:update', { matchId: id, sequenceNumber: null, status: 'paused', matchVersion: 3 })
      fake.fire('match:score:update', score)
    })
    expect(result.current.match).toMatchObject({ status: 'paused', lastEventSequence: 1, matchVersion: 3 })
  })

  it('preserves innings and match completion notifications', async () => {
    const { result } = await live()
    act(() => fake.fire('match:innings:complete', { ...score, status: 'innings_break' }))
    expect(result.current.match?.currentInnings).toBeNull()
    act(() => fake.fire('match:complete', { ...ball(2), status: 'completed', result: { summary: 'Tie' } }))
    expect(result.current.match?.result.summary).toBe('Tie')
  })

  it('buffers events while a slower summary loads', async () => {
    get.mockImplementationOnce(async () => {
      fake.fire('match:ball', ball(1))
      fake.fire('match:score:update', score)
      return summary()
    })
    const { result } = await live()
    expect(result.current.match?.currentScore?.runs).toBe(4)
    expect(result.current.latestCommentary).toBe('Boundary 1')
  })

  it('filters foreign events and bounds delivery history', async () => {
    const { result } = await live()
    act(() => {
      fake.fire('match:ball', { ...ball(34), matchId: other })
      for (let i = 1; i <= 9; i++) fake.fire('match:ball', ball(i))
    })
    expect(result.current.match?.recentDeliveries).toHaveLength(6)
    expect(result.current.match?.lastEventSequence).toBe(9)
    expect(result.current.needsResync).toBe(false)
  })

  it('flags gaps without calculating scores from deliveries', async () => {
    const { result } = await live()
    act(() => fake.fire('match:ball', ball(3)))
    expect(result.current.needsResync).toBe(true)
    expect(result.current.match?.currentScore?.runs).toBe(0)
  })

  it('aborts an obsolete request and ignores its late response after switching', async () => {
    let finish!: () => void
    get.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(summary()) }))
    const { result, rerender } = await live()
    const signal = get.mock.calls[0]![1]!.signal
    get.mockResolvedValueOnce(summary(other))
    rerender(other)
    await act(async () => finish())
    expect(signal?.aborted).toBe(true)
    expect(result.current.match?.matchId).toBe(other)
    expect(fake.emit).toHaveBeenCalledWith('match:leave', { matchId: id }, expect.any(Function))
  })

  it('shares room ownership and removes only its own listeners', async () => {
    const external = vi.fn()
    fake.on('match:ball', external)
    const page = renderHook(({ count }) => {
      useLiveMatch(null)
      useLiveMatch(count >= 1 ? id : null)
      useLiveMatch(count >= 2 ? id : null)
    }, { wrapper, initialProps: { count: 2 } })
    await act(async () => {})
    expect(fake.emitWithAck).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledTimes(1)
    expect(fake.handlers.get('match:ball')?.size).toBe(2)
    page.rerender({ count: 1 })
    await act(async () => {})
    expect(fake.emit).not.toHaveBeenCalled()
    expect(fake.handlers.get('match:ball')?.size).toBe(2)
    page.rerender({ count: 0 })
    await act(async () => {})
    expect(fake.emit).toHaveBeenCalledTimes(1)
    expect(fake.handlers.get('match:ball')?.size).toBe(1)
    expect(fake.connected).toBe(true)
    fake.off('match:ball', external)
  })

  it('rejoins and refreshes after reconnect without rolling back to an older summary', async () => {
    const { result } = await live()
    act(() => { fake.fire('match:score:update', score); drop() })
    expect(result.current.subscriptionStatus).toBe('waiting')
    await act(async () => connect())
    expect(fake.emitWithAck).toHaveBeenCalledTimes(2)
    expect(result.current.match?.currentScore?.runs).toBe(4)
    expect(result.current.needsResync).toBe(true)
  })

  it('handles a rejected subscription without fetching a summary', async () => {
    fake.emitWithAck.mockResolvedValueOnce({ success: false, error: { message: 'Unknown match' } })
    const { result } = await live()
    expect(result.current.error).toBe('Unknown match')
    expect(get).not.toHaveBeenCalled()
  })

  it('reports snapshot errors', async () => {
    get.mockRejectedValueOnce(new Error())
    const { result } = await live()
    expect(result.current.error).toContain('summary')
    expect(result.current.isLoading).toBe(false)
  })

  it('does not fetch after a timed out join', async () => {
    fake.emitWithAck.mockRejectedValueOnce(new Error('timeout'))
    const { result } = await live()
    expect(result.current.error).toContain('timed out')
    expect(get).not.toHaveBeenCalled()
  })

  it('keeps a paused summary when its last delivery arrives during initialization', async () => {
    get.mockImplementationOnce(async () => {
      fake.fire('match:ball', ball(1))
      fake.fire('match:score:update', score)
      const response = summary(id, 1)
      response.data.data.summary.status = 'paused'
      return response
    })
    const { result } = await live()
    act(() => fake.fire('match:score:update', score))
    expect(result.current.match?.status).toBe('paused')
    expect(result.current.match?.recentDeliveries).toHaveLength(1)
  })

  it('keeps an authenticated session during socket errors', async () => {
    tokenStorage.set('fixture')
    const user = { id, role: 'user', name: 'Fan' }
    get.mockResolvedValueOnce({ data: { data: { user } } })
    const hook = renderHook(() => ({ auth: useAuth(), live: useSocket() }), {
      wrapper,
    })
    await act(async () => {})
    act(() => fake.fire('connect_error', new Error('offline')))
    expect(hook.result.current.auth.user).toEqual(user)
    expect(tokenStorage.get()).toBe('fixture')
  })

  it('exposes connection errors, retries and cleanup', async () => {
    const hook = renderHook(useSocket, { wrapper })
    await act(async () => {})
    expect(hook.result.current.status).toBe('connected')
    act(() => fake.fire('connect_error', new Error('offline')))
    expect(hook.result.current.error).toBe('offline')
    act(() => fake.io.fire('reconnect_attempt'))
    expect(hook.result.current.status).toBe('reconnecting')
    hook.unmount()
    expect(fake.io.handlers.get('reconnect_attempt')?.size).toBe(0)
  })

  it('renders the public page inside AuthProvider and updates without refresh', async () => {
    render(<LiveMatchTestPage />, { wrapper })
    await act(async () => {})
    expect(screen.getByText('Live updates connected')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Match ID'), { target: { value: id } })
    fireEvent.click(screen.getByText('Subscribe'))
    await act(async () => {})
    act(() => fake.fire('match:score:update', score))
    expect(screen.getByText('4/1')).toBeTruthy()
    expect(tokenStorage.get()).toBeNull()
  })
})

function history(after: number, count: number) {
  const items = Array.from({ length: count }, (_, i) => ball(after + i + 1))
  return { data: { data: { items, pagination: { nextAfterSequence: after + count, hasMore: true } } } }
}

describe('socket identity changes', () => {
  function credentials() {
    let current: unknown = fake.auth
    if (typeof fake.auth === 'function') fake.auth(value => { current = value })
    return current
  }

  async function viewer() {
    const hook = renderHook(() => ({ auth: useAuth(), room: useLiveMatch(id), connection: useSocket() }), { wrapper })
    await act(async () => {})
    return hook.result
  }

  it('waits for REST session restoration before the first handshake', async () => {
    tokenStorage.set('fixture')
    let restore!: () => void
    const pending = new Promise<void>(resolve => { restore = resolve })
    get.mockImplementationOnce(async () => {
      await pending
      return { data: { data: { user: { id, role: 'user' } } } }
    })
    const result = await viewer()
    expect(result.current.connection.status).toBe('connecting')
    expect(fake.connect).not.toHaveBeenCalled()
    await act(async () => restore())
    expect(fake.connect).toHaveBeenCalledOnce()
    expect(credentials()).toEqual({ token: 'fixture' })
    expect(result.current.room.subscriptionStatus).toBe('subscribed')
  })

  it('ignores a late REST 401 from a previous account', async () => {
    tokenStorage.set('old-session')
    await expect(api.request({
      url: '/auth/me',
      adapter: async config => {
        tokenStorage.set('new-session')
        throw Object.assign(new Error('Expired'), { config, response: { status: 401 } })
      },
    })).rejects.toThrow('Expired')
    expect(tokenStorage.get()).toBe('new-session')
  })

  it('reauthenticates on login, account switch and logout while recovering public history', async () => {
    const result = await viewer()
    expect(credentials()).toEqual({})
    expect(result.current.room.subscriptionStatus).toBe('subscribed')
    const post = vi.spyOn(api, 'post')
    try {
      for (const account of [id, other]) {
        const user = { id: account, role: 'user', name: 'Fan' }
        post.mockResolvedValueOnce({ data: { data: { user, accessToken: 'fixture-' + account } } })
        await act(async () => result.current.auth.login({ email: 'fan@example.com', password: 'fixture' }))
        expect(credentials()).toEqual({ token: 'fixture-' + account })
        expect(result.current.room.subscriptionStatus).toBe('subscribed')
      }
    } finally {
      post.mockRestore()
    }
    expect(fake.connect).toHaveBeenCalledTimes(3)
    tokenStorage.set('replacement')
    expect(credentials()).toEqual({ token: 'replacement' })
    get.mockResolvedValueOnce(summary(id, 2)).mockImplementationOnce(() => new Promise(() => {}))
    await act(async () => { drop(); connect() })
    const pending = get.mock.calls.at(-1)?.[1]?.signal
    expect(result.current.room.syncStatus).toBe('synchronizing')
    get.mockResolvedValueOnce(summary(id, 3)).mockResolvedValueOnce(history(0, 3))
    await act(async () => result.current.auth.logout())
    expect(pending?.aborted).toBe(true)
    expect(credentials()).toEqual({})
    expect(result.current.room.match?.lastContiguousSequence).toBe(3)
    expect(result.current.room.syncStatus).toBe('recovered')
    expect(fake.connect).toHaveBeenCalledTimes(4)
    expect(fake.handlers.get('match:ball')?.size).toBe(1)
    expect(fake.handlers.get('auth:expired')?.size).toBe(1)
  })

  it.each(['expired', 'rejected'])('clears %s credentials and reconnects once as a guest', async reason => {
    tokenStorage.set('fixture')
    get.mockResolvedValueOnce({ data: { data: { user: { id, role: 'user' } } } })
    const result = await viewer()
    expect(credentials()).toEqual({ token: 'fixture' })
    await act(async () => {
      if (reason === 'expired') fake.fire('auth:expired')
      else fake.fire('connect_error', { data: { code: 'UNAUTHORIZED' } })
    })
    expect(result.current.auth.isAuthenticated).toBe(false)
    expect(tokenStorage.get()).toBeNull()
    expect(credentials()).toEqual({})
    expect(result.current.connection.sessionExpired).toBe(true)
    expect(result.current.room.subscriptionStatus).toBe('subscribed')
    expect(fake.connect).toHaveBeenCalledTimes(2)
    await act(async () => fake.fire('connect_error', { data: { code: 'UNAUTHORIZED' } }))
    expect(fake.connect).toHaveBeenCalledTimes(2)
  })
})

describe('room recovery', () => {
  it('recovers across the innings break and a missed match completion', async () => {
    const { result } = await live()
    const chase = summary(id, 2)
    Object.assign(chase.data.data.summary, { currentInnings: 2, matchVersion: 4 })
    const page = history(0, 2)
    page.data.data.items[1].inningsNumber = 2
    chase.data.data.summary.recentDeliveries[0].inningsNumber = 2
    get.mockResolvedValueOnce(chase).mockResolvedValueOnce(page)
    act(drop)
    await act(async () => connect())
    expect(result.current.match).toMatchObject({ currentInnings: 2, lastContiguousSequence: 2 })
    const final = summary(id, 3)
    Object.assign(final.data.data.summary, {
      status: 'completed', currentInnings: null, matchVersion: 5,
      result: { type: 'win', winner: { id: 'a' }, summary: 'India won' },
    })
    final.data.data.summary.recentDeliveries[0].inningsNumber = 2
    const tail = history(2, 1)
    tail.data.data.items[0].inningsNumber = 2
    get.mockResolvedValueOnce(final).mockResolvedValueOnce(tail)
    act(drop)
    await act(async () => connect())
    expect(result.current.syncStatus).toBe('recovered')
    expect(result.current.match).toMatchObject({ status: 'completed', currentInnings: null,
      result: { winnerTeamId: 'a', summary: 'India won' } })
    expect(result.current.match?.history.map(row => row.eventId)).toEqual(['e1', 'e2', 'e3'])
  })

  it('waits for a missing companion ball then recovers an isolated score', async () => {
    vi.useFakeTimers()
    const { result } = await live()
    get.mockResolvedValueOnce(summary(id, 1)).mockResolvedValueOnce(history(0, 1))
    act(() => fake.fire('match:score:update', score))
    expect(result.current.match?.lastContiguousSequence).toBe(0)
    expect(get).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(350))
    expect(result.current.match?.lastContiguousSequence).toBe(1)
    expect(result.current.syncStatus).toBe('recovered')
  })

  it('does not publish a partial buffered commit as synchronized', async () => {
    vi.useFakeTimers()
    const { result } = await live()
    get.mockImplementationOnce(async () => {
      fake.fire('match:ball', ball(1))
      return summary()
    }).mockResolvedValueOnce(summary(id, 1)).mockResolvedValueOnce(history(0, 1))
    await act(async () => { drop(); connect() })
    expect(result.current.syncStatus).toBe('synchronizing')
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(result.current.match?.scoreSequence).toBe(1)
    expect(result.current.syncStatus).toBe('recovered')
  })

  it('retries a transient REST failure without rejoining', async () => {
    vi.useFakeTimers()
    const { result } = await live()
    get.mockRejectedValueOnce(new Error('timeout'))
    await act(async () => { drop(); connect() })
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(fake.emitWithAck).toHaveBeenCalledTimes(2)
    expect(result.current.syncStatus).toBe('recovered')
  })

  it('pages from the last contiguous ball and drains buffered traffic once', async () => {
    get.mockResolvedValueOnce(summary(id, 37))
    const { result } = await live()
    get.mockResolvedValueOnce(summary(id, 90)).mockResolvedValueOnce(history(37, 50))
      .mockImplementationOnce(async () => {
        fake.fire('match:ball', ball(90))
        fake.fire('match:ball', ball(91))
        fake.fire('match:ball', ball(91))
        fake.fire('match:score:update', { ...score, ...ball(91), score: { runs: 121, wickets: 4 } })
        return history(87, 3)
      })
    act(() => drop())
    expect(result.current.match?.currentScore?.runs).toBe(37)
    await act(async () => { connect(); result.current.refresh() })
    expect(get.mock.calls.slice(2).map(call => call[1]?.params)).toEqual([
      { afterSequence: 37, limit: 50 }, { afterSequence: 87, limit: 3 },
    ])
    expect(result.current.syncStatus).toBe('recovered')
    expect(result.current.match).toMatchObject({ lastContiguousSequence: 91, lastEventId: 'e91',
      scoreSequence: 91, currentScore: { runs: 121 } })
    expect(result.current.match?.history.map(row => row.sequenceNumber)).toEqual(
      Array.from({ length: 55 }, (_, i) => i + 37))
    expect(result.current.latestCommentary).toBe('Boundary 91')
  })

  it('heals a score-only gap without a second room join or score addition', async () => {
    const { result } = await live()
    get.mockResolvedValueOnce(summary(id, 3)).mockResolvedValueOnce(history(0, 3))
    await act(async () => fake.fire('match:score:update', { ...score, ...ball(3) }))
    expect(fake.emitWithAck).toHaveBeenCalledTimes(1)
    expect(result.current.match).toMatchObject({ lastContiguousSequence: 3, currentScore: { runs: 3 } })
    expect(result.current.needsResync).toBe(false)
  })

  it('cancels obsolete history across repeated drops and a match switch', async () => {
    const { result, rerender } = await live()
    for (let i = 0; i < 2; i++) {
      get.mockResolvedValueOnce(summary(id, 2)).mockImplementationOnce(() => new Promise(() => {}))
      await act(async () => { drop(); connect() })
      expect(result.current.syncStatus).toBe('synchronizing')
      const signal = get.mock.calls.at(-1)?.[1]?.signal
      if (!i) act(() => drop())
      else {
        get.mockResolvedValueOnce(summary(other))
        await act(async () => rerender(other))
      }
      expect(signal?.aborted).toBe(true)
    }
    expect(result.current.match?.matchId).toBe(other)
    expect(fake.handlers.get('match:ball')?.size).toBe(1)
    expect(fake.emitWithAck).toHaveBeenCalledTimes(4)
  })

  it.each(['paused', 'innings_break', 'live', 'completed', 'cancelled'])('recovers %s and scorecard at the same sequence', async status => {
    const { result } = renderHook(() => useLiveMatch(id, true), { wrapper })
    await act(async () => {})
    const response = summary()
    Object.assign(response.data.data.summary, { status, matchVersion: 5, currentInnings: status === 'live' ? 2 : null,
      result: { summary: status === 'completed' ? 'Tie' : '' } })
    const scorecard = { matchId: id, status, matchVersion: 5, lastEventSequence: 0, innings: [] }
    get.mockResolvedValueOnce(response).mockResolvedValueOnce({ data: { data: { scorecard } } })
    await act(async () => { drop(); connect() })
    expect(result.current.match).toMatchObject({ status, matchVersion: 5, recoveredScorecard: scorecard,
      currentInnings: status === 'live' ? 2 : null, result: { summary: status === 'completed' ? 'Tie' : '' } })
    expect(get.mock.calls.at(-1)?.[0]).toContain('/scorecard')
  })

  it('rejects stale same-sequence versions, bounds retries and allows manual refresh', async () => {
    vi.useFakeTimers()
    const { result } = await live()
    act(() => fake.fire('match:status:update', { matchId: id, status: 'paused', matchVersion: 2, sequenceNumber: null }))
    await act(async () => { drop(); connect() })
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(result.current.match?.status).toBe('paused')
    expect(result.current.syncStatus).toBe('failed')
    expect(get).toHaveBeenCalledTimes(4)
    const response = summary()
    response.data.data.summary.matchVersion = 3
    get.mockResolvedValueOnce(response)
    await act(async () => result.current.refresh())
    expect(result.current.syncStatus).toBe('recovered')
    expect(fake.emitWithAck).toHaveBeenCalledTimes(2)
  })

  it('keeps the snapshot and the verified cursor when history is unavailable', async () => {
    vi.useFakeTimers()
    const { result } = await live()
    for (let i = 0; i < 3; i++) get.mockResolvedValueOnce(summary(id, 4)).mockResolvedValueOnce(history(1, 3))
    await act(async () => { drop(); connect() })
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(result.current.error).toContain('history')
    expect(result.current.match).toMatchObject({ scoreSequence: 4, lastContiguousSequence: 0, historyIncomplete: true })
    get.mockResolvedValueOnce(summary(id, 4)).mockResolvedValueOnce(history(0, 4))
    await act(async () => result.current.refresh())
    expect(result.current.match?.history).toHaveLength(4)
    expect(result.current.match?.lastContiguousSequence).toBe(4)
  })

  it('resnapshots after overflow and bounds retained deliveries', async () => {
    vi.useFakeTimers()
    const { result } = await live()
    get.mockImplementationOnce(async () => {
      for (let i = 1; i <= 300; i++) fake.fire('match:ball', ball(i))
      return summary()
    }).mockResolvedValueOnce(summary(id, 300))
    for (let i = 0; i < 300; i += 50) get.mockResolvedValueOnce(history(i, 50))
    await act(async () => { drop(); connect() })
    await act(() => vi.advanceTimersByTimeAsync(600))
    expect(result.current.match?.history).toHaveLength(256)
    expect(result.current.match?.lastContiguousSequence).toBe(300)
    expect(result.current.syncStatus).toBe('recovered')
  })
})
