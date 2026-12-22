const ACCESS_TOKEN_KEY = 'krikbuzz_access_token'

// sessionStorage is readable by JavaScript; XSS can steal bearer tokens.
export const tokenStorage = {
  get(): string | null {
    return window.sessionStorage.getItem(ACCESS_TOKEN_KEY)
  },

  set(token: string): void {
    window.sessionStorage.setItem(ACCESS_TOKEN_KEY, token)
  },

  clear(): void {
    window.sessionStorage.removeItem(ACCESS_TOKEN_KEY)
  },
}

export function notifySessionExpired(): void {
  window.dispatchEvent(new Event('auth:session-expired'))
}
