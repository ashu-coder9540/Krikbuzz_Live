import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDB } from '../config/db.js'
import { env } from '../config/env.js'
import { User } from '../models/user.model.js'

async function seedAdmin(): Promise<void> {
  if (!env.ADMIN_NAME || !env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    throw new Error(
      'ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD must be configured',
    )
  }

  if (env.ADMIN_PASSWORD.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters')
  }

  if (new TextEncoder().encode(env.ADMIN_PASSWORD).byteLength > 72) {
    throw new Error('ADMIN_PASSWORD must not exceed 72 bytes')
  }

  await connectDB()

  const existingUser = await User.findOne({ email: env.ADMIN_EMAIL })
    .select('+password')
    .exec()

  if (existingUser) {
    if (existingUser.role === 'admin') {
      console.info('Admin account already exists; no changes made')
      return
    }

    throw new Error(
      'An existing normal user has this email; refusing to promote or overwrite it',
    )
  }

  await User.create({
    name: env.ADMIN_NAME,
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
    role: 'admin',
  })

  console.info('Admin account created successfully')
}

seedAdmin()
  .catch((error: unknown) => {
    const message =
      error instanceof Error ? error.message : 'Unknown admin seed error'
    console.error(`Admin seed failed: ${message}`)
    process.exitCode = 1
  })
  .finally(async () => {
    await mongoose.disconnect()
  })
