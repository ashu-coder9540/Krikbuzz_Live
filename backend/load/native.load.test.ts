import { once } from 'node:events'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import mongoose, { Types } from 'mongoose'
import { it, expect, vi } from 'vitest'
import { WebSocket } from 'ws'
import app from '../src/app.js'
import { connectDB } from '../src/config/db.js'
import { env } from '../src/config/env.js'
import { settlementWorker } from '../src/services/settlement-worker.js'
import { DemoScheduler } from '../src/simulator/demo-scheduler.js'
import { MatchSimulator } from '../src/simulator/match-simulator.js'
import { publish } from '../src/simulator/simulation-runtime.js'
import { nativeStream } from '../src/sockets/native-stream.js'
import { initializeSocketServer, closeSocketServer } from '../src/sockets/socket-server.js'

function stats(times: number[]) {
  const sorted = [...times].sort((a,b) => a - b)
  return {
    count: times.length,
    meanMs: times.reduce((a,b) => a+b, 0) / times.length,
    p95Ms: sorted[Math.ceil(times.length * 0.95) - 1],
    maxMs: sorted.at(-1),
  }
}

// Run separately from the parallel unit suite to avoid measuring test contention.
it('delivers ten demo balls to fifty viewers including ten reconnects', async () => {
  const original = env.MONGODB_TEST_URI
  if (!original) throw new Error('Missing test URI')
  const db = 'ws_load_' + new Types.ObjectId()
  const uri = new URL(original)
  uri.pathname = '/' + db
  env.MONGODB_TEST_URI = uri.toString()
  const server = createServer(app)
  const starts: number[] = []
  const commits: number[] = []
  const live: number[] = []
  const total: number[] = []
  const errors: string[] = []
  const viewers = Array.from({ length: 50 }, (_, index) => ({
    index, received: [] as number[], socket: undefined as WebSocket | undefined,
  }))
  const originalRun = MatchSimulator.prototype.runOneDelivery
  const run = vi.spyOn(MatchSimulator.prototype, 'runOneDelivery').mockImplementation(function (
    this: MatchSimulator, id: string) {
    starts.push(performance.now())
    return originalRun.call(this, id)
  })
  const loop = new DemoScheduler(2500, { next: () => 0.4 }, event => {
    if (event.type === 'ball.committed') commits.push(performance.now())
    publish(event)
  }, () => {})
  try {
    await connectDB()
    await Promise.all(Object.values(mongoose.models).map(model => model.init()))
    initializeSocketServer(server)
    nativeStream.attach(server)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Missing server port')
    const base = 'ws://127.0.0.1:' + address.port + '/ws?matchId=demo&since='
    const connect = async (viewer: typeof viewers[number]) => {
      const socket = viewer.socket = new WebSocket(base + (viewer.received.at(-1) ?? 0))
      socket.on('error', error => errors.push(error.message))
      socket.on('message', raw => {
        const now = performance.now()
        const { type, seq } = JSON.parse(raw.toString())
        if (type !== 'ball' || seq !== viewer.received.length + 1) errors.push('Unexpected frame ' + seq)
        viewer.received.push(seq)
        if (viewer.index < 10 && seq > 3 && seq <= 6) return
        live.push(now - commits[seq - 1]!)
        total.push(now - starts[seq - 1]!)
      })
      await once(socket, 'open')
    }
    settlementWorker.start()
    await loop.start()
    await Promise.all(viewers.map(connect))
    const connected = nativeStream.size
    const subset = viewers.slice(0, 10)
    const until = (n: number, group = viewers) => vi.waitFor(() => {
      expect(group.every(v => v.received.length >= n)).toBe(true)
    }, { timeout: 13000 })
    await until(3)
    await Promise.all(subset.map(async v => {
      v.socket!.close()
      await once(v.socket!, 'close')
    }))
    await until(6, viewers.slice(10))
    await Promise.all(subset.map(connect))
    await until(6)
    await until(10)
    await loop.stop()
    await delay(100)
    const expected = Array.from({length: 10}, (_, i) => i + 1)
    const duplicates = viewers.reduce((n,v) => n + v.received.length - new Set(v.received).size, 0)
    const missing = viewers.reduce((n,v) => n + expected.filter(seq => !v.received.includes(seq)).length, 0)
    const gaps = commits.slice(1).map((t,i) => t - commits[i]!)
    const report = { connected, balls: commits.length, expected: 500,
      received: viewers.flatMap(v => v.received).length, missing, duplicates,
      replayed: subset.flatMap(v => v.received.filter(seq => seq >= 4 && seq <= 6)).length,
      commitToClient: stats(live), simulatorToClient: stats(total), maxGapMs: Math.max(...gaps), errors }
    console.info(JSON.stringify(report))
    expect(report).toMatchObject({ connected: 50, balls: 10, received: 500, missing: 0, duplicates: 0,
      replayed: 30, errors: [], commitToClient: { count: 470 } })
    for (const v of viewers) expect(v.received).toEqual(expected)
    expect(Math.max(...live)).toBeLessThanOrEqual(1000)
    expect(Math.max(...total)).toBeLessThanOrEqual(1000)
    expect(report.maxGapMs).toBeLessThanOrEqual(3000)
  } finally {
    await loop.stop()
    run.mockRestore()
    for (const v of viewers) v.socket?.terminate()
    await settlementWorker.stop()
    await nativeStream.close()
    await closeSocketServer()
    if (mongoose.connection.name === db) await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
    env.MONGODB_TEST_URI = original
  }
}, 60000)
