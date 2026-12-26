import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchScorecard, fetchStatistics } from '../../services/match.service'
import type { Match } from '../../types/match.types'
import type { Innings } from '../../types/scorecard.types'
import { numberText, type Presentation } from '../../utils/matchPresentation'
import { useMatchReport } from '../../hooks/useMatchReport'
import { ErrorState, Skeleton } from './MatchUI'
import { MatchInfo } from './MatchInfo'
import { ScorecardPanel } from '../scorecard/ScorecardPanel'
import { MatchStatistics } from '../scorecard/MatchStatistics'
import { Leaderboard } from '../predictions/Leaderboard'
import { AskPanel, ChatPanel, Highlights } from './FanPanels'
import { CommentaryFeed } from '../commentary/CommentaryFeed'

const tabs = { live: 'Live', scorecard: 'Scorecard', commentary: 'Commentary', statistics: 'Statistics', info: 'Match Info', leaderboard: 'Rankings', chat: 'Fan chat', ask: 'Ask the Match' }
const keys = Object.keys(tabs) as (keyof typeof tabs)[]
const inningsNumbers = [1, 2] as const

export function MatchTabs({ item, game, children }: { item: Match; game: Presentation; children: ReactNode }) {
  const [params, setParams] = useSearchParams()
  const tab = keys.find(k => k === params.get('tab')) ?? 'live'
  const [choice, select] = useState<Innings>()
  const { live, current, status } = game
  const sequence = live?.lastEventSequence ?? item.lastEventSequence
  const second = current === 2 || (item.innings.length === 2 && status !== 'innings_break' &&
    (status === 'completed' || !!item.innings[1]?.legalBalls || !!item.innings[1]?.runs))
  const selected = choice ?? (second ? 2 : 1)
  const started = status !== 'scheduled' && (selected === 2 ? second : item.innings.length > 0)
  const report = tab === 'scorecard' || tab === 'statistics' || tab === 'commentary'
  const version = live?.matchVersion ?? item.__v
  const cached = live?.recoveredScorecard
  const currentCard = cached?.matchVersion === version && cached.lastEventSequence === sequence
  const revision = [sequence, version, status, live?.recoveryRevision].join(':')
  const scores = useMatchReport(item._id, started && !currentCard && tab === 'scorecard', sequence, revision, fetchScorecard, version)
  const stats = useMatchReport(item._id, started && tab === 'statistics', sequence, revision, fetchStatistics, version)
  // Keep the latest verified figures visible while the next revision loads.
  const data = cached && (!scores.data || cached.matchVersion >= scores.data.matchVersion) ? cached : scores.data
  const card = data?.innings.find(row => row.inningsNumber === selected)
  const figures = stats.data?.innings.find(row => row.inningsNumber === selected)
  const resource = tab === 'scorecard' ? {
    ...scores, data, error: currentCard ? undefined : scores.error, refreshing: !currentCard && scores.refreshing,
  } : stats
  function navigate(key: keyof typeof tabs) {
    const next = new URLSearchParams(params)
    if (key === 'live') next.delete('tab')
    else next.set('tab', key)
    setParams(next, { preventScrollReset: true })
  }
  return <>
    {tab !== 'live' && <div className="flex flex-wrap gap-x-8 gap-y-3 text-lg font-semibold tabular-nums">
      {game.teams.map(team => {
        const line = game.scoreFor(team._id)
        return <span key={team._id}><span className="mr-2 text-sm text-slate-400">{team.shortName}</span>
          {line ? numberText(line.runs) + '/' + numberText(line.wickets) + ' (' + line.overs + ')' : '—'}
        </span>
      })}
      {game.result && <p className="text-base text-accent-400">{game.result}</p>}
    </div>}
    <div role="tablist" aria-label="Match sections" className="grid grid-cols-3 gap-x-2 border-b border-white/10 sm:flex sm:flex-wrap sm:gap-x-6">
      {keys.map((key, i) => <button key={key} id={'tab-' + key} role="tab"
        aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} aria-controls="match-panel"
        className="min-h-12 border-b-2 border-transparent text-xs font-semibold text-slate-400 hover:text-white aria-selected:border-accent-400 aria-selected:text-accent-400 sm:text-sm"
        onClick={() => navigate(key)}
        onKeyDown={event => {
          const indices: Record<string, number> = {
            ArrowRight: (i + 1) % keys.length, ArrowLeft: (i + keys.length - 1) % keys.length,
            Home: 0, End: keys.length - 1,
          }
          const target = keys[indices[event.key]]
          if (!target) return
          event.preventDefault()
          document.getElementById('tab-' + target)?.focus()
          navigate(target)
        }}>{tabs[key]}</button>)}
    </div>
    <div role="tabpanel" tabIndex={0} aria-labelledby={'tab-' + tab} id="match-panel" className="min-w-0 space-y-5">
      {tab === 'live' && children}
      {tab === 'ask' && <AskPanel key={item._id} id={item._id} />}
      {tab === 'chat' && <ChatPanel key={item._id} id={item._id} />}
      {tab === 'leaderboard' && <Leaderboard key={item._id} matchId={item._id} />}
      {tab === 'info' && <MatchInfo item={item} game={game} />}
      {report && <>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Select innings">
          {inningsNumbers.map(n => {
            const line = item.innings.find(row => row.inningsNumber === n)
            const teamId = line?.battingTeam ?? (n === 2 ? item.innings[0]?.bowlingTeam : undefined)
            const team = game.teams.find(t => t._id === teamId)
            return <button key={n} className="report-choice" aria-pressed={selected === n} onClick={() => select(n)}>
              {team && team.name + ' · '}{n === 1 ? '1st' : '2nd'} innings
            </button>
          })}
        </div>
        {!started ? <p className="report p-6 text-slate-300">
          {status === 'completed' || status === 'cancelled' ? 'No innings recorded.' : 'This innings has not started yet.'}
        </p> : tab === 'commentary' ?
          <CommentaryFeed key={selected} item={item} innings={selected} sequence={sequence}
            secondStarted={second} recent={live?.history ?? []} /> : <>
          {resource.error && <ErrorState message={resource.error} retry={resource.retry} />}
          {!resource.data && !resource.error && <Skeleton detail />}
          {resource.data && <div className="caption h-4" role="status">
            {resource.refreshing ? 'Updating figures…' : 'Innings ' + selected + ' · ' + tabs[tab]}
          </div>}
          {tab === 'scorecard' && card?.status === 'completed' &&
            <Highlights key={item._id + selected} id={item._id} innings={selected} />}
          {tab === 'scorecard' && card && <ScorecardPanel card={card} />}
          {tab === 'statistics' && figures && <MatchStatistics stats={figures} />}
          {resource.data && !(tab === 'scorecard' ? card : figures) && <p>No figures available for this innings.</p>}
        </>}
      </>}
    </div>
  </>
}
