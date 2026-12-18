import type { User } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { BriefSidebar } from './components/BriefSidebar.tsx';
import { ConciergeThread } from './components/ConciergeThread.tsx';
import { ItineraryPanel } from './components/ItineraryPanel.tsx';
import { MobileBottomNav, TopBar, type ActivePanel } from './components/TopBar.tsx';

const AuthPage = lazy(() =>
  import('./components/AuthPage.tsx').then((m) => ({ default: m.AuthPage }))
);
const WelcomeSplash = lazy(() =>
  import('./components/WelcomeSplash.tsx').then((m) => ({ default: m.WelcomeSplash }))
);
const SharedPlanView = lazy(() =>
  import('./components/SharedPlanView.tsx').then((m) => ({ default: m.SharedPlanView }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette.tsx').then((m) => ({ default: m.CommandPalette }))
);

function getShareIdFromPath(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/plan\/([a-zA-Z0-9_-]{8,32})\/?$/);
  return match ? match[1] : null;
}

import { DEFAULT_BRIEF, formatBriefSummary, getGroupSummary } from './data/presets.ts';
import { getUserDisplayName, supabase } from './lib/supabase.ts';
import {
  MAX_STORED_CHATS,
  createSharedPlan,
  deleteChatSession,
  deriveChatTitle,
  ensureUserProfile,
  loadRecentChats,
  saveUserWorkspace,
  upsertChatSession,
} from './lib/supabaseStore.ts';
import type {
  BudgetTier,
  ChatMessage,
  ChatSessionRecord,
  ConciergeChatResponse,
  ConciergeConfigResponse,
  ConciergeProvider,
  GroqModelOption,
  GroupSizeOption,
  GroundedPlace,
  ItineraryItem,
  PlanDay,
  PlanSlot,
  RateLimitInfo,
  ThemeMode,
  WeekendBrief,
  WeekendWeatherResponse,
} from './types/concierge.ts';

const STORAGE_KEYS = {
  model: 'quarter_groq_model_v1',
  theme: 'quarter_theme_v1',
  welcomeSeen: 'quarter_welcome_seen_v1',
} as const;

const FALLBACK_MODELS: GroqModelOption[] = [
  { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B' },
];

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadInitialTheme(): ThemeMode {
  const stored = loadStored<string | null>(STORAGE_KEYS.theme, null);
  if (stored === 'dark' || stored === 'light') {
    return stored;
  }
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);

  const [brief, setBrief] = useState<WeekendBrief>(DEFAULT_BRIEF);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [itinerary, setItinerary] = useState<ItineraryItem[]>([]);
  const [chatHistory, setChatHistory] = useState<ChatSessionRecord[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [activePanel, setActivePanel] = useState<ActivePanel>('concierge');
  const [isLoading, setIsLoading] = useState(false);
  const [activeProvider, setActiveProvider] = useState<ConciergeProvider | null>(null);
  const [weather, setWeather] = useState<WeekendWeatherResponse | null>(null);
  const [availableModels, setAvailableModels] = useState<GroqModelOption[]>(FALLBACK_MODELS);
  const [selectedModel, setSelectedModel] = useState<string>(() =>
    loadStored<string>(STORAGE_KEYS.model, 'openai/gpt-oss-120b')
  );
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(STORAGE_KEYS.welcomeSeen) !== '1';
    } catch {
      return true;
    }
  });

  const hydratedUidRef = useRef<string | null>(null);
  const lastSavedWorkspaceRef = useRef<string>('');

  const handleDismissWelcome = useCallback(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEYS.welcomeSeen, '1');
    } catch {
      // Ignore storage quota errors
    }
    setShowWelcome(false);
  }, []);

  // Theme class sync
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  // Model preference sync
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.model, JSON.stringify(selectedModel));
    } catch {
      // Ignore storage quota errors
    }
  }, [selectedModel]);

  // Subscribe to Supabase Auth state
  useEffect(() => {
    let active = true;

    const applySessionUser = (user: User | null) => {
      if (!active) return;
      setCurrentUser(user);
      setEmailVerified(Boolean(user?.email_confirmed_at || user?.confirmed_at));
      setAuthReady(true);

      if (!user) {
        hydratedUidRef.current = null;
        lastSavedWorkspaceRef.current = '';
        setBrief(DEFAULT_BRIEF);
        setItinerary([]);
        setMessages([]);
        setChatHistory([]);
        setActiveChatId(null);
        setRateLimit(null);
        setWorkspaceLoading(false);
      }
    };

    void supabase.auth.getSession().then(({ data }) => {
      applySessionUser(data.session?.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true);
      }
      applySessionUser(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Fetch public concierge config (provider & models)
  useEffect(() => {
    let active = true;
    fetch('/api/concierge/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ConciergeConfigResponse | null) => {
        if (!active || !data) return;
        if (data.provider && data.provider !== 'unconfigured') {
          setActiveProvider(data.provider);
        }
        if (Array.isArray(data.models) && data.models.length > 0) {
          setAvailableModels(data.models);
          setSelectedModel((current) =>
            data.models.some((m) => m.id === current)
              ? current
              : data.defaultModel || data.models[0].id
          );
        }
      })
      .catch(() => {
        // Ignore transient config check failures
      });
    return () => {
      active = false;
    };
  }, []);

  // Fetch weekend weather forecast when neighborhood or coordinates change
  useEffect(() => {
    const area = brief.neighborhood.trim();
    if (!area && !brief.coordinates) {
      setWeather(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (area) params.set('neighborhood', area);
      if (brief.coordinates) {
        params.set('lat', String(brief.coordinates.latitude));
        params.set('lng', String(brief.coordinates.longitude));
      }

      fetch(`/api/weather?${params.toString()}`, { signal: controller.signal })
        .then((res) => (res.ok ? (res.json() as Promise<WeekendWeatherResponse | null>) : null))
        .then((data) => {
          setWeather(data);
        })
        .catch(() => {
          // Non-fatal weather lookup failure
        });
    }, 400);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [brief.neighborhood, brief.coordinates?.latitude, brief.coordinates?.longitude]);

  // Hydrate Supabase profile, last 5 chats, and hourly rate-limit once verified user signs in
  useEffect(() => {
    if (!currentUser || !emailVerified) return;
    if (hydratedUidRef.current === currentUser.id) return;

    let cancelled = false;
    setWorkspaceLoading(true);

    const hydrate = async () => {
      try {
        const [profile, recentChats, sessionResult] = await Promise.all([
          ensureUserProfile(currentUser, DEFAULT_BRIEF),
          loadRecentChats(currentUser.id),
          supabase.auth.getSession(),
        ]);

        if (cancelled) return;

        const accessToken = sessionResult.data.session?.access_token;

        let nextBrief = profile.brief;
        let nextItinerary = profile.itinerary;

        try {
          const clonedRaw = window.sessionStorage.getItem('quarter_cloned_plan_v1');
          if (clonedRaw) {
            window.sessionStorage.removeItem('quarter_cloned_plan_v1');
            const cloned = JSON.parse(clonedRaw) as {
              neighborhood?: string;
              budget?: BudgetTier;
              groupSize?: GroupSizeOption;
              items?: ItineraryItem[];
            };
            if (Array.isArray(cloned.items) && cloned.items.length > 0) {
              nextItinerary = cloned.items.slice(0, 40);
              if (cloned.neighborhood) {
                nextBrief = {
                  ...nextBrief,
                  neighborhood: cloned.neighborhood,
                  budget: cloned.budget ?? nextBrief.budget,
                  groupSize: cloned.groupSize ?? nextBrief.groupSize,
                  locationSource: 'manual',
                };
              }
              toast.success('Cloned weekend plan into your workspace!');
            }
          }
        } catch {
          // Ignore malformed cloned payload
        }

        setBrief(nextBrief);
        setItinerary(nextItinerary);
        setChatHistory(recentChats);
        setActiveChatId(null);
        setMessages([]);
        lastSavedWorkspaceRef.current = JSON.stringify({
          brief: nextBrief,
          itinerary: nextItinerary,
        });
        hydratedUidRef.current = currentUser.id;

        if (accessToken) {
          try {
            const quotaRes = await fetch('/api/concierge/rate-limit', {
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            if (quotaRes.ok && !cancelled) {
              const quotaData = (await quotaRes.json()) as { rateLimit?: RateLimitInfo };
              if (quotaData.rateLimit) {
                setRateLimit(quotaData.rateLimit);
              }
            }
          } catch {
            // Non-fatal; quota will populate on first chat request
          }
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(
            error instanceof Error
              ? error.message
              : 'Could not load your saved workspace. Using local defaults.'
          );
        }
      } finally {
        if (!cancelled) {
          setWorkspaceLoading(false);
        }
      }
    };

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [currentUser, emailVerified]);

  // Debounced workspace persistence to Supabase (>= 1200ms, skips no-op writes)
  useEffect(() => {
    if (!currentUser || !emailVerified) return;
    if (hydratedUidRef.current !== currentUser.id) return;

    const snapshot = JSON.stringify({ brief, itinerary });
    if (snapshot === lastSavedWorkspaceRef.current) return;

    const timer = window.setTimeout(() => {
      const uid = currentUser.id;
      const email = currentUser.email ?? '';
      const displayName = getUserDisplayName(currentUser);

      void saveUserWorkspace(uid, email, displayName, brief, itinerary)
        .then(() => {
          lastSavedWorkspaceRef.current = snapshot;
        })
        .catch(() => {
          toast.error('Could not sync workspace changes. Will retry on next edit.');
        });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [brief, itinerary, currentUser, emailVerified]);

  const handleRefreshVerifiedUser = useCallback(async () => {
    const { data: refreshed } = await supabase.auth.refreshSession();
    const user = refreshed.user ?? (await supabase.auth.getUser()).data.user ?? null;
    setCurrentUser(user);
    setEmailVerified(Boolean(user?.email_confirmed_at || user?.confirmed_at));
  }, []);

  const handleSignOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const savedPlaceIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of itinerary) {
      set.add(item.uri);
      if (item.placeId) set.add(item.placeId);
    }
    return set;
  }, [itinerary]);

  const persistChatUpdate = useCallback(
    async (
      uid: string,
      chatId: string,
      isNew: boolean,
      updatedMessages: ChatMessage[],
      briefSummary: string
    ) => {
      const title = deriveChatTitle(updatedMessages);
      const nowMs = Date.now();

      setChatHistory((prev) => {
        const existing = prev.find((c) => c.id === chatId);
        const record: ChatSessionRecord = {
          id: chatId,
          userId: uid,
          title,
          briefSummary,
          messages: updatedMessages,
          createdAtMs: existing?.createdAtMs ?? nowMs,
          updatedAtMs: nowMs,
        };
        const rest = prev.filter((c) => c.id !== chatId);
        return [record, ...rest].slice(0, MAX_STORED_CHATS);
      });

      await upsertChatSession(uid, {
        id: chatId,
        title,
        briefSummary,
        messages: updatedMessages,
        isNew,
      });
    },
    []
  );

  const sendMessageToConcierge = async (
    userText: string,
    baseHistory?: ChatMessage[]
  ) => {
    const trimmed = userText.trim();
    if (!trimmed || isLoading || !currentUser || !emailVerified) return;

    setActivePanel('concierge');

    const priorMessages = baseHistory ?? messages;
    const historyForApi = priorMessages
      .filter((m) => !m.error)
      .map((m) => ({ role: m.role, text: m.text }));

    const currentBriefSummary = formatBriefSummary(brief);
    const userMessage: ChatMessage = {
      id: makeId('user'),
      role: 'user',
      text: trimmed,
      timestamp: formatNowTime(),
      briefSummary: currentBriefSummary,
    };

    const nextMessages = [...priorMessages, userMessage];
    const targetChatId = activeChatId ?? makeId('chat');
    const isNewChat = !chatHistory.some((c) => c.id === targetChatId);
    if (activeChatId === null) {
      setActiveChatId(targetChatId);
    }

    const assistantId = makeId('model');
    const assistantTimestamp = formatNowTime();
    setMessages(nextMessages);
    setIsLoading(true);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        throw new Error('Your session expired. Please sign in again.');
      }
      const response = await fetch('/api/concierge/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          message: trimmed,
          history: historyForApi,
          brief,
          model: selectedModel,
          weatherSummary: weather?.summary,
          savedPlaces: itinerary.map((item) => ({
            title: item.title,
            day: item.day,
            slot: item.slot,
          })),
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
        const data = (await response.json()) as ConciergeChatResponse;
        if (data.rateLimit) {
          setRateLimit(data.rateLimit);
        }
        throw new Error(
          data.error || `Request failed with status ${response.status}.`
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamedText = '';
      let finalPayload: ConciergeChatResponse | null = null;

      setMessages([
        ...nextMessages,
        {
          id: assistantId,
          role: 'model',
          text: '',
          timestamp: assistantTimestamp,
          places: [],
        },
      ]);

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const lines = frame.split(/\r?\n/);
          let eventName = 'message';
          const dataLines: string[] = [];

          for (const line of lines) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }

          if (dataLines.length === 0) continue;
          const rawData = dataLines.join('\n');
          let parsed: Record<string, unknown> = {};
          try {
            parsed = JSON.parse(rawData) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (eventName === 'meta') {
            if (parsed.rateLimit) {
              setRateLimit(parsed.rateLimit as RateLimitInfo);
            }
            if (parsed.provider === 'groq') {
              setActiveProvider('groq');
            }
          } else if (eventName === 'delta') {
            const delta = typeof parsed.text === 'string' ? parsed.text : '';
            if (delta) {
              streamedText += delta;
              const currentText = streamedText;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, text: currentText } : m
                )
              );
            }
          } else if (eventName === 'done') {
            finalPayload = parsed as unknown as ConciergeChatResponse;
          } else if (eventName === 'error') {
            throw new Error(
              typeof parsed.error === 'string'
                ? parsed.error
                : 'Streaming failed. Please try again.'
            );
          }
        }
      }

      const finalText = finalPayload?.text || streamedText;
      if (!finalText.trim()) {
        throw new Error('Groq returned an empty response. Please try again.');
      }

      if (finalPayload?.provider) {
        setActiveProvider(finalPayload.provider);
      }

      const completedAssistant: ChatMessage = {
        id: assistantId,
        role: 'model',
        text: finalText,
        timestamp: assistantTimestamp,
        places: Array.isArray(finalPayload?.places) ? finalPayload.places : [],
        provider: finalPayload?.provider ?? 'groq',
      };

      const completedMessages = [...nextMessages, completedAssistant];
      setMessages(completedMessages);

      try {
        await persistChatUpdate(
          currentUser.id,
          targetChatId,
          isNewChat,
          completedMessages,
          currentBriefSummary
        );
      } catch {
        toast.error('Chat saved locally, but cloud sync failed.');
      }
    } catch (error) {
      const errorText =
        error instanceof Error
          ? error.message
          : 'Something went wrong while fetching weekend recommendations.';

      const errorMessage: ChatMessage = {
        id: makeId('err'),
        role: 'model',
        text: errorText,
        timestamp: formatNowTime(),
        error: true,
      };

      setMessages([...nextMessages, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRetryLast = () => {
    if (isLoading || messages.length === 0) return;

    const lastUserIndex = [...messages]
      .reverse()
      .findIndex((m) => m.role === 'user');
    if (lastUserIndex === -1) return;

    const actualIndex = messages.length - 1 - lastUserIndex;
    const lastUserMessage = messages[actualIndex];
    const trimmedHistory = messages.slice(0, actualIndex);

    void sendMessageToConcierge(lastUserMessage.text, trimmedHistory);
  };

  const handleToggleSavePlace = (place: GroundedPlace) => {
    setItinerary((prev) => {
      const existing = prev.find(
        (item) =>
          item.uri === place.uri ||
          (place.placeId && item.placeId === place.placeId)
      );
      if (existing) {
        toast(`Removed ${place.title} from Weekend Plan`);
        return prev.filter((item) => item.id !== existing.id);
      }

      const defaultDay: PlanDay =
        brief.window === 'Sunday' ? 'Sunday' : 'Saturday';
      const defaultSlot: PlanSlot =
        brief.window === 'Morning'
          ? 'Morning'
          : brief.window === 'Evening'
            ? 'Evening'
            : prev.filter((i) => i.day === defaultDay).length === 0
              ? 'Morning'
              : prev.filter((i) => i.day === defaultDay).length === 1
                ? 'Afternoon'
                : 'Evening';

      const newItem: ItineraryItem = {
        id: makeId('stop'),
        placeId: place.placeId,
        title: place.title,
        uri: place.uri,
        day: defaultDay,
        slot: defaultSlot,
        note: '',
        snippet: place.reviewSnippets[0]?.text,
        coordinates: place.coordinates,
        addedAt: new Date().toISOString(),
      };

      toast.success(`Pinned ${place.title} to ${defaultDay} ${defaultSlot}`);
      return [...prev, newItem];
    });
  };

  const handleAskAboutPlace = (place: GroundedPlace) => {
    void sendMessageToConcierge(
      `Tell me more about ${place.title} — what makes it stand out, best time to go for ${getGroupSummary(brief.groupSize)}, and what to expect on a ${brief.budget} budget.`
    );
  };

  const handleAddManualStop = (title: string, day: PlanDay, slot: PlanSlot) => {
    const query = encodeURIComponent(
      brief.neighborhood.trim() ? `${title} ${brief.neighborhood.trim()}` : title
    );
    const newItem: ItineraryItem = {
      id: makeId('stop'),
      title,
      uri: `https://www.google.com/maps/search/?api=1&query=${query}`,
      day,
      slot,
      note: '',
      addedAt: new Date().toISOString(),
    };
    setItinerary((prev) => [...prev, newItem]);
    toast.success(`Added ${title} to ${day} ${slot}`);
  };

  const handleUpdateItineraryItem = (
    id: string,
    patch: Partial<Pick<ItineraryItem, 'day' | 'slot' | 'note' | 'estimatedCost'>>
  ) => {
    setItinerary((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveItineraryItem = (id: string) => {
    setItinerary((prev) => prev.filter((item) => item.id !== id));
  };

  const handleMoveItineraryItem = (id: string, direction: 'up' | 'down') => {
    setItinerary((prev) => {
      const idx = prev.findIndex((item) => item.id === id);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const handleReorderItineraryItems = (fromId: string, toId: string) => {
    setItinerary((prev) => {
      const fromIdx = prev.findIndex((item) => item.id === fromId);
      const toIdx = prev.findIndex((item) => item.id === toId);
      if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
  };

  const handleStartNewChat = () => {
    setActiveChatId(null);
    setMessages([]);
    setActivePanel('concierge');
  };

  const handleSelectChat = (chatId: string) => {
    const found = chatHistory.find((chat) => chat.id === chatId);
    if (!found) return;
    setActiveChatId(found.id);
    setMessages(found.messages);
    setActivePanel('concierge');
  };

  const handleDeleteChat = (chatId: string) => {
    if (!currentUser) return;
    setChatHistory((prev) => prev.filter((chat) => chat.id !== chatId));
    if (activeChatId === chatId) {
      setActiveChatId(null);
      setMessages([]);
    }
    void deleteChatSession(currentUser.id, chatId)
      .then(() => {
        toast('Conversation deleted');
      })
      .catch(() => {
        toast.error('Could not delete conversation from cloud.');
      });
  };

  const handleSuggestWeekend = () => {
    void sendMessageToConcierge(
      `Build a balanced Saturday and Sunday weekend plan in ${brief.neighborhood.trim() || 'my neighborhood'} for ${getGroupSummary(brief.groupSize)} on a ${brief.budget} budget, covering restaurants, a park or walk, and a great local activity.`
    );
  };

  const handleSubmitPreferences = () => {
    const area = brief.neighborhood.trim() || 'my neighborhood';
    const focusesText =
      brief.focuses.length > 0 ? brief.focuses.join(', ') : 'restaurants, parks, and cafes';
    const notesText =
      brief.notes.length > 0 ? ` Practical preferences: ${brief.notes.join(', ')}.` : '';
    void sendMessageToConcierge(
      `Plan my ${brief.window.toLowerCase()} in ${area} for ${getGroupSummary(brief.groupSize)} on a ${brief.budget} budget, focusing on ${focusesText}.${notesText}`
    );
  };

  const handleOptimizePlan = () => {
    if (itinerary.length < 2) return;
    const stopList = itinerary
      .map((item) => `${item.title} (${item.day} ${item.slot})`)
      .join('; ');
    void sendMessageToConcierge(
      `Look at the stops I have pinned in my Weekend Plan: ${stopList}. Suggest the smartest walking or transit order, ideal timing between stops, and flag if anything needs an advance reservation.`
    );
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleSharePlan = async () => {
    if (!currentUser || itinerary.length === 0) return;
    try {
      const shareId = await createSharedPlan({
        uid: currentUser.id,
        authorName: getUserDisplayName(currentUser),
        neighborhood: brief.neighborhood,
        budget: brief.budget,
        groupSize: brief.groupSize,
        items: itinerary,
      });
      const shareUrl = `${window.location.origin}/plan/${shareId}`;
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Shareable weekend plan link copied!');
    } catch {
      toast.error('Could not create shareable plan link.');
    }
  };

  const sharedPlanId = getShareIdFromPath();
  if (sharedPlanId) {
    return (
      <>
        <Toaster position="bottom-right" richColors theme={theme} />
        <Suspense
          fallback={
            <div className="min-h-dvh flex items-center justify-center bg-background text-muted-foreground text-sm">
              Loading shared plan…
            </div>
          }
        >
          <SharedPlanView shareId={sharedPlanId} />
        </Suspense>
      </>
    );
  }

  const isAuthenticated = Boolean(currentUser && emailVerified);
  const userLabel = getUserDisplayName(currentUser);
  const userEmail = currentUser?.email ?? '';

  return (
    <>
      <Toaster position="bottom-right" richColors theme={theme} />

      <Suspense fallback={null}>
        {showWelcome && <WelcomeSplash onComplete={handleDismissWelcome} />}
      </Suspense>

      {!authReady ? (
        <div className="min-h-dvh w-full flex items-center justify-center bg-background text-muted-foreground">
          <div className="flex items-center gap-2.5 text-sm">
            <Loader2 className="w-4 h-4 animate-spin text-[#14532D] dark:text-[#6EE7B7]" aria-hidden="true" />
            <span>Preparing Quarter…</span>
          </div>
        </div>
      ) : !isAuthenticated || passwordRecovery ? (
        <div aria-hidden={showWelcome || undefined}>
          <Suspense
            fallback={
              <div className="min-h-dvh w-full flex items-center justify-center bg-background text-muted-foreground text-sm">
                Loading sign in…
              </div>
            }
          >
            <AuthPage
              theme={theme}
              onToggleTheme={handleToggleTheme}
              unverifiedUser={currentUser && !emailVerified ? currentUser : null}
              onRefreshVerifiedUser={handleRefreshVerifiedUser}
              passwordRecovery={passwordRecovery}
              onClearPasswordRecovery={() => setPasswordRecovery(false)}
            />
          </Suspense>
        </div>
      ) : (
        <div
          aria-hidden={showWelcome || undefined}
          className="h-dvh min-h-0 flex flex-col bg-background text-foreground overflow-hidden transition-colors duration-200"
        >
          <TopBar
            activePanel={activePanel}
            onSelectPanel={setActivePanel}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            planCount={itinerary.length}
          />

          <Suspense fallback={null}>
            {commandPaletteOpen && (
              <CommandPalette
                open={commandPaletteOpen}
                onClose={() => setCommandPaletteOpen(false)}
                theme={theme}
                onToggleTheme={handleToggleTheme}
                chats={chatHistory}
                onStartNewChat={handleStartNewChat}
                onSelectChat={handleSelectChat}
                onSelectPreset={(preset) => {
                  setBrief((prev) => ({
                    ...prev,
                    neighborhood: preset.label,
                    coordinates: preset.coordinates,
                    locationSource: 'preset',
                  }));
                  toast.success(`Switched area to ${preset.label}`);
                }}
                onSelectPanel={setActivePanel}
                onSuggestWeekend={handleSuggestWeekend}
                onSharePlan={handleSharePlan}
                hasPlanItems={itinerary.length > 0}
              />
            )}
          </Suspense>

          {workspaceLoading ? (
            <div className="flex-1 min-h-0 flex items-center justify-center">
              <div className="flex items-center gap-2.5 text-sm text-[#6B7280] dark:text-[#8490A0]">
                <Loader2 className="w-4 h-4 animate-spin text-[#14532D] dark:text-[#6EE7B7]" aria-hidden="true" />
                <span>Loading your recent chats and weekend brief…</span>
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 w-full flex overflow-hidden">
              {/* Left Rail: Recent Chats + Weekend Brief */}
              <div
                className={`${
                  activePanel === 'brief'
                    ? 'flex w-full lg:w-[300px] xl:w-[320px] 2xl:w-[348px]'
                    : activePanel === 'plan'
                      ? 'hidden xl:flex xl:w-[320px] 2xl:w-[348px]'
                      : 'hidden lg:flex lg:w-[300px] xl:w-[320px] 2xl:w-[348px]'
                } shrink-0 h-full min-h-0`}
              >
                <BriefSidebar
                  brief={brief}
                  onChange={setBrief}
                  weather={weather}
                  theme={theme}
                  onThemeChange={setTheme}
                  chats={chatHistory}
                  activeChatId={activeChatId}
                  onSelectChat={handleSelectChat}
                  onDeleteChat={handleDeleteChat}
                  onStartNewChat={handleStartNewChat}
                  onSubmitPreferences={handleSubmitPreferences}
                  isLoading={isLoading}
                  userLabel={userLabel}
                  userEmail={userEmail}
                  onSignOut={() => void handleSignOut()}
                  highlighted={activePanel === 'brief'}
                />
              </div>

              {/* Center Stage: Conversational Concierge */}
              <div
                className={`${
                  activePanel === 'concierge' ? 'flex' : 'hidden lg:flex'
                } flex-1 min-w-0 h-full min-h-0`}
              >
                <ConciergeThread
                  messages={messages}
                  brief={brief}
                  isLoading={isLoading}
                  activeProvider={activeProvider}
                  models={availableModels}
                  selectedModel={selectedModel}
                  onSelectModel={setSelectedModel}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  savedPlaceIds={savedPlaceIds}
                  rateLimit={rateLimit}
                  chats={chatHistory}
                  activeChatId={activeChatId}
                  onSelectChat={handleSelectChat}
                  onDeleteChat={handleDeleteChat}
                  onStartNewChat={handleStartNewChat}
                  onSendMessage={(text) => void sendMessageToConcierge(text)}
                  onRetryLast={handleRetryLast}
                  onToggleSavePlace={handleToggleSavePlace}
                  onAskAboutPlace={handleAskAboutPlace}
                  onOpenPreferences={() => setActivePanel('brief')}
                />
              </div>

              {/* Right Rail: Weekend Itinerary */}
              <div
                className={`${
                  activePanel === 'plan'
                    ? 'flex w-full lg:w-[330px] xl:w-[356px] 2xl:w-[392px]'
                    : 'hidden xl:flex xl:w-[356px] 2xl:w-[392px]'
                } shrink-0 h-full min-h-0`}
              >
                <ItineraryPanel
                  items={itinerary}
                  brief={brief}
                  theme={theme}
                  isLoading={isLoading}
                  onAddManualStop={handleAddManualStop}
                  onUpdateItem={handleUpdateItineraryItem}
                  onRemoveItem={handleRemoveItineraryItem}
                  onMoveItem={handleMoveItineraryItem}
                  onReorderItems={handleReorderItineraryItems}
                  onClearPlan={() => setItinerary([])}
                  onSuggestWeekend={handleSuggestWeekend}
                  onOptimizePlan={handleOptimizePlan}
                  onSharePlan={handleSharePlan}
                  highlighted={activePanel === 'plan'}
                />
              </div>
            </div>
          )}

          <MobileBottomNav
            activePanel={activePanel}
            onSelectPanel={setActivePanel}
            planCount={itinerary.length}
          />
        </div>
      )}
    </>
  );
}
