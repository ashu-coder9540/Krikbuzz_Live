import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDB } from '../config/db.js'
import { cricketSeedData } from '../data/cricket-seed.data.js'
import { Player } from '../models/player.model.js'
import { Team } from '../models/team.model.js'
import { User } from '../models/user.model.js'

async function seedCricket(): Promise<void> {
  await connectDB()

  const userCountBeforeSeed = await User.countDocuments().exec()
  let teamsInserted = 0
  let teamsExisting = 0
  let playersInserted = 0
  let playersExisting = 0

  for (const teamSeed of cricketSeedData) {
    const teamResult = await Team.updateOne(
      { shortName: teamSeed.shortName },
      {
        $set: {
          name: teamSeed.name,
          shortName: teamSeed.shortName,
          country: teamSeed.country,
          logoUrl: teamSeed.logoUrl,
          primaryColor: teamSeed.primaryColor,
        },
      },
      { upsert: true, runValidators: true },
    )

    if (teamResult.upsertedCount > 0) {
      teamsInserted += 1
    } else {
      teamsExisting += 1
    }

    const team = await Team.findOne({ shortName: teamSeed.shortName }).exec()

    if (!team) {
      throw new Error(`Failed to resolve seeded team ${teamSeed.shortName}`)
    }

    for (const playerSeed of teamSeed.players) {
      const playerResult = await Player.updateOne(
        { teamId: team._id, name: playerSeed.name },
        {
          $set: {
            teamId: team._id,
            name: playerSeed.name,
            role: playerSeed.role,
            battingStyle: playerSeed.battingStyle,
            bowlingStyle: playerSeed.bowlingStyle,
            jerseyNumber: playerSeed.jerseyNumber,
          },
        },
        { upsert: true, runValidators: true },
      )

      if (playerResult.upsertedCount > 0) {
        playersInserted += 1
      } else {
        playersExisting += 1
      }
    }
  }

  const teamsCount = await Team.countDocuments({
    shortName: { $in: cricketSeedData.map((team) => team.shortName) },
  }).exec()

  const teamIds = await Team.find({
    shortName: { $in: cricketSeedData.map((team) => team.shortName) },
  })
    .select('_id')
    .lean()
    .exec()
  const teamIdSet = teamIds.map((team) => team._id)
  const playersCount = await Player.countDocuments({
    teamId: { $in: teamIdSet },
  }).exec()
  const userCountAfterSeed = await User.countDocuments().exec()

  if (teamsCount !== cricketSeedData.length) {
    throw new Error('Seed verification failed: expected four demonstration teams')
  }

  if (playersCount !== cricketSeedData.length * 11) {
    throw new Error('Seed verification failed: expected 11 players per demonstration team')
  }

  if (userCountBeforeSeed !== userCountAfterSeed) {
    throw new Error('Seed verification failed: user accounts changed')
  }

  console.info(
    `Cricket seed complete: ${teamsInserted} teams inserted, ${teamsExisting} teams existing, ${playersInserted} players inserted, ${playersExisting} players existing`,
  )
  console.info(
    `Verified ${teamsCount} teams and ${playersCount} players; ${userCountAfterSeed} existing user accounts remain`,
  )
}

seedCricket()
  .catch((error: unknown) => {
    const message =
      error instanceof Error ? error.message : 'Unknown cricket seed error'
    console.error(`Cricket seed failed: ${message}`)
    process.exitCode = 1
  })
  .finally(async () => {
    await mongoose.disconnect()
  })
