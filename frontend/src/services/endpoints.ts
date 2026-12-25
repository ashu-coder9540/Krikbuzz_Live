export const apiBaseUrl = import.meta.env.VITE_API_URL?.trim() || 'http://localhost:5000/api'

// Socket.IO uses the root namespace on the API server, even for /api REST URLs.
export function socketOrigin(apiUrl: string, override?: string) {
  return new URL(override?.trim() || apiUrl, window.location.origin).origin
}
