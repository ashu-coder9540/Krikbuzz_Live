import type {
  ApiSuccessResponse,
  AuthResponse,
  LoginCredentials,
  RegisterCredentials,
  User,
} from '../types/auth.types'
import { api } from './api'

export async function register(
  credentials: RegisterCredentials,
): Promise<AuthResponse> {
  const response = await api.post<ApiSuccessResponse<AuthResponse>>(
    '/auth/register',
    credentials,
  )

  return response.data.data
}

export async function login(
  credentials: LoginCredentials,
): Promise<AuthResponse> {
  const response = await api.post<ApiSuccessResponse<AuthResponse>>(
    '/auth/login',
    credentials,
  )

  return response.data.data
}

export async function getCurrentUser(): Promise<User> {
  const response = await api.get<ApiSuccessResponse<{ user: User }>>('/auth/me')

  return response.data.data.user
}
