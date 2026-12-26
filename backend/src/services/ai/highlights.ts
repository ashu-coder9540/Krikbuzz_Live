import { z } from 'zod'
import { AppError } from '../../utils/AppError.js'
import { ScorecardService } from '../scorecard.service.js'
import { generateStructured } from './ai.service.js'

const cards = new ScorecardService()
const cache = new Map<string, string[]>()

export async function inningsHighlights(id: string, innings: number) {
  const key = id + ':' + innings
  const cached = cache.get(key)
  if (cached) return { source: 'AI', highlights: cached }
  const card = (await cards.getScorecard(id)).innings.find(i => i.inningsNumber === innings)
  if (card?.status !== 'completed') throw new AppError('Innings is not complete', 409)
  const facts = [
    card.battingTeam.name + ' finished on ' + card.totalRuns + '/' + card.totalWickets + ' in ' + card.overs + ' overs.',
    card.batting.reduce((n, p) => n + p.fours + p.sixes, 0) + ' boundaries off the bat.',
    card.extras.total + ' extras.',
  ]
  const batter = [...card.batting].sort((a,b) => b.runs - a.runs)[0]
  const bowler = [...card.bowling].sort((a,b) => b.wickets - a.wickets)[0]
  if (batter?.runs) facts.push(batter.player.name + ' scored ' + batter.runs + ' from ' + batter.ballsFaced + ' balls.')
  if (bowler?.wickets) facts.push(bowler.player.name + ' took ' + bowler.wickets + ' wickets.')
  const result = await generateStructured({
    feature: 'summary', prompt: JSON.stringify(facts), temperature: 0, maxOutputTokens: 128,
    systemInstruction: 'Select three key innings highlights by zero-based index, starting with the innings total at index 0. Return only three distinct indexes.',
  }, z.strictObject({ indexes: z.array(z.number().int().nonnegative()).length(3) }))
  if (result.ok) {
    const indexes = result.value.indexes
    if (indexes[0] === 0 && new Set(indexes).size === 3 && indexes.every(i => i < facts.length)) {
      const highlights = indexes.map(i => facts[i]!)
      if (cache.size >= 128) cache.delete(cache.keys().next().value!)
      cache.set(key, highlights)
      return { source: 'AI', highlights }
    }
  }
  return { source: 'fallback', highlights: facts.slice(0, 3) }
}
