import 'dotenv/config'
import mongoose from 'mongoose'
import { env } from '../src/config/env.js'
import { User } from '../src/models/user.model.js'
import { connectDB } from '../src/config/db.js'

async function seedAdmin(): Promise<void> {
  if (!env.ADMIN_NAME || !env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    throw new Error(
      'ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD must be configured to seed an admin',
    )
  }

  if (env.ADMIN_PASSWORD.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters')
  }

  if (new TextEncoder().encode(env.ADMIN_PASSWORD).byteLength > 72) {
    throw new Error('ADMIN_PASSWORD must not exceed 72 bytes')
  }

  await connectDB()

  let admin = await User.findOne({ email: env.ADMIN_EMAIL })
    .select('+password')
    .exec()

  if (admin) {
    admin.name = env.ADMIN_NAME
    admin.role = 'admin'
    admin.password = env.ADMIN_PASSWORD
    await admin.save()
  } else {
    admin = await User.create({
      name: env.ADMIN_NAME,
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
      role: 'admin',
    })
  }

  console.info('Admin user seeded successfully')
}

seedAdmin()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unknown seed error'
    console.error(`Admin seed failed: ${message}`)
    process.exitCode = 1
  })
  .finally(async () => {
    await mongoose.disconnect()
  })
