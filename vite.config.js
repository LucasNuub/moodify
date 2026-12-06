import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { callGroq } from './api/_groq.js'

function apiProxy() {
  let apiKey;
  let model;
  return {
    name: 'api-proxy',
    configureServer(server) {
      const env = loadEnv('', process.cwd(), 'GROQ_');
      apiKey = env.GROQ_API_KEY;
      model = env.GROQ_MODEL;

      server.middlewares.use('/api/generate', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        if (!apiKey) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'GROQ_API_KEY not set in .env' }));
          return;
        }

        let body = '';
        for await (const chunk of req) body += chunk;
        const { messages } = JSON.parse(body);

        try {
          const { data, error } = await callGroq({ apiKey, messages, model });
          res.setHeader('Content-Type', 'application/json');
          if (error) res.statusCode = 502;
          res.end(JSON.stringify(error ? { error } : data));
        } catch {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'Failed to reach Groq API' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), apiProxy()],
})
