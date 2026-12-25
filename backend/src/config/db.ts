import mongoose from 'mongoose'
import { env } from './env.js'

const SERVER_SELECTION_TIMEOUT_MS = 10_000

export async function connectDB(): Promise<void> {
  const testing = env.NODE_ENV === 'test' || Boolean(process.env.VITEST)
  const uri = testing ? env.MONGODB_TEST_URI : env.MONGODB_URI
  if (!uri) throw new Error('Tests require a separate MONGODB_TEST_URI')
  if (testing) {
    const test = new URL(uri)
    const app = new URL(env.MONGODB_URI)
    const database = (url: URL) => decodeURIComponent(url.pathname.slice(1)).toLowerCase() || 'test'
    if (test.pathname.length < 2 ||
        (test.host.toLowerCase() === app.host.toLowerCase() && database(test) === database(app))) {
      throw new Error('Tests require a separate named database in MONGODB_TEST_URI')
    }
  }
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    })
    console.info('MongoDB connected successfully')
  } catch {
    throw new Error('MongoDB connection failed. Check Atlas availability and network access.')
  }
}
