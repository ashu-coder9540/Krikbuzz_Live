import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { notifySessionExpired, tokenStorage } from '../utils/tokenStorage'
import type { ApiErrorResponse } from '../types/auth.types'

declare module 'axios' {
  interface InternalAxiosRequestConfig {
    authTokenAttached?: boolean
  }
}

const authEntryPattern = /\/auth\/(login|register)\/?$/

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api',
  timeout: 10_000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (!authEntryPattern.test(config.url ?? '')) {
    const token = tokenStorage.get()

    if (token) {
      config.headers.set('Authorization', `Bearer ${token}`)
      config.authTokenAttached = true
    }
  }

  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorResponse>) => {
    const requestUrl = error.config?.url ?? ''

    if (
      error.response?.status === 401 &&
      error.config?.authTokenAttached &&
      error.config.headers.get('Authorization') === `Bearer ${tokenStorage.get()}` &&
      !authEntryPattern.test(requestUrl)
    ) {
      tokenStorage.clear()
      notifySessionExpired()
    }

    return Promise.reject(error)
  },
)
