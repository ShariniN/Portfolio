import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// During `npm run dev`, serve /api/chat from api/chat.js the way Vercel does in production,
// so the chatbot works locally without exposing the API key to the browser.
function devApi() {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '')
      if (env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY) {
        process.env.GEMINI_API_KEY = env.GEMINI_API_KEY
      }

      server.middlewares.use('/api/chat', async (req, res) => {
        try {
          let raw = ''
          for await (const chunk of req) raw += chunk
          try { req.body = raw ? JSON.parse(raw) : {} } catch { req.body = {} }
          res.status = (code) => { res.statusCode = code; return res }
          res.json = (obj) => {
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify(obj))
          }
          const { default: handler } = await server.ssrLoadModule('/api/chat.js')
          await handler(req, res)
        } catch (err) {
          console.error(err)
          res.statusCode = 500
          res.end()
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), devApi()],
})
