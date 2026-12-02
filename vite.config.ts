import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Plain static build → dist/. Cloudflare Pages serves it together with the
// Pages Functions in functions/, and _redirects handles client-side routes.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist', emptyOutDir: true },
})
