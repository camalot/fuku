import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    host: process.env.VITE_DEV_HOST || undefined,
    port: 5173,
    // The API runs separately in dev; the app only ever talks to relative /api URLs.
    proxy: {
      '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false, ws: true },
    },
  },
  build: {
    sourcemap: true,
  },
})
