import { createContext } from 'react'
import type { LiveSocket } from '../types/socket.types'

export interface Connection {
  status: 'connected' | 'connecting' | 'reconnecting' | 'disconnected' | 'error'
  error: string | null
}
export const SocketContext = createContext<(Connection & {
  socket: LiveSocket
  acquire: () => () => void
}) | null>(null)
