// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ScorecardPanel } from '../components/scorecard/ScorecardPanel'
import type { Delivery, InningsCard, Statistics } from '../types/scorecard.types'
import { matchesFilter, mergeDeliveries, outcome } from '../utils/deliveries'
import { useMatchReport } from '../hooks/useMatchReport'
import { api } from '../services/api'
import { useCommentary } from '../hooks/useCommentary'

const batter = { id: '1', name: 'Batter' }
const bowler = { id: '2', name: 'Opening bowler' }
const row = { player: batter, battingPosition: 1, runs: 31, ballsFaced: 22, fours: 4,
  sixes: 1, strikeRate: 140.91, dismissal: null, status: 'batting', isCurrentStriker: true } as const
const card: InningsCard = {
  inningsNumber: 1, battingTeam: { id: 'A', name: 'India' }, bowlingTeam: { id: 'B', name: 'England' },
  totalRuns: 35, totalWickets: 1, legalBalls: 24, overs: 4,
  extras: { wides: 1, noBalls: 0, byes: 1, legByes: 0, total: 2 },
  status: 'in_progress', target: null,
  batting: [row, { ...row, player: { id: '3', name: 'Next player' }, isCurrentStriker: false, status: 'yet_to_bat' },
    { ...row, player: { id: '4', name: 'Opener' }, isCurrentStriker: false, status: 'dismissed',
      dismissal: { type: 'bowled', bowler }, strikeRate: 100 }],
  bowling: [{ player: bowler, overs: 3.2, runsConceded: 26, maidens: 0, wickets: 1,
    wides: 1, noBalls: 0, economy: 7.8, isCurrentBowler: true }],
}
const delivery = (sequenceNumber: number, runs = 1): Delivery => ({
  inningsNumber: sequenceNumber > 45 ? 2 : 1, sequenceNumber, commentary: 'Four or six?',
  deliveryNotation: '1.1', runs: { total: runs, offBat: runs, extras: { wides: 0, noBalls: 0 } },
  wicket: { isWicket: false },
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers() })

it('shows server figures, ongoing players, dismissals and players waiting to bat', () => {
  render(<ScorecardPanel card={card} />)
  for (const text of ['140.91', '3.2', '7.80', 'Current bowler', 'Not out · On strike',
    'bowled · b Opening bowler', 'Next player', 'Yet to bat', '35/1 · 4.0 overs']) {
    expect(screen.getByText(text)).toBeTruthy()
  }
})

it('distinguishes completed innings from players waiting to bat', () => {
  render(<ScorecardPanel card={{ ...card, status: 'completed' }} />)
  expect(screen.getByText('Did not bat')).toBeTruthy()
})

it.each([0, 1, 2, 3, 4, 6])('filters structured runs for %i', n => {
  expect(matchesFilter(delivery(1, n), 'Boundaries')).toBe(n === 4 || n === 6)
  expect(outcome(delivery(1, n))[0]).toBe(n === 0 ? '•' : String(n))
})

it('distinguishes illegal balls, wickets and boundary runs', () => {
  const wide = delivery(1, 0)
  wide.runs.extras.wides = wide.runs.total = 1
  expect(outcome(wide)[0]).toBe('Wd')
  const nb = delivery(2, 4)
  nb.runs.extras.noBalls = 1
  nb.runs.total = 5
  expect(outcome(nb)[0]).toBe('Nb5')
  expect(matchesFilter(nb, 'Extras')).toBe(true)
  expect(matchesFilter(nb, 'Boundaries')).toBe(true)
  const wicket = delivery(3, 0)
  wicket.wicket.isWicket = true
  expect(matchesFilter(wicket, 'Wickets')).toBe(true)
  expect(outcome(wicket)[0]).toBe('W')
})

it('merges duplicate live and REST deliveries, preserving names and excluding another innings', () => {
  const rows = mergeDeliveries([{ ...delivery(2), batter }], [
    { ...delivery(2), eventId: 'e2' }, delivery(1), delivery(46),
  ], 1)
  expect(rows.map(b => b.sequenceNumber)).toEqual([2, 1])
  expect(rows[0]).toMatchObject({ eventId: 'e2', batter })
})

it('pages both ways across the first innings without leaking the second innings', async () => {
  const all = Array.from({ length: 60 }, (_, i) => delivery(i + 1))
  vi.spyOn(api, 'get').mockImplementation(async (_, options) => {
    const { afterSequence, inningsNumber, limit } = options!.params as Record<string, number>
    return { data: { data: { items: all.filter(b => b.sequenceNumber > afterSequence &&
      b.inningsNumber === inningsNumber).slice(0, limit) } } }
  })
  const { result } = renderHook(() => useCommentary('a', 1, 60, true, []))
  await waitFor(() => expect(result.current.rows[0]?.sequenceNumber).toBe(45))
  act(() => result.current.older!())
  await waitFor(() => expect(result.current.rows[0]?.sequenceNumber).toBe(25))
  act(() => result.current.older!())
  await waitFor(() => expect(result.current.rows).toHaveLength(5))
  expect(result.current.older).toBeNull()
  act(() => result.current.newer!())
  await waitFor(() => expect(result.current.rows[0]?.sequenceNumber).toBe(25))
})

it('coalesces rapid changes and discards a superseded response', async () => {
  vi.useFakeTimers()
  let finish!: (report: Statistics) => void
  const load = vi.fn(() => new Promise<Statistics>(resolve => { finish = resolve }))
  const { result, rerender } = renderHook((n: number) => useMatchReport('id', true, n, String(n), load), { initialProps: 1 })
  await act(() => vi.advanceTimersByTimeAsync(130))
  rerender(2)
  rerender(3)
  await act(async () => finish({ matchId: 'id', matchVersion: 1, lastEventSequence: 1, innings: [] }))
  expect(result.current.data).toBeUndefined()
  await act(() => vi.advanceTimersByTimeAsync(155))
  expect(load).toHaveBeenCalledTimes(2)
  await act(async () => finish({ matchId: 'id', matchVersion: 1, lastEventSequence: 3, innings: [] }))
  expect(result.current.data?.lastEventSequence).toBe(3)
})

it('rejects an older statistics snapshot and allows retry', async () => {
  const load = vi.fn().mockResolvedValueOnce({ matchId: 'id', matchVersion: 1, lastEventSequence: 1 })
    .mockResolvedValueOnce({ matchId: 'id', matchVersion: 1, lastEventSequence: 2 })
  const { result } = renderHook(() => useMatchReport('id', true, 2, '2', load))
  await waitFor(() => expect(result.current.error).toBeTruthy())
  act(() => result.current.retry())
  await waitFor(() => expect(result.current.data).toBeTruthy())
})
