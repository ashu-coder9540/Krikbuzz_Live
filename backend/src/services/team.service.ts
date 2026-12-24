import { Types } from 'mongoose'
import { Team } from '../models/team.model.js'
import { Player } from '../models/player.model.js'
import { AppError } from '../utils/AppError.js'

export class TeamService {
  async listTeams(page: number, limit: number) {
    const skip = (page - 1) * limit
    const [teams, total] = await Promise.all([
      Team.find().sort({ name: 1 }).skip(skip).limit(limit).lean().exec(),
      Team.countDocuments().exec(),
    ])
    return {
      items: teams,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  async getTeam(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new AppError('Invalid team ID', 400)
    }
    const team = await Team.findById(id).lean().exec()
    if (!team) throw new AppError('Team not found', 404)
    return team
  }

  async getTeamPlayers(id: string, page: number, limit: number) {
    await this.getTeam(id)
    const skip = (page - 1) * limit
    const [players, total] = await Promise.all([
      Player.find({ teamId: id })
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      Player.countDocuments({ teamId: id }).exec(),
    ])
    return {
      items: players,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  }
}
