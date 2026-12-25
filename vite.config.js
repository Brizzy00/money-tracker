import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command }) => ({
  // GitHub Pages serves the app from /money-tracker/
  base: command === 'build' ? '/money-tracker/' : '/',
  plugins: [react(), tailwindcss()],
  test: { include: ['src/**/*.test.js'] },
}))
