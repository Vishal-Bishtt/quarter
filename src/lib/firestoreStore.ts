import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  BudgetTier,
  ChatMessage,
  ChatSessionRecord,
  ItineraryItem,
  WeekendBrief,
} from '../types/concierge.ts';
import { OperationType, db, handleFirestoreError } from './firebase.ts';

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
        return placeObj;
      });
    }
    return clean;
  });
}

function toEpochMs(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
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
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    const data = snap.data();
    const rawBrief = (data.brief as Partial<WeekendBrief> | undefined) ?? {};
    const normalizedBudget =
      (rawBrief.budget && LEGACY_BUDGET_MAP[rawBrief.budget]) || defaultBrief.budget;

    return {
      brief: {
        ...defaultBrief,
        ...rawBrief,
        budget: normalizedBudget,
      },
      itinerary: Array.isArray(data.itinerary)
        ? (data.itinerary as ItineraryItem[])
        : [],
    };
  }

  const initialPayload = {
    uid,
    email: (user.email ?? '').slice(0, MAX_EMAIL_LEN),
    displayName: (user.displayName ?? user.email?.split('@')[0] ?? 'Quarter Guest').slice(
      0,
      MAX_DISPLAY_NAME_LEN
    ),
    brief: sanitizeBrief(defaultBrief),
    itinerary: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(userRef, initialPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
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
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    await updateDoc(userRef, {
      email: email.slice(0, MAX_EMAIL_LEN),
      displayName: displayName.slice(0, MAX_DISPLAY_NAME_LEN),
      brief: sanitizeBrief(brief),
      itinerary: sanitizeItinerary(itinerary),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function loadRecentChats(uid: string): Promise<ChatSessionRecord[]> {
  if (!VALID_ID_REGEX.test(uid)) return [];
  const chatsPath = `users/${uid}/chats`;

  try {
    const q = query(
      collection(db, 'users', uid, 'chats'),
      where('userId', '==', uid),
      limit(15)
    );
    const snap = await getDocs(q);
    const sessions: ChatSessionRecord[] = snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        userId: String(data.userId ?? uid),
        title: String(data.title ?? 'Weekend chat'),
        briefSummary: String(data.briefSummary ?? ''),
        messages: Array.isArray(data.messages) ? (data.messages as ChatMessage[]) : [],
        createdAtMs: toEpochMs(data.createdAt),
        updatedAtMs: toEpochMs(data.updatedAt),
      };
    });

    sessions.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return sessions.slice(0, MAX_STORED_CHATS);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, chatsPath);
  }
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
  const chatPath = `users/${uid}/chats/${params.id}`;
  const chatRef = doc(db, 'users', uid, 'chats', params.id);

  const safeTitle = (params.title.trim() || 'Weekend chat').slice(0, MAX_TITLE_LEN);
  const safeBriefSummary = params.briefSummary.slice(0, MAX_BRIEF_SUMMARY_LEN);
  const safeMessages = sanitizeMessages(params.messages);

  if (params.isNew) {
    try {
      await setDoc(chatRef, {
        id: params.id,
        userId: uid,
        title: safeTitle,
        briefSummary: safeBriefSummary,
        messages: safeMessages,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, chatPath);
    }

    await pruneExcessChats(uid, params.id);
  } else {
    try {
      await updateDoc(chatRef, {
        title: safeTitle,
        briefSummary: safeBriefSummary,
        messages: safeMessages,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, chatPath);
    }
  }
}

async function pruneExcessChats(uid: string, keepChatId: string): Promise<void> {
  const chatsPath = `users/${uid}/chats`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chats'),
      where('userId', '==', uid),
      limit(15)
    );
    const snap = await getDocs(q);
    if (snap.docs.length <= MAX_STORED_CHATS) return;

    const sorted = snap.docs
      .map((d) => ({
        id: d.id,
        updatedAtMs: toEpochMs(d.data().updatedAt),
      }))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);

    const toKeep = new Set<string>([keepChatId]);
    for (const item of sorted) {
      if (toKeep.size >= MAX_STORED_CHATS) break;
      toKeep.add(item.id);
    }

    const toDelete = sorted.filter((item) => !toKeep.has(item.id));
    await Promise.all(
      toDelete.map((item) => deleteDoc(doc(db, 'users', uid, 'chats', item.id)))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, chatsPath);
  }
}

export async function deleteChatSession(uid: string, chatId: string): Promise<void> {
  if (!VALID_ID_REGEX.test(uid) || !VALID_ID_REGEX.test(chatId)) return;
  const chatPath = `users/${uid}/chats/${chatId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'chats', chatId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, chatPath);
  }
}
