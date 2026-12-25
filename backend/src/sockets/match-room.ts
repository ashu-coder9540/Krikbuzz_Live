import mongoose from 'mongoose'

export function normalizeMatchId(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim()
  if (normalized === 'demo') return normalized
  if (!mongoose.Types.ObjectId.isValid(normalized)) return null
  return new mongoose.Types.ObjectId(normalized).toHexString()
}

export function matchRoomName(matchId: string): string {
  const normalized = normalizeMatchId(matchId)
  if (!normalized) {
    throw new Error('A valid MongoDB Match ObjectId is required')
  }
  return `match:${normalized}`
}
