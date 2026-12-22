import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // relative base: works at any sub-path (GitHub Pages /<repo>/, Cloudflare, local)
  base: './',
  plugins: [react()],
})
