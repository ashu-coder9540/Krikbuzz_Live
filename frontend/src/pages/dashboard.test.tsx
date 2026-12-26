// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from '../services/api'
import { snapshot, applyEvent } from '../utils/liveMatchReducer'
import type { Match } from '../types/match.types'
import type { MatchStatus } from '../types/socket.types'
import { RecentDeliveries } from '../components/matches/RecentDeliveries'
import { TeamBadge } from '../components/matches/MatchUI'
import HomePage from './HomePage'
import { AuthProvider } from '../context/AuthContext'
import { tokenStorage } from '../utils/tokenStorage'
import App from '../App'
import MatchDetailsPage from './MatchDetailsPage'

const state = vi.hoisted(() => ({ status: 'connected', rooms: new Set<string>(),
  socket: { on: vi.fn(), off: vi.fn() } }))
vi.mock('../hooks/useSocket', () => ({ useSocket: () => ({ status: state.status, socket: state.socket }) }))
vi.mock('../hooks/useLiveMatch', () => ({
  useLiveMatch: (id: string | null) => {
    if (id) state.rooms.add(id)
    return { subscriptionStatus: 'subscribed', match: null }
  },
}))
const get = vi.spyOn(api, 'get')
const id = 'a'.repeat(24)
function fixture(status: MatchStatus = 'live'): Match {
  return {
    _id: id, __v: 1, title: 'Series opener', format: 'T20', venue: 'Test Ground',
    scheduledAt: '2026-12-24T12:00:00Z', status, lastEventSequence: 1,
    teamA: { _id: 'a', name: 'India', shortName: 'IND' },
    teamB: { _id: 'b', name: 'England', shortName: 'ENG' },
    teamAPlayingXI: [], teamBPlayingXI: [],
    currentInnings: status === 'live' || status === 'paused' ? 1 : null,
    innings: status === 'scheduled' ? [] : [{ battingTeam: 'a', bowlingTeam: 'b', runs: 15,
      wickets: 1, legalBalls: 8, inningsNumber: 1, target: null }],
    result: { type: null, winnerTeamId: null, summary: status === 'completed' ? 'India won' : '' },
  }
}
const listing = (items: Match[]) => ({ data: { data: {
  items, pagination: { total: items.length, totalPages: 1, page: 1, limit: 9 },
} } })
function open(path = '/') {
  render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/" element={<AuthProvider><HomePage /></AuthProvider>} />
    <Route path="/matches/:matchId" element={<MatchDetailsPage />} />
  </Routes></MemoryRouter>)
}
beforeEach(() => {
  state.status = 'connected'
  state.rooms.clear()
  get.mockReset()
  get.mockResolvedValue(listing([fixture()]))
})
afterEach(cleanup)

it('welcomes a fan at home after login and session restoration, then clears the greeting on logout', async () => {
  const user = { id, name: 'Asha Rao', role: 'user', email: 'asha@example.test' }
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { token: 'test-session', user } })
  const visit = (path: string) => render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>)
  try {
    const login = visit('/login')
    const submit = await screen.findByRole('button', { name: 'Sign in' })
    fireEvent.change(login.container.querySelector('[name=email]')!, { target: { value: user.email } })
    fireEvent.change(login.container.querySelector('[name=password]')!, { target: { value: 'test-only' } })
    fireEvent.click(submit)
    await screen.findByText(/Welcome, Asha Rao!/)
    expect(tokenStorage.get()).toBe('test-session')
    login.unmount()

    get.mockImplementation(async url => url === '/auth/me' ? { data: { data: { user } } } : listing([]))
    visit('/profile')
    await screen.findByText(/Welcome, Asha Rao!/)
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }))
    expect(screen.queryByText(/Profile/)).toBeNull()
    fireEvent.click(screen.getAllByRole('link', { name: 'Matches' })[1])
    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toBeTruthy()
    expect(screen.queryByText(/Welcome,/)).toBeNull()
    const logo = screen.getByRole('link', { name: 'Krikbuzz Live Home' })
    expect(logo.textContent).toBe('Krikbuzz Live')
    expect(logo.querySelector('img')?.getAttribute('src')).toBe('/cricket.svg')
    fireEvent.click(logo)
    await screen.findByText(/Welcome, Asha Rao!/)
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))
    expect(screen.queryByText(/Welcome,/)).toBeNull()
    expect(tokenStorage.get()).toBeNull()
  } finally {
    post.mockRestore()
    tokenStorage.clear()
  }
})

it.each(['user', 'admin'])('keeps the admin route restricted when restoring a %s session', async role => {
  const user = { id, role, name: 'Test account' }
  tokenStorage.set('test-session')
  try {
    get.mockImplementation(async url => url === '/auth/me' ? { data: { data: { user } } } : listing([]))
    render(<MemoryRouter initialEntries={['/admin']}><AuthProvider><App /></AuthProvider></MemoryRouter>)
    await screen.findByRole('heading', { name: role === 'admin' ? 'Admin access verified' : 'Match centre' })
    expect(!!screen.queryByRole('link', { name: 'Admin' })).toBe(role === 'admin')
  } finally {
    tokenStorage.clear()
  }
})

it('opens the stable demo and switches rooms on rollover', async () => {
  const match = { ...fixture(), publicId: 'demo' as const, demoCycle: 1 }
  get.mockResolvedValue(listing([match]))
  open()
  const watch = await screen.findByText('Watch Live')
  expect(watch.closest('a')?.getAttribute('href')).toBe('/matches/demo')
  get.mockResolvedValue({ data: { data: { match } } })
  fireEvent.click(watch)
  await screen.findByText(/Simulated cricket .* Cycle 1/)
  const next = 'b'.repeat(24)
  get.mockResolvedValue({ data: { data: { match: { ...match, _id: next, demoCycle: 2 } } } })
  const notify = state.socket.on.mock.calls.filter(([name]) => name === 'demo:cycle').at(-1)![1]
  await act(async () => { notify() })
  await screen.findByText(/Simulated cricket .* Cycle 2/)
  expect(state.rooms.has(next)).toBe(true)
})

it('shows the list and opens match details', async () => {
  open()
  expect(screen.getByText('Loading match data')).toBeTruthy()
  expect(await screen.findByText('15/1')).toBeTruthy()
  expect(screen.getByText('1.2 ov')).toBeTruthy()
  get.mockResolvedValueOnce({ data: { data: { match: fixture() } } })
  fireEvent.click(screen.getByText('View match'))
  expect(await screen.findByText('Match information')).toBeTruthy()
  expect(screen.getByText('Batting')).toBeTruthy()
  expect(screen.getByText('Bowling')).toBeTruthy()
})

it.each([['Upcoming', 'scheduled'], ['Live', 'live'], ['Completed', 'completed']])(
  'uses the server filter for %s', async (name, status) => {
    open()
    await screen.findByText('Series opener')
    fireEvent.click(screen.getByRole('button', { name }))
    await waitFor(() => expect(get).toHaveBeenLastCalledWith('/matches', expect.objectContaining({
      params: expect.objectContaining({ status, page: 1, limit: 9 }),
    })))
  },
)

it('renders scheduled, paused, cancelled and completed states distinctly', async () => {
  get.mockResolvedValue(listing((['scheduled','paused','cancelled','completed'] as const)
    .map((s, i) => ({ ...fixture(s), _id: String(i) }))))
  open()
  expect(await screen.findByText('Scheduled start')).toBeTruthy()
  expect(screen.getByText('Play paused')).toBeTruthy()
  expect(screen.getByText('Match cancelled')).toBeTruthy()
  expect(screen.getByText('India won')).toBeTruthy()
})

it('limits subscriptions to six unique matches including the feature', async () => {
  get.mockResolvedValue(listing(Array.from({ length: 9 }, (_, i) => ({ ...fixture(), _id: String(i) }))))
  open()
  await screen.findByText('9 matches')
  expect(state.rooms.size).toBe(6)
})

it('recovers from a failed list request to an empty state', async () => {
  get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(listing([]))
  open()
  fireEvent.click(await screen.findByText('Retry'))
  expect(await screen.findByText('No matches yet')).toBeTruthy()
})

it('rejects malformed IDs before fetching', () => {
  open('/matches/not-valid')
  expect(screen.getByText('Invalid match ID')).toBeTruthy()
  expect(get).not.toHaveBeenCalled()
})

it('distinguishes missing matches', async () => {
  get.mockRejectedValueOnce({ isAxiosError: true, response: { status: 404 } })
  open('/matches/' + id)
  expect(await screen.findByText('Match not found')).toBeTruthy()
})

it('displays the winning team name instead of the simulator ID in match info', async () => {
  const match = fixture('completed')
  match.teamB._id = 'b'.repeat(24)
  match.result = { type: 'win', winnerTeamId: match.teamB._id, summary: match.teamB._id + ' won by 3 wickets' }
  get.mockResolvedValueOnce({ data: { data: { match } } })
  open('/matches/' + id + '?tab=info')
  await screen.findByText('Match information')
  expect(screen.getAllByText('England won by 3 wickets').length).toBeGreaterThan(0)
  expect(screen.queryByText(match.result.summary)).toBeNull()
})

it('warns about stale scores while disconnected', async () => {
  state.status = 'disconnected'
  open()
  expect(await screen.findByText(/Last known score/)).toBeTruthy()
})

it('falls back to team initials if a logo fails', () => {
  const { container } = render(<TeamBadge team={{ ...fixture().teamA, logoUrl: '/missing.png' }} />)
  fireEvent.error(container.querySelector('img')!)
  expect(screen.getByText('IND')).toBeTruthy()
})

it('retains authoritative chase rates and player IDs', () => {
  const initial = snapshot({
    matchId: id, title: '', status: 'live', currentInnings: 2, currentScore: null,
    currentOvers: null, currentRunRate: null, requiredRunRate: null, runsRequired: null,
    remainingLegalBalls: null, target: null, currentStriker: null, nonStriker: null, currentBowler: null,
    recentDeliveries: [], matchVersion: 1, lastEventSequence: 0, result: { type: null, winner: null, summary: '' },
  }, null)
  const updated = applyEvent(initial, { type: 'match:score:update', payload: {
    matchId: id, matchVersion: 2, sequenceNumber: 1, inningsNumber: 2, status: 'live',
    strikerId: 'player', nonStrikerId: null, currentBowlerId: null, timestamp: '',
    score: { runs: 2, wickets: 0, legalBalls: 1, overs: 0.1, target: 88, currentRunRate: 12,
      requiredRunRate: 4.34, runsRequired: 86, remainingLegalBalls: 119 },
  } })
  expect(updated).toMatchObject({ currentStriker: { id: 'player' }, runsRequired: 86, requiredRunRate: 4.34 })
})

it('renders bounded chronological extras and wicket labels', () => {
  const recentDeliveries = Array.from({ length: 8 }, (_, i) => ({
    sequenceNumber: i + 1, inningsNumber: 1 as const, commentary: '', deliveryNotation: '0.' + i,
    wicket: { isWicket: i === 7 }, runs: { total: 1, offBat: 0, extras: { wides: +(i === 5), noBalls: +(i === 6) } },
  }))
  render(<RecentDeliveries match={{ matchId: id, recentDeliveries }} />)
  const items = screen.getAllByRole('listitem')
  expect(items).toHaveLength(6)
  expect(items[3]?.textContent).toContain('Wide')
  expect(items[4]?.textContent).toContain('No ball')
  expect(items[5]?.textContent).toContain('Wicket')
})
