import type { Types } from 'mongoose'

export type PlayerRole =
  | 'batsman'
  | 'bowler'
  | 'all_rounder'
  | 'wicketkeeper'

export type BattingStyle = 'right_handed' | 'left_handed'

export type BowlingStyle = 'pace' | 'spin' | 'none'

export interface Team {
  _id: Types.ObjectId
  name: string
  shortName: string
  country: string
  logoUrl?: string
  primaryColor: string
  createdAt: Date
  updatedAt: Date
}

export interface Player {
  _id: Types.ObjectId
  teamId: Types.ObjectId
  name: string
  role: PlayerRole
  battingStyle: BattingStyle
  bowlingStyle: BowlingStyle
  jerseyNumber: number
  imageUrl?: string
  createdAt: Date
  updatedAt: Date
}
