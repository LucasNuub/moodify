import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import generate from './api/generate.js'
import verify from './api/verify.js'

const API_ROUTES = {
  '/api/generate': generate,
  '/api/verify': verify,
}

// Runs the Vercel functions in /api during `npm run dev`, with the same
// req.body / res.status().json() helpers Vercel provides, so local dev
// behaves like production. Keys come from .env (GROQ_*, SPOTIFY_*).
function vercelApi() {
  return {
    name: 'vercel-api',
    configureServer(server) {
      Object.assign(process.env, loadEnv(server.config.mode, process.cwd(), ['GROQ_', 'SPOTIFY_']))

      for (const [route, handler] of Object.entries(API_ROUTES)) {
        server.middlewares.use(route, async (req, res) => {
          let raw = ''
          for await (const chunk of req) raw += chunk
          try {
            req.body = raw ? JSON.parse(raw) : {}
          } catch {
            req.body = {}
          }
          res.status = code => { res.statusCode = code; return res }
          res.json = obj => {
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify(obj))
            return res
          }
          try {
            await handler(req, res)
          } catch (e) {
            console.error(`${route} failed:`, e)
            res.status(500).json({ error: 'Internal server error' })
          }
        })
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), vercelApi()],
})
