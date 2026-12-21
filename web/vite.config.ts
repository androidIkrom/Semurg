import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

const contract = fileURLToPath(new URL('../contracts/contract.ts', import.meta.url))

export default defineConfig({
  base: '/Semurg/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@contract': contract },
  },
  server: {
    fs: { allow: ['..'] },
  },
  test: {
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
