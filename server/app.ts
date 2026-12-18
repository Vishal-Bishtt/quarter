import 'dotenv/config';
import express, { type Express } from 'express';
import { AuthHttpError, verifyRequestUser } from './auth.ts';
import {
  getAvailableGroqModels,
  getGroqModelName,
  isGroqConfigured,
  runGroqConciergeTurn,
  streamGroqConciergeTurn,
} from './groq.ts';
import {
  geocodeItineraryStops,
  getNeighborhoodPhotos,
  reverseGeocodePostalArea,
} from './maps.ts';
import { getWeekendWeather } from './weather.ts';
import {
  CHAT_REQUESTS_PER_HOUR,
  consumeAuthAttempt,
  consumePersistentUserChatQuota,
  formatRetryDuration,
  getPersistentUserChatQuota,
} from './rateLimiter.ts';
import type { ConciergeChatRequest } from '../src/types/concierge.ts';

function parseChatPayload(body: Partial<ConciergeChatRequest> | undefined): {
  error?: string;
  payload?: ConciergeChatRequest;
} {
  if (!body || typeof body.message !== 'string' || !body.message.trim()) {
    return { error: 'Please enter a message for the concierge.' };
  }
  if (body.message.length > 4000) {
    return { error: 'Message is too long. Please keep it under 4,000 characters.' };
  }
  if (!body.brief || typeof body.brief !== 'object') {
    return { error: 'Weekend brief context is required.' };
  }

  return {
    payload: {
      message: body.message.trim(),
      history: Array.isArray(body.history) ? body.history : [],
      brief: body.brief,
      model: typeof body.model === 'string' ? body.model : undefined,
      savedPlaces: Array.isArray(body.savedPlaces) ? body.savedPlaces : [],
      weatherSummary:
        typeof body.weatherSummary === 'string'
          ? body.weatherSummary.slice(0, 320)
          : undefined,
    },
  };
}

function mapChatUpstreamError(error: unknown): { status: number; message: string } {
  const err = error as { status?: number; code?: number; message?: string; name?: string };
  console.error('[api/concierge/chat] request failed:', {
    status: err?.status ?? err?.code ?? 500,
    name: err?.name,
  });

  if (err?.name === 'AbortError') {
    return { status: 504, message: 'The Groq API timed out. Please try again in a moment.' };
  }

  const status = err?.status || err?.code || 500;
  if (status === 401 || status === 403) {
    return {
      status,
      message:
        'Groq API key authentication failed. Please check GROQ_API_KEY in environment variables.',
    };
  }
  if (status === 429) {
    return {
      status: 429,
      message: 'Groq API rate limit reached. Please wait a moment and try again.',
    };
  }

  return {
    status: typeof status === 'number' && status >= 400 && status < 600 ? status : 500,
    message: err?.message || 'Unable to reach the Groq concierge service right now.',
  };
}

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/concierge/config', async (_req, res) => {
    const models = await getAvailableGroqModels();
    res.json({
      provider: isGroqConfigured() ? 'groq' : 'unconfigured',
      defaultModel: getGroqModelName(),
      models,
    });
  });

  app.get('/api/maps/neighborhood-photos', async (req, res) => {
    const rawNeighborhood =
      typeof req.query.neighborhood === 'string'
        ? req.query.neighborhood.trim().slice(0, 140)
        : '';

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const coordinates =
      Number.isFinite(lat) && Number.isFinite(lng)
        ? { latitude: lat, longitude: lng }
        : null;

    try {
      const photos = await getNeighborhoodPhotos(rawNeighborhood, coordinates);
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json(photos);
    } catch {
      res.json({ source: 'fallback', hero: null, dining: null, parks: null });
    }
  });

  app.get('/api/maps/reverse-geocode', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    try {
      const result = await reverseGeocodePostalArea(lat, lng);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Unable to resolve postal area right now.' });
    }
  });

  app.get('/api/weather', async (req, res) => {
    const rawNeighborhood =
      typeof req.query.neighborhood === 'string'
        ? req.query.neighborhood.trim().slice(0, 140)
        : '';
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const coordinates =
      Number.isFinite(lat) && Number.isFinite(lng)
        ? { latitude: lat, longitude: lng }
        : null;

    try {
      const weather = await getWeekendWeather(rawNeighborhood, coordinates);
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json(weather);
    } catch {
      res.json(null);
    }
  });

  app.post('/api/maps/geocode-stops', async (req, res) => {
    const body = req.body as {
      stops?: Array<{ id?: unknown; title?: unknown }>;
      neighborhood?: unknown;
      coordinates?: { latitude?: unknown; longitude?: unknown } | null;
    } | null;

    const rawStops = Array.isArray(body?.stops) ? body.stops : [];
    const stops = rawStops
      .filter(
        (s): s is { id: string; title: string } =>
          Boolean(s && typeof s.id === 'string' && typeof s.title === 'string')
      )
      .slice(0, 10);

    const neighborhood =
      typeof body?.neighborhood === 'string' ? body.neighborhood.slice(0, 140) : '';
    const lat = Number(body?.coordinates?.latitude);
    const lng = Number(body?.coordinates?.longitude);
    const bias =
      Number.isFinite(lat) && Number.isFinite(lng)
        ? { latitude: lat, longitude: lng }
        : null;

    try {
      const { coordsById, areaCenter } = await geocodeItineraryStops(stops, neighborhood, bias);
      res.json({ coordsById, areaCenter });
    } catch {
      res.json({ coordsById: {}, areaCenter: null });
    }
  });

  // Server-enforced rate limiting for sign-in, sign-up, Google auth, and password reset attempts
  app.post('/api/auth/rate-limit', (req, res) => {
    const body = req.body as { email?: unknown; action?: unknown } | undefined;
    const email = typeof body?.email === 'string' ? body.email.slice(0, 254) : undefined;
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = consumeAuthAttempt(clientIp, email);

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      res.status(429).json({
        allowed: false,
        error: `Too many authentication attempts. Please try again in ${formatRetryDuration(result.retryAfterSeconds)}.`,
        retryAfterSeconds: result.retryAfterSeconds,
        rateLimit: result.info,
      });
      return;
    }

    res.json({
      allowed: true,
      rateLimit: result.info,
    });
  });

  // Authenticated per-user hourly quota status (read-only)
  app.get('/api/concierge/rate-limit', async (req, res) => {
    try {
      const user = await verifyRequestUser(req);
      const token = req.headers.authorization?.slice('Bearer '.length).trim();
      const rateLimit = await getPersistentUserChatQuota(user.uid, token);
      res.json({ rateLimit });
    } catch (error) {
      if (error instanceof AuthHttpError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      res.status(401).json({ error: 'Authentication required.' });
    }
  });

  app.post('/api/concierge/chat', async (req, res) => {
    try {
      const user = await verifyRequestUser(req);
      const token = req.headers.authorization?.slice('Bearer '.length).trim();
      const parsed = parseChatPayload(req.body as Partial<ConciergeChatRequest>);
      if (parsed.error || !parsed.payload) {
        res.status(400).json({ error: parsed.error || 'Invalid request.' });
        return;
      }

      const quotaCheck = await consumePersistentUserChatQuota(user.uid, token);
      if (!quotaCheck.allowed) {
        res.setHeader('Retry-After', String(quotaCheck.retryAfterSeconds));
        res.status(429).json({
          error: `You've reached your limit of ${CHAT_REQUESTS_PER_HOUR} requests per hour. Please try again in ${formatRetryDuration(quotaCheck.retryAfterSeconds)}.`,
          rateLimit: quotaCheck.info,
        });
        return;
      }

      const result = await runGroqConciergeTurn(parsed.payload);
      res.json({
        ...result,
        rateLimit: quotaCheck.info,
      });
    } catch (error) {
      if (error instanceof AuthHttpError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      const mapped = mapChatUpstreamError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/concierge/chat/stream', async (req, res) => {
    let streamStarted = false;
    const sendEvent = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const user = await verifyRequestUser(req);
      const token = req.headers.authorization?.slice('Bearer '.length).trim();
      const parsed = parseChatPayload(req.body as Partial<ConciergeChatRequest>);
      if (parsed.error || !parsed.payload) {
        res.status(400).json({ error: parsed.error || 'Invalid request.' });
        return;
      }

      const quotaCheck = await consumePersistentUserChatQuota(user.uid, token);
      if (!quotaCheck.allowed) {
        res.setHeader('Retry-After', String(quotaCheck.retryAfterSeconds));
        res.status(429).json({
          error: `You've reached your limit of ${CHAT_REQUESTS_PER_HOUR} requests per hour. Please try again in ${formatRetryDuration(quotaCheck.retryAfterSeconds)}.`,
          rateLimit: quotaCheck.info,
        });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
      streamStarted = true;

      sendEvent('meta', {
        provider: 'groq',
        model: parsed.payload.model || getGroqModelName(),
        rateLimit: quotaCheck.info,
      });

      const result = await streamGroqConciergeTurn(parsed.payload, {
        onDelta: (delta) => {
          sendEvent('delta', { text: delta });
        },
      });

      sendEvent('done', result);
      res.end();
    } catch (error) {
      if (!streamStarted) {
        if (error instanceof AuthHttpError) {
          res.status(error.status).json({ error: error.message });
          return;
        }
        const mapped = mapChatUpstreamError(error);
        res.status(mapped.status).json({ error: mapped.message });
        return;
      }

      const mapped = mapChatUpstreamError(error);
      sendEvent('error', { error: mapped.message });
      res.end();
    }
  });

  return app;
}
