import { useEffect, useRef, useState } from 'react'
import { useMatch, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react'
import { useMatches } from '../hooks/useMatches'
import { active } from '../utils/matchPresentation'
import { filters, type Filter } from '../types/match.types'
import { ErrorState, SimulationBar, Skeleton } from '../components/matches/MatchUI'
import { MatchCard } from '../components/matches/MatchCard'

const options = Object.keys(filters) as Filter[]
const budget = 6

function Results({ filter, page, go }: { filter: Filter; page: number; go: (n: number) => void }) {
  const { data, error, retry } = useMatches(filter, page)
  const grid = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState<string[]>([])
  const featured = data?.featured
  const items = data?.items.filter(item => item._id !== featured?._id) ?? []
  const ids = items.filter(item => active(item.status)).map(item => item._id).join(',')
  useEffect(() => {
    if (!ids || !grid.current || !window.IntersectionObserver) return
    const observer = new IntersectionObserver(entries => {
      setVisible(previous => {
        const next = new Set(previous)
        for (const entry of entries) {
          const id = entry.target.getAttribute('data-match')!
          if (entry.isIntersecting) next.add(id)
          else next.delete(id)
        }
        return [...next].filter(id => ids.split(',').includes(id))
      })
    })
    grid.current.querySelectorAll('[data-match]').forEach(el => observer.observe(el))
    return () => observer.disconnect()
  }, [ids])

  const subscribed = items.filter(item => active(item.status) &&
    (!window.IntersectionObserver || visible.includes(item._id)))
    .sort((a,b) => Number(b.status === 'live') - Number(a.status === 'live'))
    .slice(0, budget - Number(!!featured)).map(item => item._id)

  return <section aria-label="Matches" className="space-y-5">
    {error && <ErrorState message={error} retry={retry} />}
    {!data && !error && <Skeleton />}
    {data && <>
      <div className="flex justify-between text-sm text-slate-400">
        <span>{data.pagination.total} {data.pagination.total === 1 ? 'match' : 'matches'}</span>
        {data.pagination.totalPages > 1 && <span>Page {page} of {data.pagination.totalPages}</span>}
      </div>
      {featured && <MatchCard item={featured} featured subscribe stale={!!error} />}
      <div className="match-grid" ref={grid}>
        {items.map(item => <MatchCard key={item._id} item={item} subscribe={subscribed.includes(item._id)} stale={!!error} />)}
      </div>
      {!data.items.length && <div className="rounded-2xl border border-dashed border-white/15 bg-navy-900 py-16 text-center">
        <CalendarDays aria-hidden className="mx-auto mb-4 text-accent-400" />
        <h2 className="text-xl font-bold">{filter === 'All' ? 'No matches yet' : 'No ' + filter.toLowerCase() + ' matches'}</h2>
        <p className="mt-2 text-sm text-slate-400">This list updates automatically.</p>
        <button className="mt-3 min-h-11 px-4 font-semibold text-accent-400" onClick={retry}>Refresh matches</button>
      </div>}
      {(page > 1 || data.pagination.totalPages > 1) && <nav aria-label="Pages" className="flex justify-center gap-6">
        <button className="flex min-h-11 items-center gap-2 disabled:opacity-40" disabled={page === 1} onClick={() => go(page - 1)}><ChevronLeft /> Previous</button>
        <button className="flex min-h-11 items-center gap-2 disabled:opacity-40" disabled={page >= data.pagination.totalPages} onClick={() => go(page + 1)}>Next <ChevronRight /></button>
      </nav>}
    </>}
  </section>
}

export default function HomePage() {
  const { user } = useAuth()
  const isHome = useMatch('/')
  const [params, setParams] = useSearchParams()
  const filter = options.find(value => value === params.get('filter')) ?? 'All'
  const requested = Number(params.get('page'))
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1
  return <main className="match-shell">
    <SimulationBar />
    <div className="flex flex-wrap items-center justify-between gap-5">
      <div className="min-w-0">
        {isHome && user && (
          <p className="mb-1 text-base font-semibold text-accent-400 [overflow-wrap:anywhere] sm:text-lg">
            Welcome, {user.name}! <span aria-hidden="true">👋</span>
          </p>
        )}
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Match centre</h1>
      </div>
      <div role="group" aria-label="Filter matches" className="flex max-w-full flex-wrap rounded-xl border border-white/10 bg-navy-900 p-1">
        {options.map(option => <button key={option} aria-pressed={option === filter}
          className="min-h-11 rounded-lg px-2 text-xs font-semibold text-slate-300 hover:text-white aria-pressed:bg-accent-400 aria-pressed:text-navy-950 sm:px-5 sm:text-sm"
          onClick={() => setParams({ filter: option })}>{option}</button>)}
      </div>
    </div>
    <Results key={filter + page} filter={filter} page={page} go={n => setParams({ filter, page: String(n) })} />
  </main>
}
