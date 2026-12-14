import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GROQ_MODEL_ID,
  isGroqConfigured,
  runGroqConciergeTurn,
} from './server/groq.ts';
import type { ConciergeChatRequest } from './src/types/concierge.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/concierge/config', (_req, res) => {
    res.json({
      provider: isGroqConfigured() ? 'groq' : 'unconfigured',
      model: GROQ_MODEL_ID,
    });
  });

  app.post('/api/concierge/chat', async (req, res) => {
    try {
      const body = req.body as Partial<ConciergeChatRequest>;
      if (!body || typeof body.message !== 'string' || !body.message.trim()) {
        res.status(400).json({ error: 'Please enter a message for the concierge.' });
        return;
      }

      if (body.message.length > 4000) {
        res.status(400).json({
          error: 'Message is too long. Please keep it under 4,000 characters.',
        });
        return;
      }

      if (!body.brief || typeof body.brief !== 'object') {
        res.status(400).json({ error: 'Weekend brief context is required.' });
        return;
      }

      const payload: ConciergeChatRequest = {
        message: body.message.trim(),
        history: Array.isArray(body.history) ? body.history : [],
        brief: body.brief,
        savedPlaces: Array.isArray(body.savedPlaces) ? body.savedPlaces : [],
      };

      const result = await runGroqConciergeTurn(payload);
      res.json(result);
    } catch (error) {
      const err = error as { status?: number; code?: number; message?: string; name?: string };
      console.error('[api/concierge/chat] request failed:', {
        status: err?.status ?? err?.code ?? 500,
        name: err?.name,
      });

      if (err?.name === 'AbortError') {
        res.status(504).json({
          error: 'The Groq API timed out. Please try again in a moment.',
        });
        return;
      }

      const rawMessage = err?.message || 'Unable to reach the Groq concierge service right now.';
      const status = err?.status || err?.code || 500;

      if (status === 401 || status === 403) {
        res.status(status).json({
          error:
            'Groq API key authentication failed. Please check GROQ_API_KEY in Settings > Secrets.',
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error: 'Groq API rate limit reached. Please wait a moment and try again.',
        });
        return;
      }

      res.status(typeof status === 'number' && status >= 400 && status < 600 ? status : 500).json({
        error: rawMessage,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Quarter server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
