import type { RequestHandler } from 'express'
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js'
import type { CreateMatchInput } from '../services/match.service.js'
import { MatchService } from '../services/match.service.js'
import { ScorecardService } from '../services/scorecard.service.js'

const matchService = new MatchService()
const scorecardService = new ScorecardService()

export const listMatches: RequestHandler = async (request, response) => {
  const query = (response.locals.validated?.query ?? {}) as {
    status?: string
    teamId?: string
    page: number
    limit: number
    sort: string
  }
  const result = await matchService.listMatches(query)
  response.status(200).json({
    success: true,
    message: 'Matches retrieved successfully',
    data: result,
  })
}

export const getMatch: RequestHandler = async (request, response) => {
  const match = await matchService.getMatch(String(request.params.id))
  response.status(200).json({
    success: true,
    message: 'Match retrieved successfully',
    data: { match: response.locals.demo ? { ...match, id: 'demo', publicId: 'demo',
      streamSequence: (match.demoOffset ?? 0) + match.lastEventSequence } : match },
  })
}

export const createMatch: RequestHandler = async (request, response) => {
  const authenticatedRequest = request as AuthenticatedRequest
  const match = await matchService.createMatch(
    request.body as CreateMatchInput,
    String(authenticatedRequest.user._id),
  )
  response.status(201).json({
    success: true,
    message: 'Match created successfully',
    data: { match },
  })
}

export const startMatch: RequestHandler = async (request, response) => {
  const match = await matchService.startMatch(String(request.params.id))
  response.status(200).json({
    success: true,
    message: 'Match started successfully',
    data: { match },
  })
}

export const pauseMatch: RequestHandler = async (request, response) => {
  const match = await matchService.pauseMatch(String(request.params.id))
  response.status(200).json({
    success: true,
    message: 'Match paused successfully',
    data: { match },
  })
}

export const resumeMatch: RequestHandler = async (request, response) => {
  const match = await matchService.resumeMatch(String(request.params.id))
  response.status(200).json({
    success: true,
    message: 'Match resumed successfully',
    data: { match },
  })
}

export const cancelMatch: RequestHandler = async (request, response) => {
  const match = await matchService.cancelMatch(String(request.params.id))
  response.status(200).json({
    success: true,
    message: 'Match cancelled successfully',
    data: { match },
  })
}

export const getMatchEvents: RequestHandler = async (request, response) => {
  const query = (response.locals.validated?.query ?? {
    afterSequence: 0,
    limit: 50,
  }) as {
    inningsNumber?: number
    afterSequence: number
    limit: number
  }
  const result = await matchService.getEvents(String(request.params.id), query)
  response.status(200).json({
    success: true,
    message: 'Match events retrieved successfully',
    data: result,
  })
}

export const getMatchScorecard: RequestHandler = async (request, response) => {
  const scorecard = await scorecardService.getScorecard(String(request.params.id))
  response.status(200).json({
    success: true,
    message: 'Match scorecard retrieved successfully',
    data: { scorecard },
  })
}

export const getMatchSummary: RequestHandler = async (request, response) => {
  const summary = await scorecardService.getSummary(String(request.params.id))
  response.status(200).json({
    success: true,
    message: 'Match summary retrieved successfully',
    data: { summary },
  })
}

export const getMatchStatistics: RequestHandler = async (request, response) => {
  const statistics = await scorecardService.getStatistics(String(request.params.id))
  response.status(200).json({
    success: true,
    message: 'Match statistics retrieved successfully',
    data: { statistics },
  })
}

export const getMatchCommentary: RequestHandler = async (request, response) => {
  const query = (response.locals.validated?.query ?? {
    afterSequence: 0,
    limit: 50,
  }) as {
    inningsNumber?: number
    afterSequence: number
    limit: number
  }
  const commentary = await scorecardService.getCommentary(
    String(request.params.id),
    query,
  )
  response.status(200).json({
    success: true,
    message: 'Match commentary retrieved successfully',
    data: commentary,
  })
}
