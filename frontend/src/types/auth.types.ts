export type UserRole = 'user' | 'admin'

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  createdAt: string
  updatedAt: string
}

export interface LoginCredentials {
  email: string
  password: string
}

export interface RegisterCredentials extends LoginCredentials {
  name: string
}

export interface ApiSuccessResponse<T> {
  success: true
  message: string
  data: T
}

export interface AuthResponse {
  user: User
  accessToken: string
}

export interface ApiValidationError {
  path: string
  message: string
}

export interface ApiErrorResponse {
  success: false
  message: string
  errors: ApiValidationError[]
}

export interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (credentials: LoginCredentials) => Promise<void>
  register: (credentials: RegisterCredentials) => Promise<void>
  logout: () => void
}
