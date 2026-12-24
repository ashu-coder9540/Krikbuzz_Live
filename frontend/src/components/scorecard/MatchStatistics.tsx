import type { InningsStats } from '../../types/scorecard.types'
import { numberText } from '../../utils/matchPresentation'

export function MatchStatistics({ stats }: { stats: InningsStats }) {
  const pairs = [...stats.previousPartnerships]
  if (stats.currentPartnership) pairs.push(stats.currentPartnership)
  return <div className="space-y-5 tabular-nums">
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Object.entries({ Fours: stats.boundaryCount.fours, Sixes: stats.boundaryCount.sixes,
        'Dot balls': stats.dotBallCount, Extras: stats.extras.total }).map(([label, value]) =>
        <div className="report p-5" key={label}><dt className="caption">{label}</dt>
          <dd className="mt-2 text-3xl font-bold">{value}</dd></div>)}
    </dl>
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <section className="report">
        <h2 className="report-heading">Partnerships</h2>
        {!pairs.length && <p className="p-5 text-slate-400">No partnerships recorded.</p>}
        {pairs.reverse().map(pair => <div key={pair.partnershipNumber} className="report-row">
          <div>{pair === stats.currentPartnership && <span className="block text-xs text-accent-400">Current</span>}
            {pair.players.map(p => p?.name ?? '—').join(' & ')}</div>
          <strong className="shrink-0">{pair.runs} ({pair.legalBalls})</strong>
        </div>)}
      </section>
      <section className="report">
        <h2 className="report-heading">Fall of wickets</h2>
        {!stats.fallOfWickets.length && <p className="p-5 text-slate-400">No wickets recorded.</p>}
        {stats.fallOfWickets.map(w => <div key={w.sequenceNumber} className="report-row">
          <span><b className="mr-3 text-red-300">{w.runs}/{w.wicket}</b>{w.dismissedPlayer.name}</span>
          <span className="shrink-0">{w.deliveryNotation} ov</span>
        </div>)}
      </section>
    </div>
    <section className="report">
      <h2 className="report-heading">Over by over</h2>
      <div className="table-scroll" role="region" aria-label="Over progression" tabIndex={0}>
        <table><thead><tr><th>Overs</th><th>Runs</th><th>Total</th><th>Run rate</th></tr></thead>
          <tbody>{stats.overByOver.map(over => <tr key={over.overNumber}>
            <th scope="row">{numberText(over.overs, 1)}</th><td>{over.runs}</td>
            <td>{over.cumulativeRuns}</td><td>{numberText(over.runRate, 2)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>
  </div>
}
