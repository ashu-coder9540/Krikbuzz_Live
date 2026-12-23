import type {
  BattingStyle,
  BowlingStyle,
  PlayerRole,
} from '../types/cricket.types.js'

export interface CricketTeamSeed {
  name: string
  shortName: string
  country: string
  logoUrl?: string
  primaryColor: string
  players: CricketPlayerSeed[]
}

export interface CricketPlayerSeed {
  name: string
  role: PlayerRole
  battingStyle: BattingStyle
  bowlingStyle: BowlingStyle
  jerseyNumber: number
}

// Illustrative simulation squads only. Names are not official current squads.
export const cricketSeedData: CricketTeamSeed[] = [
  {
    name: 'India',
    shortName: 'IND',
    country: 'India',
    primaryColor: '#1D4ED8',
    players: [
      { name: 'India Opener One', role: 'batsman', battingStyle: 'right_handed', bowlingStyle: 'none', jerseyNumber: 11 },
      { name: 'India Opener Two', role: 'batsman', battingStyle: 'left_handed', bowlingStyle: 'pace', jerseyNumber: 12 },
      { name: 'India Middle One', role: 'batsman', battingStyle: 'right_handed', bowlingStyle: 'none', jerseyNumber: 13 },
      { name: 'India Middle Two', role: 'batsman', battingStyle: 'left_handed', bowlingStyle: 'spin', jerseyNumber: 14 },
      { name: 'India Wicketkeeper', role: 'wicketkeeper', battingStyle: 'right_handed', bowlingStyle: 'none', jerseyNumber: 15 },
      { name: 'India All Rounder One', role: 'all_rounder', battingStyle: 'left_handed', bowlingStyle: 'spin', jerseyNumber: 16 },
      { name: 'India All Rounder Two', role: 'all_rounder', battingStyle: 'right_handed', bowlingStyle: 'pace', jerseyNumber: 17 },
      { name: 'India Pace One', role: 'bowler', battingStyle: 'right_handed', bowlingStyle: 'pace', jerseyNumber: 18 },
      { name: 'India Pace Two', role: 'bowler', battingStyle: 'left_handed', bowlingStyle: 'pace', jerseyNumber: 19 },
      { name: 'India Spinner One', role: 'bowler', battingStyle: 'right_handed', bowlingStyle: 'spin', jerseyNumber: 20 },
      { name: 'India Spinner Two', role: 'bowler', battingStyle: 'left_handed', bowlingStyle: 'spin', jerseyNumber: 21 },
    ],
  },
  {
    name: 'Australia',
    shortName: 'AUS',
    country: 'Australia',
    primaryColor: '#D4AF37',
    players: [
      { name: 'Australia Opener One', role: 'batsman', battingStyle: 'right_handed', bowlingStyle: 'none', jerseyNumber: 31 },
      { name: 'Australia Opener Two', role: 'batsman', battingStyle: 'left_handed', bowlingStyle: 'none', jerseyNumber: 32 },
      { name: 'Australia Middle One', role: 'batsman', battingStyle: 'right_handed', bowlingStyle: 'pace', jerseyNumber: 33 },
      { name: 'Australia Middle Two', role: 'batsman', battingStyle: 'left_handed', bowlingStyle: 'spin', jerseyNumber: 34 },
      { name: 'Australia Wicketkeeper', role: 'wicketkeeper', battingStyle: 'right_handed', bowlingStyle: 'none', jerseyNumber: 35 },
      { name: 'Australia All Rounder One', role: 'all_rounder', battingStyle: 'right_handed', bowlingStyle: 'pace', jerseyNumber: 36 },
      { name: 'Australia All Rounder Two', role: 'all_rounder', battingStyle: 'left_handed', bowlingStyle: 'spin', jerseyNumber: 37 },
      { name: 'Australia Pace One', role: 'bowler', battingStyle: 'right_handed', bowlingStyle: 'pace', jerseyNumber: 38 },
      { name: 'Australia Pace Two', role: 'bowler', battingStyle: 'left_handed', bowlingStyle: 'pace', jerseyNumber: 39 },
      { name: 'Australia Spinner One', role: 'bowler', battingStyle: 'right_handed', bowlingStyle: 'spin', jerseyNumber: 40 },
      { name: 'Australia Spinner Two', role: 'bowler', battingStyle: 'left_handed', bowlingStyle: 'spin', jerseyNumber: 41 },
    ],
  },
  {
    name: 'England',
    shortName: 'ENG',
    country: 'England',
    primaryColor: '#DC2626',
    players: [
      { name: 'England Opener One', role: 'batsman', battingStyle: 'right_handed', bowlingStyle: 'none', jerseyNumber: 51 },
      { name: 'England Opener Two', role: 'batsman', battingStyle: 'left_handed', bowlingStyle: 'pace', jerseyNumber: 52 },
      { name: 'England Middle One', role: 'batsman', battingStyle: 'right_handed', bowlingStyle: 'spin', jerseyNumber: 53 },
      { name: 'England Middle Two', role: 'batsman', battingStyle: 'left_handed', bowlingStyle: 'none', jerseyNumber: 54 },
      { name: 'England Wicketkeeper', role: 'wicketkeeper', battingStyle: 'right_handed', bowlingStyle: 'none', jerseyNumber: 55 },
      { name: 'England All Rounder One', role: 'all_rounder', battingStyle: 'left_handed', bowlingStyle: 'pace', jerseyNumber: 56 },
      { name: 'England All Rounder Two', role: 'all_rounder', battingStyle: 'right_handed', bowlingStyle: 'spin', jerseyNumber: 57 },
      { name: 'England Pace One', role: 'bowler', battingStyle: 'right_handed', bowlingStyle: 'pace', jerseyNumber: 58 },
      { name: 'England Pace Two', role: 'bowler', battingStyle: 'left_handed', bowlingStyle: 'pace', jerseyNumber: 59 },
      { name: 'England Spinner One', role: 'bowler', battingStyle: 'right_handed', bowlingStyle: 'spin', jerseyNumber: 60 },
      { name: 'England Spinner Two', role: 'bowler', battingStyle: 'left_handed', bowlingStyle: 'spin', jerseyNumber: 61 },
    ],
  },
  {
    name: 'South Africa',
    shortName: 'SA',
    country: 'South Africa',
    primaryColor: '#16A34A',
    players: [
      { name: 'South Africa Opener One', role: 'batsman', battingStyle: 'right_handed', bowlingStyle: 'none', jerseyNumber: 71 },
      { name: 'South Africa Opener Two', role: 'batsman', battingStyle: 'left_handed', bowlingStyle: 'pace', jerseyNumber: 72 },
      { name: 'South Africa Middle One', role: 'batsman', battingStyle: 'right_handed', bowlingStyle: 'spin', jerseyNumber: 73 },
      { name: 'South Africa Middle Two', role: 'batsman', battingStyle: 'left_handed', bowlingStyle: 'none', jerseyNumber: 74 },
      { name: 'South Africa Wicketkeeper', role: 'wicketkeeper', battingStyle: 'right_handed', bowlingStyle: 'none', jerseyNumber: 75 },
      { name: 'South Africa All Rounder One', role: 'all_rounder', battingStyle: 'right_handed', bowlingStyle: 'pace', jerseyNumber: 76 },
      { name: 'South Africa All Rounder Two', role: 'all_rounder', battingStyle: 'left_handed', bowlingStyle: 'spin', jerseyNumber: 77 },
      { name: 'South Africa Pace One', role: 'bowler', battingStyle: 'right_handed', bowlingStyle: 'pace', jerseyNumber: 78 },
      { name: 'South Africa Pace Two', role: 'bowler', battingStyle: 'left_handed', bowlingStyle: 'pace', jerseyNumber: 79 },
      { name: 'South Africa Spinner One', role: 'bowler', battingStyle: 'right_handed', bowlingStyle: 'spin', jerseyNumber: 80 },
      { name: 'South Africa Spinner Two', role: 'bowler', battingStyle: 'left_handed', bowlingStyle: 'spin', jerseyNumber: 81 },
    ],
  },
]
