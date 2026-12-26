import type { IncomingMessage, Server } from 'node:http'
import type { Duplex } from 'node:stream'
import { setTimeout as wait } from 'node:timers/promises'
import { WebSocket, WebSocketServer } from 'ws'
import { env } from '../config/env.js'
import { highWater, parseCursor, publicBall, replay } from '../services/ball-stream.js'
import type { SimulationEvent } from '../simulator/simulation-publisher.js'
import { AppError } from '../utils/AppError.js'
import { normalizeMatchId } from './match-room.js'
import { allowedOrigins } from './socket-server.js'

type Peer = {
  socket: WebSocket
  cursor: number
  alive: boolean
  pending?: Map<number, string>
}

const maxBytes = 512 * 1024

function send(peer: Peer, seq: number, data: string) {
  const { socket } = peer
  if (socket.readyState !== WebSocket.OPEN || seq <= peer.cursor) return
  if (seq !== peer.cursor + 1 || socket.bufferedAmount + Buffer.byteLength(data) > maxBytes) {
    socket.close(1013, 'Resume from last received seq')
    return
  }
  socket.send(data, error => { if (error) socket.terminate() })
  peer.cursor = seq
}

async function recover(id: string, peer: Peer) {
  const end = await highWater(id)
  const { socket } = peer
  if (socket.readyState !== WebSocket.OPEN) return
  for await (const ball of replay(id, peer.cursor, end)) {
    if (socket.readyState !== WebSocket.OPEN) return
    if (socket.bufferedAmount > maxBytes / 2) {
      const deadline = Date.now() + 5000
      while (socket.readyState === WebSocket.OPEN && socket.bufferedAmount > maxBytes / 2) {
        if (Date.now() >= deadline) throw new Error('Replay stalled')
        await wait(20)
      }
    }
    send(peer, ball.seq, JSON.stringify(ball))
  }
  // No await between draining and switching modes. Commits included in
  // both the high-water read and this queue are skipped by send().
  for (const [seq, data] of [...peer.pending!].sort(([a], [b]) => a - b)) send(peer, seq, data)
  peer.pending = undefined
}

export class NativeStream {
  private rooms = new Map<string, Set<Peer>>()
  private wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 1024 })
  private timer?: NodeJS.Timeout
  private server?: Server

  attach(server: Server, heartbeat = env.SOCKET_PING_INTERVAL_MS) {
    if (this.server) throw new Error('Native WebSocket already attached')
    this.server = server
    server.on('upgrade', this.upgrade)
    this.timer = setInterval(() => {
      for (const peers of this.rooms.values()) {
        for (const peer of peers) {
          if (!peer.alive || peer.socket.readyState !== WebSocket.OPEN) peer.socket.terminate()
          else {
            peer.alive = false
            peer.socket.ping()
          }
        }
      }
    }, heartbeat)
    this.timer.unref()
  }

  get size() { return this.wss.clients.size }

  private upgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = req.url ?? ''
    if (url.startsWith('/socket.io/')) return
    const reject = (status: string) => socket.end('HTTP/1.1 ' + status + '\r\nConnection: close\r\n\r\n')
    if (url.split('?')[0] !== '/ws') return reject('404 Not Found')
    if (req.headers.origin !== undefined && !allowedOrigins().includes(req.headers.origin)) {
      return reject('403 Forbidden')
    }
    if (this.size >= env.SOCKET_MAX_CONNECTIONS) return reject('503 Service Unavailable')
    const query = new URLSearchParams(url.slice(4))
    const id = normalizeMatchId(query.get('matchId'))
    if (!id || query.getAll('matchId').length !== 1 || query.getAll('since').length > 1 ||
        [...query.keys()].some(key => key !== 'matchId' && key !== 'since')) return reject('400 Bad Request')
    let cursor: number
    try { cursor = parseCursor(query.get('since') ?? undefined) }
    catch { return reject('400 Bad Request') }
    this.wss.handleUpgrade(req, socket, head, ws => {
      const peer: Peer = { socket: ws, cursor, alive: true, pending: new Map() }
      const peers = this.rooms.get(id) ?? new Set<Peer>()
      peers.add(peer)
      this.rooms.set(id, peers)
      ws.on('error', () => ws.terminate())
      ws.on('message', () => ws.close(1008, 'Read only'))
      ws.on('pong', () => { peer.alive = true })
      ws.once('close', () => {
        peers.delete(peer)
        if (!peers.size) this.rooms.delete(id)
      })
      void recover(id, peer).catch(error => {
        if (error instanceof AppError && error.statusCode === 404) ws.close(1008, 'Unknown match')
        else ws.close(1013, 'Retry from last received seq')
      })
    })
  }

  publish(event: SimulationEvent) {
    if (event.type !== 'ball.committed' || !this.rooms.size) return
    const { matchId, result } = event
    const { event: ball, timestamp, match, streamSequence } = result
    const score = match.innings.find(i => i.inningsNumber === ball.inningsNumber)
    const broadcast = (id: string, seq: number) => {
      const peers = this.rooms.get(id)
      if (!peers) return
      const data = JSON.stringify(publicBall(id, matchId, seq, ball, timestamp, score))
      for (const peer of peers) {
        if (peer.socket.readyState !== WebSocket.OPEN || seq <= peer.cursor) continue
        if (!peer.pending) send(peer, seq, data)
        else if (peer.pending.size >= 128 && !peer.pending.has(seq)) peer.socket.close(1013, 'Replay overflow')
        else peer.pending.set(seq, data)
      }
    }
    broadcast(matchId, ball.sequenceNumber)
    if (streamSequence !== undefined) broadcast('demo', streamSequence)
  }

  async close() {
    this.server?.off('upgrade', this.upgrade)
    clearInterval(this.timer)
    for (const ws of this.wss.clients) ws.terminate()
    await new Promise<void>(resolve => this.wss.close(() => resolve()))
    this.rooms.clear()
  }
}

export const nativeStream = new NativeStream()
