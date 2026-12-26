// @vitest-environment jsdom
import { StrictMode, type ReactNode } from 'react'
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/auth-context'
import { SocketContext } from '../context/socket-context'
import { FanProvider } from '../context/FanProvider'
import { PredictionPanel } from '../components/predictions/PredictionPanel'
import { Leaderboard } from '../components/predictions/Leaderboard'
import { useCountdown } from '../hooks/useCountdown'
import { api } from '../services/api'
import { prediction } from '../services/prediction.service'
import type { LiveSocket, MatchStatus } from '../types/socket.types'
import type { User } from '../types/auth.types'
import { ChatPanel, AskPanel, Highlights } from '../components/matches/FanPanels'
import { useCommentary } from '../hooks/useCommentary'
import type { Delivery } from '../types/scorecard.types'
import GuestRoute from '../components/GuestRoute'
import MyPredictions from './MyPredictions'

it.each(['/matches/demo', '/matches/' + 'a'.repeat(24), '/my-predictions', '/admin', '/profile', '//outside.invalid', undefined])(
  'restores an approved destination after the login guard changes identity (%s)', async path => {
    const router = (user: User | null) => <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: { pathname: path } } }]}>
      <AuthContext.Provider value={{ user, isLoading: false, isAuthenticated: !!user, login: vi.fn(), register: vi.fn(), logout: vi.fn() }}>
        <Routes>
          <Route element={<GuestRoute />}><Route path="/login" element={<p>Login form</p>} /></Route>
          <Route path="/matches/:matchId" element={<p>Match destination</p>} />
          <Route path="/my-predictions" element={<p>History destination</p>} />
          <Route path="/admin" element={<p>Admin destination</p>} />
          <Route path="/" element={<p>Home destination</p>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
    const view = render(router(null))
    expect(screen.getByText('Login form')).toBeTruthy()
    view.rerender(router(fan))
    await screen.findByText(path?.startsWith('/matches/') ? 'Match destination' :
      path === '/my-predictions' ? 'History destination' : path === '/admin' ? 'Admin destination' : 'Home destination')
  },
)

const id = 'a'.repeat(24)
const teams = [{ _id: 'india', name: 'India', shortName: 'IND' }, { _id: 'aus', name: 'Australia', shortName: 'AUS' }]
const fan: User = { id: 'fan', role: 'user', name: 'Fan', email: '', createdAt: '', updatedAt: '' }
const totals = { totalPoints: 100, totalPredictions: 2, correctPredictions: 1, incorrectPredictions: 1,
  voidPredictions: 0, pendingPredictions: 0, accuracyPercent: 50 }
const pick = { id: 'p1', opportunityId: 'o1', matchId: id, predictionType: 'MATCH_WINNER',
  selection: 'india', status: 'PENDING', pointsAwarded: 0, submittedAt: '2026-12-25T10:00:00Z' }
const row = { ...totals, rank: 2, userId: 'fan', displayName: 'Fan' }
const board = { totalParticipants: 3, items: [row, { ...row, userId: 'another', displayName: 'Other' }],
  pagination: { page: 1, hasMore: true } }
const result = { ledgerId: 'l1', predictionId: 'p1', status: 'CORRECT', pointsAwarded: 100, matchId: id }
const response = (data: unknown) => ({ data: { success: true, data } })
const page = (items: object[], nextCursor: string | null = null) =>
  ({ items, pagination: { hasMore: !!nextCursor, nextCursor } })
const offer = (ball = false, ms = 7000, key = 'o1') => ({
  serverTime: '2031-01-01T00:00:00Z',
  items: [{ id: key, matchId: id, available: true, status: 'OPEN', predictionType: ball ? 'NEXT_BALL' : 'MATCH_WINNER',
    opensAt: '2031-01-01T00:00:00Z', closesAt: new Date(Date.parse('2031-01-01T00:00:00Z') + ms).toISOString(),
    rewardPoints: ball ? 10 : 100, allowedSelections: ball ? ['DOT', 'BOUNDARY', 'NO_BALL'] : ['india', 'aus'],
    targetSequence: ball ? 42 : undefined, inningsNumber: ball ? 1 : undefined }],
})
const listeners = new Map<string, Set<(data: unknown) => void>>()
const socket = {
  connected: true,
  on(key: string, cb: (data: unknown) => void) {
    if (!listeners.has(key)) listeners.set(key, new Set())
    listeners.get(key)!.add(cb)
  },
  off(key: string, cb: (data: unknown) => void) { listeners.get(key)?.delete(cb) },
} as unknown as LiveSocket
function emit(key: string, payload?: unknown) {
  act(() => listeners.get(key)?.forEach(fn => fn(payload)))
}
function tree(content: ReactNode, user: User | null = fan) {
  return <StrictMode><MemoryRouter>
    <AuthContext.Provider value={{ user, isLoading: false, isAuthenticated: !!user, login: vi.fn(), register: vi.fn(), logout: vi.fn() }}>
      <SocketContext.Provider value={{ socket, acquire: () => () => {}, sessionExpired: false, status: 'connected', error: null }}>
        <FanProvider>{content}</FanProvider>
      </SocketContext.Provider>
    </AuthContext.Provider>
  </MemoryRouter></StrictMode>
}
const panel = (status: MatchStatus = 'scheduled', sequence = 41) =>
  <PredictionPanel matchId={id} teams={teams} status={status} sequence={sequence} />
const get = vi.spyOn(api, 'get')
const post = vi.spyOn(api, 'post')
let routes: Record<string, unknown>
const url = '/matches/' + id + '/prediction-opportunities'
const history = '/predictions/me'
const summary = history + '/summary'
const rankings = '/leaderboard'
const submit = () => screen.getByRole('button', { name: 'Submit prediction' }) as HTMLButtonElement
const calls = (path: string) => get.mock.calls.filter(([endpoint]) => endpoint === path)
beforeEach(() => {
  routes = { [url]: offer(), [history]: page([]), [summary]: totals, [rankings]: board,
    [rankings + '/me']: { entry: row }, ['/matches/' + id]: { match: { title: 'Final', teamA: teams[0], teamB: teams[1] } } }
  get.mockReset().mockImplementation(async path => response(await routes[path]))
  post.mockReset().mockResolvedValue(response({ prediction: pick }))
})
afterEach(() => {
  cleanup()
  listeners.clear()
  vi.useRealTimers()
})

it('labels verified fallback innings highlights without claiming AI selection', async () => {
  get.mockImplementation(async url => url.endsWith('/highlights') ?
    { data: { source: 'fallback', highlights: ['Score', 'Boundaries', 'Extras'] } } : response(routes[url]))
  render(tree(<Highlights id={id} innings={1} />))
  fireEvent.click(screen.getByText('Show innings highlights'))
  await screen.findByText('Innings highlights')
  expect(screen.getAllByRole('listitem')).toHaveLength(3)
  expect(screen.queryByText('AI-selected highlights')).toBeNull()
})

it('asks a suggested question and displays the exact server answer', async () => {
  post.mockResolvedValueOnce({ data: { answer: 'The match was tied.' } })
  render(tree(<AskPanel id={id} />, null))
  fireEvent.click(screen.getByText('Who is the top scorer?'))
  await screen.findByText('The match was tied.')
  expect(post).toHaveBeenCalledWith('/matches/' + id + '/ask',
    { question: 'Who is the top scorer?' }, expect.anything())
})

it('renders chat as text, deduplicates approved messages and refreshes after reconnect', async () => {
  const path = '/matches/' + id + '/chat'
  const message = { id: 'abc', name: 'Fan', cycleId: id, text: '<img src=x onerror=alert(1)>', createdAt: new Date().toISOString() }
  get.mockImplementation(async url => url === path ? { data: { messages: [message], next: null } } : response(routes[url]))
  const view = render(tree(<ChatPanel id={id} />, null))
  await screen.findByText(message.text)
  expect(screen.getByText('Sign in to join the chat')).toBeTruthy()
  emit('match:chat:message', message)
  emit('match:chat:message', { ...message, id: 'def', cycleId: 'elsewhere' })
  expect(screen.getAllByText(message.text)).toHaveLength(1)
  expect(view.container.querySelector('img')).toBeNull()
  const count = calls(path).length
  emit('connect')
  await waitFor(() => expect(calls(path).length).toBeGreaterThan(count))
  view.unmount()
  expect(listeners.get('match:chat:message')?.size ?? 0).toBe(0)
})

it('shows an approved chat response once when the socket event is repeated', async () => {
  get.mockImplementation(async url => url.endsWith('/chat') ? { data: { messages: [], next: null } } : response(routes[url]))
  const message = { id: 'sent', name: 'Fan', text: 'Nice ball', cycleId: id, createdAt: new Date().toISOString() }
  post.mockResolvedValueOnce({ data: { message } })
  render(tree(<ChatPanel id={id} />))
  await screen.findByText(/No messages yet/)
  fireEvent.change(screen.getByLabelText('Chat message'), { target: { value: message.text } })
  fireEvent.click(screen.getByText('Send'))
  await screen.findByText(message.text)
  emit('match:chat:message', message)
  expect(screen.getAllByText(message.text)).toHaveLength(1)
})

it.each([[422, /Message blocked/], [429, /Too many requests/], [503, /Moderation unavailable/]] as const)(
  'explains chat failure %s without adding rejected content', async (status, expected) => {
    get.mockImplementation(async url => url.endsWith('/chat') ? { data: { messages: [], next: null } } : response(routes[url]))
    post.mockRejectedValueOnce({ isAxiosError: true, response: { status } })
    render(tree(<ChatPanel id={id} />))
    await screen.findByText(/No messages yet/)
    fireEvent.change(screen.getByLabelText('Chat message'), { target: { value: 'fixture' } })
    fireEvent.click(screen.getByText('Send'))
    await screen.findByText(expected)
    expect(screen.queryByRole('listitem')).toBeNull()
  })

it('patches a single delivery in place without applying cross-cycle commentary', async () => {
  const delivery = { sequenceNumber: 1, inningsNumber: 1, commentary: 'Dot ball' } as Delivery
  routes['/matches/' + id + '/commentary'] = { items: [delivery] }
  const recent = [delivery]
  const view = renderHook(() => useCommentary(id, 1, 1, false, recent), { wrapper: ({children}) => tree(children) })
  await waitFor(() => expect(view.result.current.loading).toBe(false))
  const update = { cycleId: id, sequenceNumber: 1, commentary: 'One line', commentarySource: 'AI' }
  emit('match:commentary:update', update)
  emit('match:commentary:update', { ...update, cycleId: 'other', commentary: 'Wrong' })
  expect(view.result.current.rows).toEqual([{ ...delivery, commentary: 'One line', commentarySource: 'AI' }])
})

it('renders winner options and submits exactly the selected IDs once', async () => {
  render(tree(panel()))
  fireEvent.click(await screen.findByRole('button', { name: 'India' }))
  expect(submit().disabled).toBe(false)
  fireEvent.click(submit())
  expect(await screen.findByText('Prediction accepted')).toBeTruthy()
  expect(post).toHaveBeenCalledWith('/predictions', { opportunityId: 'o1', selection: 'india' }, expect.anything())
  expect(post).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Submit prediction')).toBeNull()
})

it('uses dynamic delivery choices and resets only when a new opportunity arrives', async () => {
  routes[url] = offer(true)
  const view = render(tree(panel('live')))
  const choice = await screen.findByRole('button', { name: 'No ball' })
  expect(screen.getByText(/Delivery #42/)).toBeTruthy()
  fireEvent.click(choice)
  emit('connect')
  await waitFor(() => expect(calls(url)).toHaveLength(2))
  expect(choice.getAttribute('aria-pressed')).toBe('true')
  const next = offer(true, 7000, 'o2')
  next.items[0].targetSequence = 43
  routes[url] = next
  view.rerender(tree(panel('live', 42)))
  await screen.findByText(/Delivery #43/)
  expect(submit().disabled).toBe(true)
  fireEvent.click(screen.getByText('Dot'))
  fireEvent.click(submit())
  await waitFor(() => expect(post).toHaveBeenCalledWith('/predictions',
    { opportunityId: 'o2', selection: 'DOT' }, expect.anything()))
})

it('keeps the over choice on score refresh and submits the cycle-bound M4 payload', async () => {
  routes[url] = { ...offer(), items: [{ ...offer().items[0], predictionType: 'OVER_RUNS_BUCKET',
    innings: 1, over: 9, allowedSelections: ['0-5', '6-10', '11+'], rewardPoints: 10, adjacentPoints: 3 }] }
  const bucketPick = { ...pick, predictionType: 'OVER_RUNS_BUCKET', innings: 1, over: 9, selection: '6-10' }
  post.mockResolvedValue(response({ prediction: bucketPick }))
  const view = render(tree(panel('live')))
  fireEvent.click(await screen.findByRole('button', { name: '6-10' }))
  expect(screen.getByText('Adjacent +3 pts')).toBeTruthy()
  view.rerender(tree(panel('live', 42)))
  await waitFor(() => expect(calls(url)).toHaveLength(2))
  expect(screen.getByRole('button', { name: '6-10' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(submit())
  expect(await screen.findByText('Prediction accepted')).toBeTruthy()
  expect(post).toHaveBeenCalledWith('/matches/' + id + '/predictions',
    { innings: 1, over: 9, bucket: '6-10' }, expect.anything())
  routes[url] = { ...offer(), items: [] }
  routes[history] = page([{ ...bucketPick, actualOutcome: '11+', actualRuns: 12, pointsAwarded: 3, status: 'ADJACENT' }])
  emit('prediction:evaluated', { ...result, predictionType: 'OVER_RUNS_BUCKET', over: 9, status: 'ADJACENT', pointsAwarded: 3 })
  view.rerender(tree(panel('live', 43)))
  expect(await screen.findByText('Adjacent bucket +3 pts')).toBeTruthy()
  expect(await screen.findByText('12 runs')).toBeTruthy()
  expect(screen.getByText('adjacent')).toBeTruthy()
})

it('honors the server clock even when the local date differs', async () => {
  render(tree(panel()))
  expect((await screen.findByRole('timer')).textContent).toMatch(/00:0[67]/)
})

it('locks after a background interval and never extends an existing deadline', () => {
  vi.useFakeTimers()
  const start = Date.now()
  const view = renderHook(({ end }) => useCountdown(end), { initialProps: { end: start + 3000 } })
  view.rerender({ end: start + 60000 })
  act(() => { vi.setSystemTime(start + 4000); document.dispatchEvent(new Event('visibilitychange')) })
  expect(view.result.current.expired).toBe(true)
  view.unmount()
  expect(vi.getTimerCount()).toBe(0)
})

it('prevents a late click on an already expired window', async () => {
  routes[url] = offer(false, -1)
  render(tree(panel()))
  const button = await screen.findByText('Predictions locked') as HTMLButtonElement
  expect(button.disabled).toBe(true)
  expect(post).not.toHaveBeenCalled()
})

it.each(['paused', 'innings_break', 'completed', 'cancelled'] as const)('closes submissions while %s', async status => {
  render(tree(panel(status)))
  await act(async () => {})
  expect(calls(url)).toHaveLength(0)
  expect(screen.queryByText('Submit prediction')).toBeNull()
})

it('does not allow another submission after reloading an existing pick', async () => {
  routes[history] = page([pick])
  render(tree(panel()))
  expect(await screen.findByText('Prediction accepted')).toBeTruthy()
  expect(screen.queryByText('Submit prediction')).toBeNull()
})

it('locks a rejected duplicate and reconciles over REST', async () => {
  post.mockRejectedValueOnce({ isAxiosError: true, response: { status: 409 } })
  render(tree(panel()))
  fireEvent.click(await screen.findByText('India'))
  fireEvent.click(submit())
  await screen.findByText(/already submitted/)
  await waitFor(() => expect(calls(history).length).toBeGreaterThan(1))
  expect(screen.queryByText('Submit prediction')).toBeNull()
})

it('invites guests to sign in without fetching private resources', async () => {
  render(tree(panel(), null))
  expect((await screen.findByText('Sign in to predict')).getAttribute('href')).toBe('/login')
  expect(calls(history)).toHaveLength(0)
  expect(calls(summary)).toHaveLength(0)
})

it('filters, paginates and renders actual outcomes and match names', async () => {
  routes[history] = page([{ ...pick, status: 'CORRECT', actualOutcome: 'india', pointsAwarded: 100 }], 'cursor1')
  render(tree(<MyPredictions />))
  await screen.findByText('Final')
  expect(screen.getByText('+100 pts')).toBeTruthy()
  fireEvent.click(screen.getByText('Next'))
  await waitFor(() => expect(calls(history).at(-1)?.[1]?.params).toMatchObject({ cursor: 'cursor1' }))
  routes[history] = page([{ ...pick, status: 'INCORRECT', actualOutcome: 'aus' }])
  fireEvent.click(screen.getByRole('button', { name: /incorrect/i }))
  await screen.findByText('Australia')
  expect(calls(history).at(-1)?.[1]?.params).toMatchObject({ status: 'INCORRECT', cursor: undefined })
  expect(screen.getByText('+0 pts')).toBeTruthy()
})

it('renders shared global ranks, preserves personal rank and requests the next page', async () => {
  render(tree(<Leaderboard />))
  const table = within(await screen.findByRole('table'))
  expect(table.getAllByText('#2')).toHaveLength(2)
  expect(screen.getByText('Your global rank')).toBeTruthy()
  routes[rankings] = { ...board, items: [{ ...row, rank: 11 }], pagination: { page: 2, hasMore: false } }
  fireEvent.click(screen.getByText('Next'))
  expect(await screen.findByText('#11')).toBeTruthy()
  expect(calls(rankings).at(-1)?.[1]?.params).toEqual({ page: 2, limit: 10 })
})

it('uses match-only points and coalesces only relevant leaderboard signals', async () => {
  const path = rankings + '/matches/' + id
  routes[path] = board
  routes[path + '/me'] = { entry: { ...row, totalPoints: 7 } }
  render(tree(<Leaderboard matchId={id} />))
  await screen.findByText('Your match rank')
  expect(screen.getByText('7')).toBeTruthy()
  expect(calls(rankings)).toHaveLength(0)
  emit('leaderboard:updated', { matchId: 'another' })
  emit('leaderboard:updated', { matchId: id })
  emit('leaderboard:updated', { matchId: id })
  await waitFor(() => expect(calls(path)).toHaveLength(2))
})

it('deduplicates socket grades, refreshes server totals and removes listeners', async () => {
  const view = render(tree(<MyPredictions />))
  await screen.findByText('100')
  routes[summary] = { ...totals, totalPoints: 117 }
  emit('prediction:evaluated', result)
  emit('prediction:points:updated', result)
  emit('prediction:evaluated', result)
  expect(screen.getAllByText(/Correct prediction/)).toHaveLength(1)
  await screen.findByText('117')
  expect(calls(summary)).toHaveLength(2)
  expect(calls(history)).toHaveLength(2)
  view.unmount()
  expect([...listeners.values()].every(set => !set.size)).toBe(true)
})

it('recovers missed results after reconnection', async () => {
  render(tree(<MyPredictions />))
  await screen.findByText('100')
  routes[summary] = { ...totals, totalPoints: 110 }
  emit('disconnect')
  emit('connect')
  await screen.findByText('110')
  expect(calls(history)).toHaveLength(2)
})

it('ignores late private results on account switch and clears data on logout', async () => {
  let resolve!: (data: unknown) => void
  routes[summary] = new Promise(done => { resolve = done })
  const view = render(tree(<MyPredictions />))
  await waitFor(() => expect(calls(summary)).toHaveLength(1))
  routes[summary] = { ...totals, totalPoints: 12 }
  view.rerender(tree(<MyPredictions />, { ...fan, id: 'another' }))
  await screen.findByText('12')
  await act(async () => resolve(totals))
  expect(screen.queryByText('100')).toBeNull()
  view.rerender(tree(<MyPredictions />, null))
  expect(screen.queryByText('12')).toBeNull()
  expect(listeners.get('prediction:evaluated')?.size).toBe(0)
})

it('shows loading, retries network failure and displays empty standings', async () => {
  routes[rankings] = Promise.reject(new Error('offline'))
  render(tree(<Leaderboard />, null))
  expect(screen.getByLabelText('Loading predictions and rankings')).toBeTruthy()
  await screen.findByRole('alert')
  routes[rankings] = { ...board, items: [], totalParticipants: 0, pagination: { hasMore: false } }
  fireEvent.click(screen.getByText('Retry'))
  await screen.findByText(/No predictions yet/)
})

it('reads individual prediction details from the owner route', async () => {
  routes['/predictions/p1'] = { prediction: pick }
  expect(await prediction('p1', new AbortController().signal)).toEqual(pick)
})
