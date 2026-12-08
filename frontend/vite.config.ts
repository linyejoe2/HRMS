/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        // target: process.env.VITE_API_URL || 'http://localhost:3000',
        target: "/api",
        changeOrigin: true,
        secure: false,
      }
    }
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          mui: ['@mui/material', '@mui/icons-material'],
        },
      },
    },
  },
  test: {
    // Node by default (plain logic). A component/hook test opts into jsdom with a
    // first-line `// @vitest-environment jsdom` docblock, then uses React Testing
    // Library + jest-dom matchers (see src/test/setup.ts).
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
  },
})