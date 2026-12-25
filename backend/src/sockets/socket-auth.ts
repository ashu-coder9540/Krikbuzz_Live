import { User, type UserRole } from '../models/user.model.js'
import { verifyAccessToken } from '../utils/jwt.js'
import type { KrikbuzzSocketServer } from './socket-server.js'

export interface SocketUser {
  readonly id: string
  readonly role: UserRole
  readonly expiresAt: number
}

type Middleware = Parameters<KrikbuzzSocketServer['use']>[0]
type Peer = Parameters<Middleware>[0]

export const authenticateSocket: Middleware = async (socket, next) => {
  const auth = socket.handshake.auth
  socket.handshake.auth = {}
  socket.data.user = null
  if (!auth || !Object.hasOwn(auth, 'token')) return next()

  const reject = () => next(Object.assign(new Error('Invalid or expired access token'), {
    data: { code: 'UNAUTHORIZED' },
  }))
  const token: unknown = auth.token
  if (typeof token !== 'string' || !token || token.length > 8192) return reject()
  const verified = verifyAccessToken(token)
  if (!verified.valid) return reject()
  const { sub, exp } = verified.payload
  if (!/^[a-f0-9]{24}$/i.test(sub) || typeof exp !== 'number' || !Number.isSafeInteger(exp * 1000)) {
    return reject()
  }

  try {
    const user = await User.findById(sub).select('_id role').lean().exec()
    if (!user || exp * 1000 <= Date.now()) return reject()
    socket.data.user = { id: String(user._id), role: user.role, expiresAt: exp * 1000 }
  } catch {
    return next(Object.assign(new Error('Authentication temporarily unavailable'), {
      data: { code: 'AUTH_UNAVAILABLE' },
    }))
  }
  next()
}

export function bindSocketSession(socket: Peer): void {
  const user = socket.data.user
  if (!user) return
  let timer: NodeJS.Timeout
  const checkExpiry = () => {
    const remaining = user.expiresAt - Date.now()
    if (remaining <= 0) {
      socket.emit('auth:expired')
      socket.disconnect(true)
      return
    }
    // Limit each wait to the largest supported Node timeout.
    timer = setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647))
  }
  socket.once('disconnect', () => clearTimeout(timer))
  checkExpiry()
  // Socket.IO's in-memory adapter drops all rooms on disconnect.
  if (socket.connected) socket.join(['user:' + user.id, 'leaderboard:authenticated'])
}

type Access = 'public' | 'authenticated' | 'admin'
type Denied = { success: false; error: { code: 'UNAUTHORIZED' | 'FORBIDDEN'; message: string } }

export function authorizeSocketEvent(
  socket: Pick<Peer, 'data'>, access: Access, acknowledge: (response: Denied) => void,
): boolean {
  if (access === 'public') return true
  const user = socket.data.user
  if (!user || user.expiresAt <= Date.now()) {
    acknowledge({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } })
    return false
  }
  if (access === 'admin' && user.role !== 'admin') {
    acknowledge({ success: false, error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } })
    return false
  }
  return true
}
