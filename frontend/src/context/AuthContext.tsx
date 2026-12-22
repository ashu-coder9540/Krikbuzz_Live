import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import type {
  AuthContextType,
  LoginCredentials,
  RegisterCredentials,
  User,
} from '../types/auth.types'
import { AuthContext } from './auth-context'
import { getCurrentUser, login as loginService, register as registerService } from '../services/auth.service'
import { tokenStorage } from '../utils/tokenStorage'

let restorationRequest: Promise<User> | null = null

function restoreCurrentUser(): Promise<User> {
  if (!restorationRequest) {
    restorationRequest = getCurrentUser().finally(() => {
      restorationRequest = null
    })
  }

  return restorationRequest
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true

    const restoreSession = async () => {
      const token = tokenStorage.get()

      if (!token) {
        if (active) {
          setIsLoading(false)
        }
        return
      }

      try {
        const currentUser = await restoreCurrentUser()
        if (active) {
          setUser(currentUser)
        }
      } catch {
        if (active) {
          setUser(null)
        }
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }

    void restoreSession()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const handleExpiredSession = () => {
      tokenStorage.clear()
      setUser(null)
    }

    window.addEventListener('auth:session-expired', handleExpiredSession)
    return () => {
      window.removeEventListener('auth:session-expired', handleExpiredSession)
    }
  }, [])

  const login = useCallback(async (credentials: LoginCredentials) => {
    const result = await loginService(credentials)
    tokenStorage.set(result.accessToken)
    setUser(result.user)
  }, [])

  const register = useCallback(async (credentials: RegisterCredentials) => {
    const result = await registerService(credentials)
    tokenStorage.set(result.accessToken)
    setUser(result.user)
  }, [])

  const logout = useCallback(() => {
    tokenStorage.clear()
    setUser(null)
  }, [])

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      login,
      register,
      logout,
    }),
    [user, isLoading, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
