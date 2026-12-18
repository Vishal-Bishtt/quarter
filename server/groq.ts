import type {
  ConciergeChatRequest,
  ConciergeChatResponse,
  GroqModelOption,
  GroundedPlace,
  WeekendBrief,
} from '../src/types/concierge.ts';
import { resolveVenuePlaces } from './maps.ts';

const GROQ_CHAT_COMPLETIONS_URL =
  'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';
const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';
const REQUEST_TIMEOUT_MS = 30_000;
const MODELS_CACHE_TTL_MS = 10 * 60 * 1000;

export const CURATED_GROQ_MODELS: GroqModelOption[] = [
  { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile' },
  { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant' },
  { id: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'Llama 4 Scout 17B' },
  { id: 'qwen/qwen3-32b', label: 'Qwen 3 32B' },
  { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B' },
  { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B' },
];

let cachedModels: { expiresAt: number; models: GroqModelOption[] } | null = null;

const NON_CHAT_MODEL_PATTERN =
  /whisper|tts|playai|guard|prompt-guard|safeguard|embed|orpheus|allam/i;

function formatModelLabel(id: string): string {
  const known = CURATED_GROQ_MODELS.find((m) => m.id === id);
  if (known) return known.label;
  const cleaned = id.includes('/') ? id.split('/').slice(1).join(' ') : id;
  return cleaned
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^gpt$/i.test(part)) return 'GPT';
      if (/^oss$/i.test(part)) return 'OSS';
      if (/^\d+[bB]$/.test(part)) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function isValidModelId(model: string): boolean {
  return /^[a-zA-Z0-9._:/-]{2,100}$/.test(model);
}

const GROUP_LABELS: Record<WeekendBrief['groupSize'], string> = {
  solo: '1 person (solo outing)',
  couple: '2 people',
  small: '3 to 5 people (small group)',
  large: '6 or more people (large group — prioritize places with space or reservations)',
};

const BUDGET_LABELS: Record<string, string> = {
  '₹': 'Budget-friendly (₹ — under ₹500 per person, casual eateries, free parks and walks)',
  '₹₹': 'Moderate (₹₹ — roughly ₹500–₹1,500 per person, neighborhood favorites)',
  '₹₹₹': 'Upscale (₹₹₹ — roughly ₹1,500–₹3,500 per person, destination dining and curated activities)',
  '₹₹₹₹': 'Splurge (₹₹₹₹ — ₹3,500+ per person, fine dining and special occasion experiences)',
};

function buildSystemInstruction(
  brief: WeekendBrief,
  savedPlaces: ConciergeChatRequest['savedPlaces'],
  weatherSummary?: string
): string {
  const neighborhoodLine = brief.neighborhood.trim()
    ? brief.neighborhood.trim()
    : brief.coordinates
      ? `Near coordinates ${brief.coordinates.latitude.toFixed(4)}, ${brief.coordinates.longitude.toFixed(4)}`
      : 'Not specified yet (ask the user which neighborhood or city they are exploring if not stated in their message)';

  const focusLine =
    brief.focuses.length > 0
      ? brief.focuses.join(', ')
      : 'Restaurants, parks, coffee, and neighborhood activities';

  const notesLine =
    brief.notes.length > 0 ? brief.notes.join(', ') : 'None specified';

  const budgetLine =
    typeof brief.budgetAmount === 'number'
      ? `₹${brief.budgetAmount.toLocaleString('en-IN')}${brief.budgetAmount >= 5000 ? '+' : ''} per person (${BUDGET_LABELS[brief.budget] || BUDGET_LABELS['₹₹']})`
      : BUDGET_LABELS[brief.budget] || BUDGET_LABELS['₹₹'];

  const savedLine =
    savedPlaces.length > 0
      ? savedPlaces
          .map((item) => `- ${item.title} (${item.day}, ${item.slot})`)
          .join('\n')
      : 'No places pinned yet.';

  return [
    'You are Quarter, a thoughtful, well-informed local weekend concierge who helps people plan memorable neighborhood weekends.',
    '',
    'ACTIVE WEEKEND BRIEF:',
    `- Neighborhood / Area: ${neighborhoodLine}`,
    `- Group size: ${GROUP_LABELS[brief.groupSize]}`,
    `- Budget tier: ${budgetLine}`,
    `- Focus areas: ${focusLine}`,
    `- Timing window: ${brief.window}`,
    `- Practical preferences: ${notesLine}`,
    ...(weatherSummary ? [`- Weekend weather forecast: ${weatherSummary}`] : []),
    '',
    'ALREADY PINNED TO THEIR WEEKEND PLAN:',
    savedLine,
    '',
    'CONCIERGE GUIDELINES:',
    '1. Recommend well-known, realistic restaurants, parks, cafes, museums, markets, and local activities matching the neighborhood, group size, and budget tier. Always express estimated costs in Indian Rupees (₹). Remind the user to double-check current hours before heading out.',
    '2. Tailor every recommendation explicitly to their neighborhood (and prioritize places within or immediately around the specified postal/PIN code when one is provided), group size (mention seating/reservation practicality for larger groups or cozy spots for 1–2), budget tier, and weekend weather forecast (favoring indoor/covered spots if rain is likely or shaded/breezy walks in warm weather).',
    '3. Write in crisp, editorial, human prose: explain why each venue fits this brief, practical timing or ordering tips, and approximate walkability/flow between stops.',
    '4. Format responses cleanly in plain Markdown using numbered venue headings like `### 1. **Venue Name** – Category` followed by concise bullet points (`*Why:*`, `*Tip:*`, `*Budget:*`). NEVER output Markdown tables (no pipe `|` tables) and NEVER use raw HTML tags (such as `<br>`, `<b>`, `<i>`).',
    '5. When places are already pinned in their Weekend Plan, avoid duplicating them unless they ask to refine or sequence their plan—instead suggest complementary nearby stops.',
    '6. Keep responses focused and easy to read (typically 3 to 5 strong recommendations per turn unless the user asks for a full Saturday–Sunday schedule). End with one brief, helpful follow-up question or refinement suggestion.',
  ].join('\n');
}

interface GroqChatResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
    type?: string;
    code?: string | number;
  };
}

class GroqUpstreamError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const status = (error as { status?: number })?.status;
      const isRetryable =
        status === 500 || status === 502 || status === 503 || status === 504;
      if (!isRetryable || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}

export function isGroqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

export function getGroqModelName(): string {
  const configured = process.env.GROQ_MODEL?.trim();
  if (configured && isValidModelId(configured)) {
    return configured;
  }
  return DEFAULT_GROQ_MODEL;
}

export async function getAvailableGroqModels(): Promise<GroqModelOption[]> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  const defaultModel = getGroqModelName();

  if (!apiKey) {
    return ensureDefaultIncluded(CURATED_GROQ_MODELS, defaultModel);
  }

  if (cachedModels && Date.now() < cachedModels.expiresAt) {
    return cachedModels.models;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const res = await fetch(GROQ_MODELS_URL, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
      });

      if (!res.ok) {
        return ensureDefaultIncluded(CURATED_GROQ_MODELS, defaultModel);
      }

      const data = (await res.json()) as {
        data?: Array<{ id?: string; active?: boolean }>;
      };

      const liveIds = (data.data || [])
        .filter(
          (item) =>
            item &&
            typeof item.id === 'string' &&
            item.active !== false &&
            !NON_CHAT_MODEL_PATTERN.test(item.id)
        )
        .map((item) => item.id as string);

      if (liveIds.length === 0) {
        return ensureDefaultIncluded(CURATED_GROQ_MODELS, defaultModel);
      }

      const priorityOrder = new Map(
        CURATED_GROQ_MODELS.map((m, idx) => [m.id, idx])
      );

      liveIds.sort((a, b) => {
        const pa = priorityOrder.has(a) ? (priorityOrder.get(a) as number) : 999;
        const pb = priorityOrder.has(b) ? (priorityOrder.get(b) as number) : 999;
        if (pa !== pb) return pa - pb;
        return a.localeCompare(b);
      });

      const options = ensureDefaultIncluded(
        liveIds.map((id) => ({ id, label: formatModelLabel(id) })),
        defaultModel
      );

      cachedModels = {
        expiresAt: Date.now() + MODELS_CACHE_TTL_MS,
        models: options,
      };

      return options;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return ensureDefaultIncluded(CURATED_GROQ_MODELS, defaultModel);
  }
}

function ensureDefaultIncluded(
  list: GroqModelOption[],
  defaultModel: string
): GroqModelOption[] {
  if (list.some((m) => m.id === defaultModel)) {
    return list;
  }
  return [{ id: defaultModel, label: formatModelLabel(defaultModel) }, ...list];
}

function prepareGroqRequest(payload: ConciergeChatRequest) {
  const apiKey = process.env.GROQ_API_KEY?.trim();

  if (!apiKey) {
    throw new GroqUpstreamError(
      'GROQ_API_KEY is not configured. Please add it in Settings > Secrets.',
      503
    );
  }

  const requestedModel =
    typeof payload.model === 'string' ? payload.model.trim() : '';
  const model =
    requestedModel && isValidModelId(requestedModel)
      ? requestedModel
      : getGroqModelName();

  const sanitizedHistory = (payload.history || [])
    .filter(
      (entry) =>
        entry &&
        (entry.role === 'user' || entry.role === 'model') &&
        typeof entry.text === 'string' &&
        entry.text.trim().length > 0
    )
    .slice(-16)
    .map((entry) => ({
      role: entry.role === 'model' ? ('assistant' as const) : ('user' as const),
      content: entry.text.slice(0, 6000),
    }));

  const messages = [
    {
      role: 'system' as const,
      content: buildSystemInstruction(
        payload.brief,
        payload.savedPlaces || [],
        payload.weatherSummary
      ),
    },
    ...sanitizedHistory,
    {
      role: 'user' as const,
      content: payload.message.slice(0, 4000),
    },
  ];

  return { apiKey, model, messages };
}

async function finalizeGroqResponse(
  rawText: string,
  payload: ConciergeChatRequest,
  model: string
): Promise<ConciergeChatResponse> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new GroqUpstreamError(
      'Groq returned an empty response. Please try again.',
      502
    );
  }

  const text = sanitizeModelMarkdown(trimmed);

  let places: GroundedPlace[] = [];
  try {
    const venueNames = extractVenueNames(text);
    if (venueNames.length > 0) {
      places = await resolveVenuePlaces(
        venueNames,
        payload.brief.neighborhood,
        payload.brief.coordinates
      );
    }
  } catch {
    places = [];
  }

  return {
    text,
    places,
    provider: 'groq',
    model,
  };
}

export async function runGroqConciergeTurn(
  payload: ConciergeChatRequest
): Promise<ConciergeChatResponse> {
  const { apiKey, model, messages } = prepareGroqRequest(payload);

  const data = await withRetry(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          stream: false,
        }),
        signal: controller.signal,
      });

      const rawText = await response.text();
      let parsed: GroqChatResponse = {};
      try {
        parsed = rawText ? (JSON.parse(rawText) as GroqChatResponse) : {};
      } catch {
        parsed = {};
      }

      if (!response.ok) {
        const upstreamMessage =
          parsed.error?.message ||
          `Groq API request failed with status ${response.status}.`;
        throw new GroqUpstreamError(upstreamMessage, response.status);
      }

      return parsed;
    } finally {
      clearTimeout(timer);
    }
  });

  const rawText = data.choices?.[0]?.message?.content ?? '';
  return finalizeGroqResponse(rawText, payload, model);
}

export async function streamGroqConciergeTurn(
  payload: ConciergeChatRequest,
  handlers: { onDelta: (chunk: string) => void }
): Promise<ConciergeChatResponse> {
  const { apiKey, model, messages } = prepareGroqRequest(payload);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
      }),
      signal: controller.signal,
    });

    if (!response.ok || !response.body) {
      const rawErr = await response.text().catch(() => '');
      let parsedErr: GroqChatResponse = {};
      try {
        parsedErr = rawErr ? (JSON.parse(rawErr) as GroqChatResponse) : {};
      } catch {
        parsedErr = {};
      }
      const upstreamMessage =
        parsedErr.error?.message ||
        `Groq API request failed with status ${response.status}.`;
      throw new GroqUpstreamError(upstreamMessage, response.status);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulated = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;

        try {
          const parsed = JSON.parse(dataStr) as {
            choices?: Array<{ delta?: { content?: string | null } }>;
          };
          const delta = parsed.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            accumulated += delta;
            handlers.onDelta(delta);
          }
        } catch {
          // Ignore malformed partial SSE frames
        }
      }
    }

    return await finalizeGroqResponse(accumulated, payload, model);
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeModelMarkdown(markdown: string): string {
  const normalized = markdown
    .replace(/<\/?(?:b|strong)>/gi, '**')
    .replace(/<\/?(?:i|em)>/gi, '*')
    .replace(/<\/?(?:p|div|span)(?:\s+[^>]*)?>/gi, '')
    .replace(/<hr\s*\/?>/gi, '\n---\n');

  return normalized
    .split(/\r?\n/)
    .map((line) =>
      line.trimStart().startsWith('|')
        ? line.replace(/<br\s*\/?>/gi, ' · ')
        : line.replace(/<br\s*\/?>/gi, '  \n')
    )
    .join('\n');
}

const GENERIC_HEADING_PATTERN =
  /^(saturday|sunday|full weekend|weekend|morning|afternoon|evening|budget|tips?|pro tips?|summary|overview|getting around|notes?|follow[- ]?up|recommendations?|itinerary|day \d+|saturday detail|sunday detail|route|plan|why this order works|key practical points|quick practical checklist|practical checklist|logistics|timing|cost|distance|walkability|reminder|quick reminder|backups?|alternatives?)$/i;

const NON_VENUE_PREFIX_PATTERN =
  /^(why\b|quick\b|key\b|budget[- ]friendly\b|morning\s+market|afternoon\s+activity|evening\s+activity|getting\s+around|practical\b|optional\b|free\s+time|note:|reminder:)/i;

export function extractVenueNames(markdown: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  const lines = markdown.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Match numbered headings, numbered bold titles, or ### Venue headings
    const numberedMatch = line.match(
      /^(?:#{1,4}\s*)?(?:\*\*\s*)?(\d+)\.\s+(?:\*\*)?(.+)$/
    );
    const headingMatch = !numberedMatch
      ? line.match(/^#{2,4}\s+(.+)$/)
      : null;

    let candidate = numberedMatch?.[2] ?? headingMatch?.[1] ?? '';
    if (!candidate) continue;

    // Strip bold/italic/link markdown wrappers
    candidate = candidate
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*/g, '')
      .replace(/__/g, '')
      .trim();

    // Split off trailing category/subtitle (e.g., "The Hole in the Wall Café – Breakfast & Coffee")
    candidate = candidate.split(/\s+[–—-]\s+|\s*:\s+/)[0].trim();

    // Remove trailing parenthetical descriptors like "(mini-theatre)" only if very long, keep short ones clean
    candidate = candidate.replace(/^["'`]+|["'`]+$/g, '').trim();

    if (
      candidate.length < 3 ||
      candidate.length > 75 ||
      GENERIC_HEADING_PATTERN.test(candidate) ||
      NON_VENUE_PREFIX_PATTERN.test(candidate)
    ) {
      continue;
    }

    const key = candidate.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(candidate);
      if (names.length >= 6) break;
    }
  }

  return names;
}
