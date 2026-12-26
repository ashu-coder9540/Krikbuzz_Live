import { useContext, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { Check, Clock3, LockKeyhole, Target } from 'lucide-react'
import { FanContext } from '../../context/fan-context'
import { useCountdown } from '../../hooks/useCountdown'
import { useFanData, fanError } from '../../hooks/useFanData'
import { history, opportunities, submitBucket, submitPrediction } from '../../services/prediction.service'
import type { Team } from '../../types/match.types'
import type { MatchStatus } from '../../types/socket.types'
import type { Opportunity, Prediction } from '../../types/prediction.types'
import { TeamBadge, ErrorState } from '../matches/MatchUI'
import { choiceLabel } from '../../utils/choiceLabel'
import { FanSkeleton, GradeBadge } from './FanUI'

function Result({ pick, teams }: { pick: Prediction; teams: Team[] }) {
  return <div className="mt-4 space-y-2 rounded-xl bg-navy-950/60 p-3 text-sm" role="status">
    <div className="flex items-center justify-between gap-2">
      <span className="caption">{pick.over ? 'Innings ' + pick.innings + ' / Over ' + pick.over : pick.targetSequence ? 'Delivery #' + pick.targetSequence : 'Match winner'}</span>
      <GradeBadge status={pick.status} />
    </div>
    <p>Your pick <strong>{choiceLabel(pick.selection, teams)}</strong></p>
    {pick.actualRuns != null && <p>Over total <strong>{pick.actualRuns} runs</strong></p>}
    {pick.over && pick.status === 'VOID' && <p>Over voided. +{pick.pointsAwarded} pts</p>}
    {pick.actualOutcome && <p>Result <strong>{choiceLabel(pick.actualOutcome, teams)}</strong>
      <span className="ml-2 text-amber-300">+{pick.pointsAwarded} pts</span></p>}
  </div>
}

interface FormProps {
  window: Opportunity
  deadline: number
  teams: Team[]
  submitted?: Prediction
  checking: boolean
  sync: () => void
}

function PickForm({ window: offer, deadline, teams, submitted, checking, sync }: FormProps) {
  const { user, refresh } = useContext(FanContext)
  const location = useLocation()
  const bucket = offer.predictionType === 'OVER_RUNS_BUCKET'
  const clock = useCountdown(deadline, bucket)
  const [choice, choose] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [locked, lock] = useState(false)
  const [accepted, accept] = useState<Prediction>()
  const request = useRef<AbortController | null>(null)
  const winner = offer.predictionType === 'MATCH_WINNER'
  const pick = submitted ?? accepted
  const disabled = !!pick || checking || clock.expired || busy || locked || user?.role !== 'user'
  useEffect(() => () => request.current?.abort(), [])

  async function send() {
    if (request.current || disabled || clock.isClosed() || !offer.allowedSelections.includes(choice)) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setMessage('')
    try {
      const result = bucket ? await submitBucket(offer, choice, controller.signal)
        : await submitPrediction(offer.id, choice, controller.signal)
      if (controller.signal.aborted) return
      accept(result)
      refresh()
    } catch (error) {
      if (controller.signal.aborted) return
      if (isAxiosError(error) && error.response?.status === 409) {
        lock(true)
        setMessage('This prediction is closed or already submitted.')
      } else {
        setMessage(fanError(error) + ' Check your picks before retrying.')
      }
      sync()
    } finally {
      request.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-bold">{bucket ? 'Predict over runs' : winner ? 'Who will win?' : 'Predict the next ball'}</h2>
      <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-xs font-bold text-amber-300">{bucket && 'Exact '}+{offer.rewardPoints} pts</span>
    </div>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
      <span>{bucket ? 'Innings ' + offer.innings + ' / Over ' + offer.over : winner ? 'Closes ' + new Date(offer.closesAt).toLocaleString() :
        'Innings ' + offer.inningsNumber + ' · Delivery #' + offer.targetSequence}</span>
      {bucket ? <span className="text-amber-300"><span>Adjacent +{offer.adjacentPoints} pts</span> / Miss 0</span> : <span role="timer" className={'flex items-center gap-1 font-bold tabular-nums ' +
        (clock.urgent ? 'text-amber-300' : 'text-accent-400')}>
        <Clock3 size={14} aria-hidden />{clock.expired || locked ? 'Locked' : clock.time}
      </span>}
    </div>
    {bucket && <p className="mt-2 text-xs text-slate-300">{locked || clock.expired ? 'Predictions locked' :
      'Choose total runs including extras. Locks before the first attempt.'}</p>}
    <div role="group" aria-label={bucket ? 'Over runs' : 'Prediction choices'}
      className={'mt-4 grid gap-2 ' + (bucket ? 'grid-cols-3' : 'grid-cols-2')}>
      {offer.allowedSelections.map(option => {
        const team = teams.find(t => t._id === option)
        const selected = (pick?.selection ?? choice) === option
        return <button key={option} disabled={disabled} aria-pressed={selected}
          className="report-choice relative flex min-w-0 flex-col items-center justify-center gap-2 py-2 disabled:cursor-default"
          onClick={() => choose(option)}>
          {team && <TeamBadge team={team} />}
          {choiceLabel(option, teams)}
          {selected && <Check aria-hidden size={13} className="absolute right-1 top-1" />}
        </button>
      })}
    </div>
    {pick ? <>
      <p role="status" className="mt-4 text-sm font-bold text-accent-400">Prediction accepted</p>
      <Result pick={pick} teams={teams} />
    </> : !user ? <Link state={{ from: location }} to="/login" className="fan-action">Sign in to predict</Link> :
      user.role !== 'user' ? <p className="mt-4 text-sm text-slate-300">Only fan accounts can predict.</p> :
      <button onClick={send} disabled={disabled || !choice} className="fan-action">
        {busy ? 'Submitting…' : clock.expired || locked ? 'Predictions locked' : checking ? 'Checking your picks…' : 'Submit prediction'}
      </button>}
    {message && !pick && <p role="alert" className="mt-3 text-sm text-amber-300">{message}</p>}
  </>
}

const unavailable: Record<MatchStatus, string> = {
  scheduled: 'Winner predictions are locked.',
  live: 'Waiting for the next prediction window.',
  paused: 'Predictions are locked while play is paused.',
  innings_break: 'Predictions resume with the next innings.',
  completed: 'Match complete. Predictions are closed.',
  cancelled: 'Match cancelled. Predictions are closed.',
}

export function PredictionPanel({ matchId, teams, status, sequence }: {
  matchId: string; teams: Team[]; status: MatchStatus; sequence: number
}) {
  const { user, revision, recovery } = useContext(FanContext)
  const active = status === 'live' || status === 'scheduled'
  const current = useFanData(active ? [matchId, status].join(':') : null,
    signal => opportunities(matchId, signal), recovery + ':' + sequence)
  const recent = useFanData(user ? user.id + matchId : null,
    signal => history(signal, { matchId, limit: 5 }), revision)
  const retry = current.retry
  useEffect(() => {
    if (!active || (current.data === undefined && !current.error)) return
    const interval = window.setInterval(() => {
      if (!document.hidden && (current.error || !current.data?.length || current.data.some(item => item.deadline <= Date.now()) || status === 'scheduled')) retry()
    }, status === 'scheduled' ? 30000 : 6000)
    return () => window.clearInterval(interval)
  }, [active, retry, status, current.data, current.error])
  const offers = (current.data ?? []).filter(({ window: offer }) => status === 'scheduled'
    ? offer.predictionType === 'MATCH_WINNER'
    : status === 'live' && (offer.predictionType === 'OVER_RUNS_BUCKET' ||
      (offer.predictionType === 'NEXT_BALL' && (offer.targetSequence ?? 0) > sequence)))
  const previous = recent.data?.items.filter(p => !offers.some(o => o.window.id === p.opportunityId)) ?? []
  const latest = previous[0]
  const grade = previous.find(p => p.over && p.status !== 'PENDING')
  return <section id="predictions" tabIndex={-1} aria-label="Predictions" className="report border-accent-400/20 p-4 sm:p-5">
    <div className="mb-4 flex items-center justify-between gap-2">
      <span className="caption flex items-center gap-2 text-accent-400"><Target size={16} /> Predictions</span>
      {user && <Link to="/my-predictions" className="text-xs font-semibold text-slate-300 hover:text-white">My picks →</Link>}
    </div>
    {current.error && <ErrorState message={current.error} retry={retry} />}
    {recent.error && <ErrorState message={recent.error} retry={recent.retry} />}
    {offers.length ? offers.map(({ window: offer, deadline }) =>
      <div key={offer.id + ':' + user?.id} className="mb-4 last:mb-0">
        <PickForm window={offer} deadline={deadline} teams={teams}
          submitted={recent.data?.items.find(p => p.opportunityId === offer.id)}
          checking={!!current.error || !!user && (!recent.data || !!recent.error)}
          sync={() => { retry(); recent.retry() }} />
      </div>) :
      active && current.data === undefined ? !current.error && <FanSkeleton /> :
      <p className="flex items-start gap-2 text-sm text-slate-300"><LockKeyhole className="shrink-0" size={16} />{unavailable[status]}</p>}
    {latest?.over && latest.status === 'PENDING' &&
      <p className="mt-3 text-xs text-slate-300">Prediction locked. Waiting for over completion.</p>}
    {latest && <Result pick={latest} teams={teams} />}
    {grade && grade !== latest && <Result pick={grade} teams={teams} />}
  </section>
}
