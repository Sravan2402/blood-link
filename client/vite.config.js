import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    // The app is served on port 5001 (the preview port); the Express API
    // runs alongside it on 5002 and is reached through the /api proxy.
    port: 5001,
    strictPort: true,
    // Accept the sandbox/preview hostnames (dynamic per session), not just
    // localhost, so the live preview can load.
    allowedHosts: true,
    proxy: {
      // Proxy API calls to the Express backend so the frontend can use
      // relative "/api" URLs in both dev and the live preview.
      '/api': {
        target: process.env.API_PROXY_TARGET || 'http://localhost:5002',
        changeOrigin: true,
      },
    },
  },
})
