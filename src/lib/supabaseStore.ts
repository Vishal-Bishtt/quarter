import type { User } from '@supabase/supabase-js';
import type {
  BudgetTier,
  ChatMessage,
  ChatSessionRecord,
  ItineraryItem,
  WeekendBrief,
} from '../types/concierge.ts';
import { getUserDisplayName, supabase } from './supabase.ts';

export const MAX_STORED_CHATS = 5;
const MAX_MESSAGES_PER_CHAT = 60;
const MAX_ITINERARY_ITEMS = 40;
const MAX_TITLE_LEN = 140;
const MAX_BRIEF_SUMMARY_LEN = 240;
const MAX_EMAIL_LEN = 254;
const MAX_DISPLAY_NAME_LEN = 120;
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

const LEGACY_BUDGET_MAP: Record<string, BudgetTier> = {
  $: '₹',
  $$: '₹₹',
  $$$: '₹₹₹',
  $$$$: '₹₹₹₹',
  '₹': '₹',
  '₹₹': '₹₹',
  '₹₹₹': '₹₹₹',
  '₹₹₹₹': '₹₹₹₹',
};

function sanitizeBrief(brief: WeekendBrief): Record<string, unknown> {
  return {
    neighborhood: String(brief.neighborhood ?? '').slice(0, 140),
    coordinates: brief.coordinates
      ? {
          latitude: Number(brief.coordinates.latitude),
          longitude: Number(brief.coordinates.longitude),
        }
      : null,
    locationSource: brief.locationSource ?? 'manual',
    groupSize: brief.groupSize ?? 'couple',
    budget: LEGACY_BUDGET_MAP[brief.budget] ?? '₹₹',
    focuses: Array.isArray(brief.focuses) ? brief.focuses.slice(0, 10) : [],
    window: brief.window ?? 'Full Weekend',
    notes: Array.isArray(brief.notes) ? brief.notes.slice(0, 10) : [],
  };
}

function sanitizeItinerary(items: ItineraryItem[]): Record<string, unknown>[] {
  return items.slice(0, MAX_ITINERARY_ITEMS).map((item) => {
    const clean: Record<string, unknown> = {
      id: String(item.id).slice(0, 128),
      title: String(item.title).slice(0, 180),
      uri: String(item.uri).slice(0, 512),
      day: item.day === 'Sunday' ? 'Sunday' : 'Saturday',
      slot:
        item.slot === 'Morning' || item.slot === 'Afternoon' || item.slot === 'Evening'
          ? item.slot
          : 'Afternoon',
      note: String(item.note ?? '').slice(0, 240),
      addedAt: String(item.addedAt ?? new Date().toISOString()).slice(0, 40),
    };
    if (item.placeId) clean.placeId = String(item.placeId).slice(0, 160);
    if (item.snippet) clean.snippet = String(item.snippet).slice(0, 320);
    return clean;
  });
}

function sanitizeMessages(messages: ChatMessage[]): Record<string, unknown>[] {
  return messages.slice(-MAX_MESSAGES_PER_CHAT).map((msg) => {
    const clean: Record<string, unknown> = {
      id: String(msg.id).slice(0, 128),
      role: msg.role === 'user' ? 'user' : 'model',
      text: String(msg.text ?? '').slice(0, 8000),
      timestamp: String(msg.timestamp ?? '').slice(0, 32),
    };
    if (msg.briefSummary) {
      clean.briefSummary = String(msg.briefSummary).slice(0, MAX_BRIEF_SUMMARY_LEN);
    }
    if (msg.provider) {
      clean.provider = msg.provider;
    }
    if (msg.error) {
      clean.error = true;
    }
    if (Array.isArray(msg.places) && msg.places.length > 0) {
      clean.places = msg.places.slice(0, 12).map((p) => {
        const placeObj: Record<string, unknown> = {
          id: String(p.id).slice(0, 128),
          title: String(p.title).slice(0, 180),
          uri: String(p.uri).slice(0, 512),
          reviewSnippets: Array.isArray(p.reviewSnippets)
            ? p.reviewSnippets.slice(0, 3).map((s) => {
                const snip: Record<string, unknown> = {
                  text: String(s.text ?? '').slice(0, 280),
                };
                if (s.uri) snip.uri = String(s.uri).slice(0, 512);
                if (s.author) snip.author = String(s.author).slice(0, 80);
                return snip;
              })
            : [],
        };
        if (p.placeId) placeObj.placeId = String(p.placeId).slice(0, 160);
        if (p.imageUrl) placeObj.imageUrl = String(p.imageUrl).slice(0, 1024);
        if (p.address) placeObj.address = String(p.address).slice(0, 200);
        if (typeof p.rating === 'number' && Number.isFinite(p.rating)) {
          placeObj.rating = p.rating;
        }
        return placeObj;
      });
    }
    return clean;
  });
}

function toEpochMs(value: unknown): number {
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.now();
}

export function deriveChatTitle(messages: ChatMessage[], fallback = 'Weekend chat'): string {
  const firstUser = messages.find((m) => m.role === 'user' && m.text.trim().length > 0);
  if (!firstUser) return fallback;
  const normalized = firstUser.text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= 56) return normalized;
  return `${normalized.slice(0, 55).trimEnd()}…`;
}

export async function ensureUserProfile(
  user: User,
  defaultBrief: WeekendBrief
): Promise<{ brief: WeekendBrief; itinerary: ItineraryItem[] }> {
  const uid = user.id;

  const { data: existing, error: selectError } = await supabase
    .from('user_profiles')
    .select('brief, itinerary')
    .eq('id', uid)
    .maybeSingle();

  if (selectError) {
    throw new Error(selectError.message);
  }

  if (existing) {
    const rawBrief = (existing.brief as Partial<WeekendBrief> | null) ?? {};
    const normalizedBudget =
      (rawBrief.budget && LEGACY_BUDGET_MAP[rawBrief.budget]) || defaultBrief.budget;
    const isLegacyDefault =
      rawBrief.neighborhood === 'West Village, New York' &&
      rawBrief.locationSource === 'preset';

    return {
      brief: {
        ...defaultBrief,
        ...rawBrief,
        ...(isLegacyDefault
          ? {
              neighborhood: defaultBrief.neighborhood,
              coordinates: defaultBrief.coordinates,
            }
          : {}),
        budget: normalizedBudget,
      },
      itinerary: Array.isArray(existing.itinerary)
        ? (existing.itinerary as ItineraryItem[])
        : [],
    };
  }

  const initialPayload = {
    id: uid,
    email: (user.email ?? '').slice(0, MAX_EMAIL_LEN),
    display_name: getUserDisplayName(user).slice(0, MAX_DISPLAY_NAME_LEN),
    brief: sanitizeBrief(defaultBrief),
    itinerary: [],
  };

  const { error: insertError } = await supabase
    .from('user_profiles')
    .upsert(initialPayload, { onConflict: 'id' });

  if (insertError) {
    throw new Error(insertError.message);
  }

  return {
    brief: defaultBrief,
    itinerary: [],
  };
}

export async function saveUserWorkspace(
  uid: string,
  email: string,
  displayName: string,
  brief: WeekendBrief,
  itinerary: ItineraryItem[]
): Promise<void> {
  if (!VALID_ID_REGEX.test(uid)) return;

  const { error } = await supabase
    .from('user_profiles')
    .update({
      email: email.slice(0, MAX_EMAIL_LEN),
      display_name: displayName.slice(0, MAX_DISPLAY_NAME_LEN),
      brief: sanitizeBrief(brief),
      itinerary: sanitizeItinerary(itinerary),
    })
    .eq('id', uid);

  if (error) {
    throw new Error(error.message);
  }
}

export async function loadRecentChats(uid: string): Promise<ChatSessionRecord[]> {
  if (!VALID_ID_REGEX.test(uid)) return [];

  const { data, error } = await supabase
    .from('chat_sessions')
    .select('id, user_id, title, brief_summary, messages, created_at, updated_at')
    .eq('user_id', uid)
    .order('updated_at', { ascending: false })
    .limit(MAX_STORED_CHATS);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id: String(row.id),
    userId: String(row.user_id ?? uid),
    title: String(row.title ?? 'Weekend chat'),
    briefSummary: String(row.brief_summary ?? ''),
    messages: Array.isArray(row.messages) ? (row.messages as ChatMessage[]) : [],
    createdAtMs: toEpochMs(row.created_at),
    updatedAtMs: toEpochMs(row.updated_at),
  }));
}

export async function upsertChatSession(
  uid: string,
  params: {
    id: string;
    title: string;
    briefSummary: string;
    messages: ChatMessage[];
    isNew: boolean;
  }
): Promise<void> {
  if (!VALID_ID_REGEX.test(uid) || !VALID_ID_REGEX.test(params.id)) return;

  const safeTitle = (params.title.trim() || 'Weekend chat').slice(0, MAX_TITLE_LEN);
  const safeBriefSummary = params.briefSummary.slice(0, MAX_BRIEF_SUMMARY_LEN);
  const safeMessages = sanitizeMessages(params.messages);

  if (params.isNew) {
    const { error } = await supabase.from('chat_sessions').insert({
      id: params.id,
      user_id: uid,
      title: safeTitle,
      brief_summary: safeBriefSummary,
      messages: safeMessages,
    });

    if (error) {
      throw new Error(error.message);
    }

    await pruneExcessChats(uid, params.id);
  } else {
    const { error } = await supabase
      .from('chat_sessions')
      .update({
        title: safeTitle,
        brief_summary: safeBriefSummary,
        messages: safeMessages,
      })
      .eq('id', params.id)
      .eq('user_id', uid);

    if (error) {
      throw new Error(error.message);
    }
  }
}

async function pruneExcessChats(uid: string, keepChatId: string): Promise<void> {
  const { data, error } = await supabase
    .from('chat_sessions')
    .select('id, updated_at')
    .eq('user_id', uid)
    .order('updated_at', { ascending: false })
    .limit(15);

  if (error || !data || data.length <= MAX_STORED_CHATS) return;

  const toKeep = new Set<string>([keepChatId]);
  for (const row of data) {
    if (toKeep.size >= MAX_STORED_CHATS) break;
    toKeep.add(String(row.id));
  }

  const toDeleteIds = data
    .map((row) => String(row.id))
    .filter((id) => !toKeep.has(id));

  if (toDeleteIds.length === 0) return;

  await supabase
    .from('chat_sessions')
    .delete()
    .eq('user_id', uid)
    .in('id', toDeleteIds);
}

export async function deleteChatSession(uid: string, chatId: string): Promise<void> {
  if (!VALID_ID_REGEX.test(uid) || !VALID_ID_REGEX.test(chatId)) return;

  const { error } = await supabase
    .from('chat_sessions')
    .delete()
    .eq('id', chatId)
    .eq('user_id', uid);

  if (error) {
    throw new Error(error.message);
  }
}
