import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Refuse a misconfigured Vercel build before it ships a local development URL.
if (process.env.VERCEL === '1') {
  const api = process.env.VITE_API_URL?.trim() ?? ''
  const socket = process.env.VITE_SOCKET_URL?.trim()
  if (!URL.canParse(api) || !api.startsWith('https://') || api !== new URL(api).origin + '/api') {
    throw new Error('Set VITE_API_URL to the Railway HTTPS origin followed by /api')
  }
  if (socket && (!URL.canParse(socket) || !socket.startsWith('https://') || socket !== new URL(socket).origin)) {
    throw new Error('Set VITE_SOCKET_URL to an HTTPS origin without /api or omit it')
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: ['react', 'react-dom/client', 'react-router-dom'],
  },
})
