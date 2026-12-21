import mongoose from 'mongoose'

const SERVER_SELECTION_TIMEOUT_MS = 10_000

export async function connectDB(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI?.trim()

  if (!mongoUri) {
    throw new Error('MONGODB_URI is not configured')
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    })
    console.info('MongoDB connected successfully')
  } catch {
    throw new Error('MongoDB connection failed. Check Atlas availability and network access.')
  }
}
