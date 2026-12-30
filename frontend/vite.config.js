import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { apiOrigin } from './src/apiOrigin.mjs'

export default defineConfig(({command, mode}) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_API_URL')
  if (command === 'build') {
    if (process.env.NODE_ENV !== 'production') throw Error('Build requires NODE_ENV=production')
    const target = apiOrigin(env.VITE_API_URL, true)
    if (target === '/') console.info('NEXORA uses same-origin API. Route /api to Express on the host.')
  }
  const proxy = { '/api': 'http://127.0.0.1:5000' }
  return { plugins: [react()], preview: {proxy}, server: {proxy} }
})
