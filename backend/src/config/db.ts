import mongoose from 'mongoose'
import { env } from './env.js'

const SERVER_SELECTION_TIMEOUT_MS = 10_000

export async function connectDB(): Promise<void> {
  try {
    const uri =
      env.NODE_ENV === 'test' && env.MONGODB_TEST_URI
        ? env.MONGODB_TEST_URI
        : env.MONGODB_URI
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    })
    console.info('MongoDB connected successfully')
  } catch {
    throw new Error('MongoDB connection failed. Check Atlas availability and network access.')
  }
}
