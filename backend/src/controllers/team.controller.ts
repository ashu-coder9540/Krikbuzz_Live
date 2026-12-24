import type { RequestHandler } from 'express'
import { TeamService } from '../services/team.service.js'

const teamService = new TeamService()

export const listTeams: RequestHandler = async (request, response) => {
  const { page, limit } = (response.locals.validated?.query ?? {
    page: 1,
    limit: 20,
  }) as { page: number; limit: number }
  const result = await teamService.listTeams(page, limit)
  response.status(200).json({
    success: true,
    message: 'Teams retrieved successfully',
    data: result,
  })
}

export const getTeam: RequestHandler = async (request, response) => {
  const id = String(request.params.id)
  const team = await teamService.getTeam(id)
  response.status(200).json({
    success: true,
    message: 'Team retrieved successfully',
    data: { team },
  })
}

export const getTeamPlayers: RequestHandler = async (request, response) => {
  const { page, limit } = (response.locals.validated?.query ?? {
    page: 1,
    limit: 20,
  }) as { page: number; limit: number }
  const id = String(request.params.id)
  const result = await teamService.getTeamPlayers(id, page, limit)
  response.status(200).json({
    success: true,
    message: 'Team players retrieved successfully',
    data: result,
  })
}
