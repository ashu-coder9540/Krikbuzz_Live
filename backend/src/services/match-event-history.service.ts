import { BallEvent } from '../models/ball-event.model.js'
import { Match } from '../models/match.model.js'
import { AppError } from '../utils/AppError.js'

export class MatchEventHistoryService {
  async getEvents(
    id: string,
    input: {
      inningsNumber?: number
      afterSequence: number
      limit: number
    },
    committedThroughSequence?: number,
  ) {
    const match = await Match.exists({ _id: id }).exec()
    if (!match) throw new AppError('Match not found', 404)

    const sequenceFilter: Record<string, number> = {
      $gt: input.afterSequence,
    }
    if (committedThroughSequence !== undefined) {
      sequenceFilter.$lte = committedThroughSequence
    }
    const filter: Record<string, unknown> = {
      matchId: id,
      sequenceNumber: sequenceFilter,
    }
    if (input.inningsNumber) {
      filter.inningsNumber = input.inningsNumber
    }

    const events = await BallEvent.find(filter)
      .sort({ sequenceNumber: 1 })
      .limit(input.limit)
      .lean()
      .exec()
    const lastSequence = events.at(-1)?.sequenceNumber ?? input.afterSequence
    return {
      items: events,
      pagination: {
        afterSequence: input.afterSequence,
        nextAfterSequence: lastSequence,
        limit: input.limit,
        hasMore: events.length === input.limit,
      },
    }
  }
}
