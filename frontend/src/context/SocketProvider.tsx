import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { socket } from '../services/socket.service'
import { SocketContext, type Connection } from './socket-context'

export function SocketProvider({ children }: PropsWithChildren) {
  const [connection, setConnection] = useState<Connection>({ status: 'disconnected', error: null })

  const count = useRef(0)
  const acquire = useCallback(() => {
    count.current++
    queueMicrotask(() => {
      if (count.current && !socket.active) {
        setConnection({ status: 'connecting', error: null })
        socket.connect()
      }
    })
    return () => {
      count.current--
      queueMicrotask(() => {
        if (!count.current) {
          socket.disconnect()
          setConnection({ status: 'disconnected', error: null })
        }
      })
    }
  }, [])

  useEffect(() => {
    const connected = () => setConnection({ status: 'connected', error: null })
    const reconnecting = () => setConnection({ status: 'reconnecting', error: null })
    const disconnected = () => setConnection({
      status: socket.active ? 'reconnecting' : 'disconnected', error: null,
    })
    const failed = (error: Error) => setConnection({ status: 'error', error: error.message })
    const exhausted = () => failed(new Error('Automatic retries exhausted'))
    const opening = () => setConnection({ status: 'connecting', error: null })

    socket.on('connect', connected).on('disconnect', disconnected).on('connect_error', failed)
    socket.io.on('open', opening).on('reconnect_attempt', reconnecting).on('reconnect_failed', exhausted)
    return () => {
      socket.off('connect', connected).off('disconnect', disconnected).off('connect_error', failed)
      socket.io.off('open', opening).off('reconnect_attempt', reconnecting).off('reconnect_failed', exhausted)
      socket.disconnect()
    }
  }, [])

  const value = useMemo(() => ({ ...connection, socket, acquire }), [connection, acquire])
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
}
