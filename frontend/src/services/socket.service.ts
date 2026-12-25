import { tokenStorage } from '../utils/tokenStorage'
import { io } from 'socket.io-client'
import { apiBaseUrl, socketOrigin } from './endpoints'
import type { LiveSocket } from '../types/socket.types'

export function currentCredentials(send: (auth: { token?: string }) => void) {
  const token = tokenStorage.get()
  send(token === null ? {} : { token })
}

export const socket: LiveSocket = io(socketOrigin(apiBaseUrl, import.meta.env.VITE_SOCKET_URL), {
  autoConnect: false,
  reconnection: true,
  reconnectionAttempts: 8,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 10000,
  randomizationFactor: 0.5,
})

if (import.meta.hot) import.meta.hot.dispose(() => { socket.disconnect() })
