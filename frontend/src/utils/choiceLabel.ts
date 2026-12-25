import type { Team } from '../types/match.types'

export function choiceLabel(value: string, teams: Team[] = []) {
  return teams.find(t => t._id === value)?.name ?? (/^[a-f\d]{24}$/i.test(value)
    ? 'Team ' + value.slice(-6) : value[0] + value.slice(1).toLowerCase().replaceAll('_', ' '))
}
