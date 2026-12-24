import { useContext, useEffect } from 'react'
import { SocketContext } from '../context/socket-context'

export function useSocket() {
  const value = useContext(SocketContext)
  const acquire = value?.acquire
  useEffect(() => acquire?.(), [acquire])
  if (!value) throw new Error('useSocket requires SocketProvider')
  return value
}
