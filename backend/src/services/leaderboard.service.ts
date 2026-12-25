import { Types, type PipelineStage } from 'mongoose'
import { Match } from '../models/match.model.js'
import { PointsLedger } from '../models/points-ledger.model.js'
import { Prediction } from '../models/prediction.model.js'
import { User } from '../models/user.model.js'
import type { PredictionStatus } from '../types/prediction.types.js'
import { AppError } from '../utils/AppError.js'
import { accuracyPercent } from '../utils/prediction-accuracy.js'

interface Entry {
  userId: Types.ObjectId
  displayName: string
  totalPoints: number
  totalPredictions: number
  correctPredictions: number
  incorrectPredictions: number
  adjacentPredictions: number
  pendingPredictions: number
  voidPredictions: number
  rank: number
}

type Target = { page: number, limit: number } | { userId: Types.ObjectId, name: string }

const count = (status: PredictionStatus) => ({
  $sum: { $cond: [{ $eq: ['$status', status] }, 1, 0] },
})

export async function leaderboard(target: Target, matchId?: string, competition = false) {
  const match = matchId ? await Match.findById(matchId).select('demoCycle').lean() : null
  if (matchId && !match) throw new AppError('Match not found', 404)
  const scope = {
    ...(match && { matchId: match._id }),
    ...((competition || match?.demoCycle) && { predictionType: 'OVER_RUNS_BUCKET' }),
  }

  const personal = 'userId' in target
  const selection: PipelineStage.FacetPipelineStage[] = personal
    ? [{ $match: { _id: target.userId } }]
    : [
        { $sort: { totalPoints: -1, correctPredictions: -1, hasGrade: -1, reachedAt: 1, _id: 1 } },
        { $skip: (target.page - 1) * target.limit },
        { $limit: target.limit },
      ]

  // Each source contributes one row per user. Joining raw picks to raw awards
  // would multiply both the statistics and points for active accounts.
  const pipeline: PipelineStage[] = [
    { $match: scope },
    { $group: {
      _id: '$userId', totalPredictions: { $sum: 1 },
      adjacentPredictions: count('ADJACENT'),
      correctPredictions: count('CORRECT'), incorrectPredictions: count('INCORRECT'),
      pendingPredictions: count('PENDING'), voidPredictions: count('VOID'),
    } },
    { $unionWith: { coll: PointsLedger.collection.name, pipeline: [
      { $match: scope },
      { $group: {
        _id: '$userId', totalPoints: { $sum: '$points' },
        lastAward: { $max: { $cond: [{ $gt: ['$points', 0] }, '$createdAt', null] } },
        firstGrade: { $min: { $cond: [{ $in: ['$reason', ['CORRECT', 'ADJACENT', 'INCORRECT']] },
          '$createdAt', null] } },
      } },
    ] } },
    { $group: {
      _id: '$_id', totalPoints: { $sum: '$totalPoints' },
      totalPredictions: { $sum: '$totalPredictions' },
      adjacentPredictions: { $sum: '$adjacentPredictions' },
      correctPredictions: { $sum: '$correctPredictions' },
      incorrectPredictions: { $sum: '$incorrectPredictions' },
      pendingPredictions: { $sum: '$pendingPredictions' },
      voidPredictions: { $sum: '$voidPredictions' },
      lastAward: { $max: '$lastAward' }, firstGrade: { $max: '$firstGrade' },
    } },
    { $match: { totalPredictions: { $gt: 0 } } },
    // Only pending/void activity has no achievement time and sorts last on a zero score.
    { $set: { hasGrade: { $ne: ['$firstGrade', null] }, reachedAt: { $ifNull: ['$lastAward', '$firstGrade'] } } },
    // Only points affect the shared competition rank. Select the owner/page afterwards.
    { $setWindowFields: { sortBy: { totalPoints: -1 }, output: { rank: { $rank: {} } } } },
    { $facet: {
      totals: [{ $count: 'participants' }],
      items: [
        ...selection,
        { $lookup: { from: User.collection.name, localField: '_id', foreignField: '_id',
          pipeline: [{ $project: { name: 1, _id: 0 } }], as: 'account' } },
        { $project: {
          _id: 0, userId: '$_id', displayName: { $ifNull: [{ $first: '$account.name' }, 'Former player'] },
          rank: 1, totalPoints: 1, totalPredictions: 1, correctPredictions: 1,
          adjacentPredictions: 1, incorrectPredictions: 1, pendingPredictions: 1, voidPredictions: 1,
        } },
      ],
    } },
  ]
  const [result] = await Prediction.aggregate<{ items: Entry[], totals: { participants: number }[] }>(pipeline)
    .readConcern('snapshot').allowDiskUse(true).option({ maxTimeMS: 5000 })
  const totalParticipants = result?.totals[0]?.participants ?? 0
  const items = (result?.items ?? []).map(entry => ({
    ...entry, accuracyPercent: accuracyPercent(entry.correctPredictions, entry.incorrectPredictions + entry.adjacentPredictions),
  }))
  if (personal) {
    return { totalParticipants, entry: items[0] ?? {
      userId: target.userId, displayName: target.name, rank: null, totalPoints: 0,
      totalPredictions: 0, adjacentPredictions: 0, correctPredictions: 0, incorrectPredictions: 0,
      pendingPredictions: 0, voidPredictions: 0, accuracyPercent: 0,
    } }
  }
  const { page, limit } = target
  const totalPages = Math.ceil(totalParticipants / limit)
  return { items, totalParticipants, pagination: { page, limit, totalPages, hasMore: page < totalPages } }
}
