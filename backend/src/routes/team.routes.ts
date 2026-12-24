import { Router } from 'express'
import {
  getTeam,
  getTeamPlayers,
  listTeams,
} from '../controllers/team.controller.js'
import { validateRequest } from '../middleware/validateRequest.middleware.js'
import { teamValidators } from '../validators/team.validator.js'

const teamRouter = Router()

teamRouter.get(
  '/',
  validateRequest({ query: teamValidators.paginationQuery }),
  listTeams,
)

teamRouter.get(
  '/:id',
  validateRequest({ params: teamValidators.objectIdParam }),
  getTeam,
)

teamRouter.get(
  '/:id/players',
  validateRequest({
    params: teamValidators.objectIdParam,
    query: teamValidators.paginationQuery,
  }),
  getTeamPlayers,
)

export default teamRouter
