import { createContext } from 'react'
import type { User } from '../types/auth.types'
import type { Totals } from '../types/prediction.types'

export const FanContext = createContext<{
  user: User | null
  revision: number
  recovery: number
  refresh: () => void
  totals: { data?: Totals; error?: string; retry: () => void }
}>({ user: null, revision: 0, recovery: 0, refresh: () => {}, totals: { retry: () => {} } })
