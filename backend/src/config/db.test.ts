import { afterEach, expect, it, vi } from 'vitest'
import mongoose from 'mongoose'
import { connectDB } from './db.js'

vi.mock('./env.js', () => ({
  env: { NODE_ENV: 'test', MONGODB_URI: 'mongodb://localhost:27017/app',
    get MONGODB_TEST_URI() { return process.env.MONGODB_TEST_URI } },
}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

it.each([undefined, 'mongodb://localhost:27017/', 'mongodb://localhost:27017/app?retryWrites=true',
  'mongodb://127.0.0.1:27017/app', 'mongodb://localhost/%61pp'])(
  'refuses unsafe test database configuration before connecting (%s)', async uri => {
    vi.stubEnv('MONGODB_TEST_URI', uri)
    const connect = vi.spyOn(mongoose, 'connect').mockRejectedValue(new Error('Unexpected connection'))
    await expect(connectDB()).rejects.toThrow('MONGODB_TEST_URI')
    expect(connect).not.toHaveBeenCalled()
  },
)
