// @vitest-environment jsdom
import { StrictMode, type PropsWithChildren } from 'react'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SocketProvider } from '../context/SocketProvider'
import { AuthProvider } from '../context/AuthContext'
import { api } from '../services/api'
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
  lastEventSequence: sequence, result: { type: null, winner: null, summary: '' },
  recentDeliveries: sequence ? [{ sequenceNumber: sequence, commentary: 'Single',
    runs: { total: 1 }, wicket: { isWicket: false } }] : [],
} } } })
const ball = (sequenceNumber: number) => ({
  matchId: id, sequenceNumber, matchVersion: sequenceNumber + 1,
  inningsNumber: 1, eventId: 'e' + sequenceNumber, totalRuns: 4,
  commentary: 'Boundary ' + sequenceNumber, wicket: { isWicket: false },
})
const score = { ...ball(1), status: 'live', score: { runs: 4, wickets: 1, overs: 0.1 } }

function wrapper({ children }: PropsWithChildren) {
  return <StrictMode><SocketProvider>{children}</SocketProvider></StrictMode>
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
  fake.disconnect.mockImplementation(() => { fake.active = fake.connected = false })
  fake.emitWithAck.mockImplementation(async (_, data) => ({ success: true, data }))
  get.mockResolvedValue(summary())
})
afterEach(async () => {
  cleanup()
  await Promise.resolve()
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
    expect(initializations).toEqual([[expect.any(String),
      expect.objectContaining({ autoConnect: false, reconnection: true })]])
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
      wrapper: ({ children }) => wrapper({ children: <AuthProvider>{children}</AuthProvider> }),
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
    render(<AuthProvider><LiveMatchTestPage /></AuthProvider>, { wrapper })
    await act(async () => {})
    expect(screen.getByText('Connected')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Match ID'), { target: { value: id } })
    fireEvent.click(screen.getByText('Subscribe'))
    await act(async () => {})
    act(() => fake.fire('match:score:update', score))
    expect(screen.getByText('4/1')).toBeTruthy()
    expect(tokenStorage.get()).toBeNull()
  })
})
