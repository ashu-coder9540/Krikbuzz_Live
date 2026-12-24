import type { InningsCard } from '../../types/scorecard.types'
import { numberText } from '../../utils/matchPresentation'

function dismissal(row: InningsCard['batting'][number]) {
  if (row.status !== 'dismissed') return row.isCurrentStriker ? 'Not out · On strike' : 'Not out'
  const type = row.dismissal?.type?.replaceAll('_', ' ') || 'Dismissed'
  return type + (row.dismissal?.bowler ? ' · b ' + row.dismissal.bowler.name : '')
}

export function BattingScorecard({ card }: { card: InningsCard }) {
  const waiting = card.batting.filter(row => row.status === 'yet_to_bat')
  const extras = card.extras
  return <section className="report">
    <div className="report-heading">
      <h2>{card.battingTeam.name} batting</h2>
      <span className="text-accent-400">{card.totalRuns}/{card.totalWickets} <small>({numberText(card.overs, 1)} ov)</small></span>
    </div>
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Batting figures">
      <table>
        <caption className="sr-only">{card.battingTeam.name} batting scorecard</caption>
        <thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
        <tbody>
          {card.batting.filter(row => row.status !== 'yet_to_bat').map(row =>
            <tr key={row.player.id} className={row.isCurrentStriker ? 'current' : ''}>
              <th scope="row">{row.player.name}{row.isCurrentStriker && ' *'}
                <span className="mt-1 block text-xs font-normal capitalize text-slate-400">{dismissal(row)}</span>
              </th>
              <td className="font-bold">{row.runs}</td><td>{row.ballsFaced}</td><td>{row.fours}</td>
              <td>{row.sixes}</td><td>{numberText(row.strikeRate, 2)}</td>
            </tr>)}
        </tbody>
      </table>
    </div>
    <div className="space-y-4 border-t border-white/10 p-4 text-sm sm:p-5">
      <div className="flex flex-wrap justify-between gap-2">
        <span>Extras</span><span>{extras.total} <span className="text-slate-400">(b {extras.byes}, lb {extras.legByes}, wd {extras.wides}, nb {extras.noBalls})</span></span>
      </div>
      <div className="flex justify-between font-bold"><span>Total</span>
        <span>{card.totalRuns}/{card.totalWickets} · {numberText(card.overs, 1)} overs</span>
      </div>
      {!!waiting.length && <div className="border-t border-white/10 pt-4">
        <p className="caption">{card.status === 'completed' || card.status === 'cancelled' ? 'Did not bat' : 'Yet to bat'}</p>
        <p className="mt-2 leading-6 text-slate-300">{waiting.map(row => row.player.name).join(' · ')}</p>
      </div>}
    </div>
  </section>
}

export function BowlingScorecard({ card }: { card: InningsCard }) {
  return <section className="report">
    <h2 className="report-heading">{card.bowlingTeam.name} bowling</h2>
    {card.bowling.length ? <div className="table-scroll" tabIndex={0} role="region" aria-label="Bowling figures">
      <table>
        <caption className="sr-only">{card.bowlingTeam.name} bowling scorecard</caption>
        <thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th><th>WD</th><th>NB</th></tr></thead>
        <tbody>{card.bowling.map(row =>
          <tr key={row.player.id} className={row.isCurrentBowler ? 'current' : ''}>
            <th scope="row">{row.player.name}{row.isCurrentBowler && <span className="block text-xs">Current bowler</span>}</th>
            <td>{numberText(row.overs, 1)}</td><td>{row.maidens}</td><td>{row.runsConceded}</td>
            <td className="font-bold">{row.wickets}</td><td>{numberText(row.economy, 2)}</td>
            <td>{row.wides}</td><td>{row.noBalls}</td>
          </tr>)}</tbody>
      </table>
    </div> : <p className="p-5 text-slate-400">No bowling figures yet.</p>}
  </section>
}

export function ScorecardPanel({ card }: { card: InningsCard }) {
  return <div className="space-y-5">
    <BattingScorecard card={card} />
    <BowlingScorecard card={card} />
  </div>
}
