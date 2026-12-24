import { io } from 'socket.io-client'
import type { LiveSocket } from '../types/socket.types'

export const socket: LiveSocket = io(import.meta.env.VITE_SOCKET_URL || window.location.origin, {
  autoConnect: false,
  reconnection: true,
  reconnectionAttempts: 8,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 10000,
  randomizationFactor: 0.5,
})

if (import.meta.hot) import.meta.hot.dispose(() => { socket.disconnect() })
