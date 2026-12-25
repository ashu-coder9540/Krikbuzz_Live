import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { useAuth } from '../hooks/useAuth'
import { notifySessionExpired } from '../utils/tokenStorage'
import { currentCredentials, socket } from '../services/socket.service'
import { SocketContext, type Connection } from './socket-context'

export function SocketProvider({ children }: PropsWithChildren) {
  const { user, isLoading } = useAuth()
  const [sessionExpired, setSessionExpired] = useState(false)
  const [connection, setConnection] = useState<Connection>({ status: 'disconnected', error: null })

  const count = useRef(0)
  const open = useCallback(() => {
    queueMicrotask(() => {
      if (!isLoading && count.current && !socket.active) {
        setConnection({ status: 'connecting', error: null })
        socket.connect()
      }
    })
  }, [isLoading])
  const acquire = useCallback(() => {
    count.current++
    open()
    return () => {
      count.current--
      queueMicrotask(() => {
        if (!count.current) {
          socket.disconnect()
          setConnection({ status: 'disconnected', error: null })
        }
      })
    }
  }, [open])

  useEffect(() => {
    if (isLoading) return
    socket.auth = user ? currentCredentials : {}
    const connected = () => {
      if (user) setSessionExpired(false)
      setConnection({ status: 'connected', error: null })
    }
    const expired = () => {
      if (!user) {
        setConnection({ status: 'error', error: 'Authentication failed' })
        return
      }
      setSessionExpired(true)
      notifySessionExpired()
    }
    const reconnecting = () => setConnection({ status: 'reconnecting', error: null })
    const disconnected = () => setConnection({
      status: socket.active ? 'reconnecting' : 'disconnected', error: null,
    })
    const failed = (error: Error & { data?: { code?: string } }) => {
      if (error.data?.code === 'UNAUTHORIZED') return expired()
      setConnection({ status: 'error', error: error.message })
    }
    const exhausted = () => failed(new Error('Automatic retries exhausted'))
    const opening = () => setConnection({ status: 'connecting', error: null })
    // A full navigation can suspend the document without unmounting React.
    const hide = () => { socket.disconnect() }
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) open()
    }
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', restore)

    socket.on('connect', connected).on('disconnect', disconnected).on('connect_error', failed)
      .on('auth:expired', expired)
    socket.io.on('open', opening).on('reconnect_attempt', reconnecting).on('reconnect_failed', exhausted)
    // A new identity needs a fresh handshake. Keep the public room stores
    // mounted so their disconnect/connect handlers can reconcile missed balls.
    open()
    return () => {
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', restore)
      socket.off('connect', connected).off('disconnect', disconnected).off('connect_error', failed)
        .off('auth:expired', expired)
      socket.io.off('open', opening).off('reconnect_attempt', reconnecting).off('reconnect_failed', exhausted)
      socket.disconnect()
      socket.auth = {}
    }
  }, [user, isLoading, open])

  const value = useMemo(() => ({
    ...connection, status: isLoading ? 'connecting' as const : connection.status,
    sessionExpired, socket, acquire,
  }), [connection, isLoading, sessionExpired, acquire])
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
}
