import { useState } from 'react'
import ConnectionStatus from '../components/ConnectionStatus'
import { useLiveMatch } from '../hooks/useLiveMatch'

export default function LiveMatchTestPage() {
  const [id, setId] = useState('')
  const { match, subscriptionStatus, isLoading, error, latestCommentary, syncStatus, refresh } = useLiveMatch(id)
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-5 py-12">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Live match test</h1>
        <ConnectionStatus sync={syncStatus} />
      </header>
      <form onSubmit={event => {
        event.preventDefault()
        setId(String(new FormData(event.currentTarget).get('id')).trim().toLowerCase())
      }}>
        <label htmlFor="match" className="text-sm text-slate-300">Match ID</label>
        <div className="mt-2 flex flex-wrap gap-3">
          <input id="match" name="id" required pattern="[0-9a-fA-F]{24}" title="24 hexadecimal characters"
            className="min-w-0 flex-auto rounded-lg border border-slate-600 bg-navy-900 p-3 font-mono" />
          <button className="rounded-lg bg-accent-400 px-5 py-3 font-semibold text-navy-950">Subscribe</button>
          {id && <button type="button" className="px-2" onClick={() => setId('')}>Leave</button>}
        </div>
      </form>
      <p role="status" className="break-all text-sm text-slate-300">
        Subscription: {subscriptionStatus} {id} {isLoading && ' · Loading…'}
      </p>
      {error && <p role="alert" className="text-red-300">{error}. <button onClick={refresh}>Retry</button></p>}
      {match && <p className="break-all text-sm text-slate-300">Contiguous through {match.lastContiguousSequence}
        {' · '}Version {match.matchVersion} · Last event {match.lastEventId ?? '—'}</p>}
      {match && (
        <section className="space-y-6 rounded-2xl border border-white/10 bg-navy-900 p-6">
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="text-xl font-semibold">{match.title}</h2>
            <span className="text-accent-400 uppercase">{match.status.replace('_', ' ')}</span>
          </div>
          <div aria-live="polite">
            <p className="text-5xl font-bold tabular-nums">
              {match.currentScore ? match.currentScore.runs + '/' + match.currentScore.wickets : '—'}
            </p>
            <p className="mt-2 text-slate-300">
              Innings {match.currentInnings ?? '—'} · {match.currentOvers?.toFixed(1) ?? '—'} overs
              · {match.currentScore?.wickets ?? '—'} wickets
            </p>
          </div>
          {match.result.summary && <p className="text-accent-400">{match.result.summary}</p>}
          <h3 className="text-sm text-slate-400">Recent deliveries</h3>
          <ol className="flex flex-wrap gap-2">
            {match.recentDeliveries.map(ball => (
              <li key={ball.sequenceNumber} title={ball.commentary}
                className={'grid size-10 place-items-center rounded-full font-bold ' +
                  (ball.wicket.isWicket ? 'bg-red-900' : 'bg-navy-800')}>
                {ball.wicket.isWicket ? 'W' : ball.runs.total}
              </li>
            ))}
          </ol>
          <p>{latestCommentary || 'Waiting for commentary'}</p>
          <p className="border-t border-white/10 pt-4 font-mono text-sm text-slate-400">
            Sequence {match.lastEventSequence} · Version {match.matchVersion ?? '—'}
          </p>
        </section>
      )}
    </main>
  )
}
