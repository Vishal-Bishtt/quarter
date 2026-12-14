import type { User } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthPage } from './components/AuthPage.tsx';
import { BriefSidebar } from './components/BriefSidebar.tsx';
import { ConciergeThread } from './components/ConciergeThread.tsx';
import { ItineraryPanel } from './components/ItineraryPanel.tsx';
import { MobileBottomNav, TopBar, type ActivePanel } from './components/TopBar.tsx';
import { WelcomeSplash } from './components/WelcomeSplash.tsx';
import { DEFAULT_BRIEF, formatBriefSummary, getGroupSummary } from './data/presets.ts';
import { getUserDisplayName, supabase } from './lib/supabase.ts';
import {
  MAX_STORED_CHATS,
  deleteChatSession,
  deriveChatTitle,
  ensureUserProfile,
  loadRecentChats,
  saveUserWorkspace,
  upsertChatSession,
} from './lib/supabaseStore.ts';
import type {
  ChatMessage,
  ChatSessionRecord,
  ConciergeChatResponse,
  ConciergeConfigResponse,
  ConciergeProvider,
  GroqModelOption,
  GroundedPlace,
  ItineraryItem,
  PlanDay,
  PlanSlot,
  RateLimitInfo,
  ThemeMode,
  WeekendBrief,
} from './types/concierge.ts';

const STORAGE_KEYS = {
  model: 'quarter_groq_model_v1',
  theme: 'quarter_theme_v1',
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
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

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
  const [availableModels, setAvailableModels] = useState<GroqModelOption[]>(FALLBACK_MODELS);
  const [selectedModel, setSelectedModel] = useState<string>(() =>
    loadStored<string>(STORAGE_KEYS.model, 'openai/gpt-oss-120b')
  );
  const [showWelcome, setShowWelcome] = useState(true);

  const hydratedUidRef = useRef<string | null>(null);
  const lastSavedWorkspaceRef = useRef<string>('');

  if (fatalError) {
    throw fatalError;
  }

  const handleDismissWelcome = useCallback(() => {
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
    } = supabase.auth.onAuthStateChange((_event, session) => {
      applySessionUser(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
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

        setBrief(profile.brief);
        setItinerary(profile.itinerary);
        setChatHistory(recentChats);
        setActiveChatId(null);
        setMessages([]);
        lastSavedWorkspaceRef.current = JSON.stringify({
          brief: profile.brief,
          itinerary: profile.itinerary,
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
        if (!cancelled && error instanceof Error) {
          setFatalError(error);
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
        .catch((error) => {
          if (error instanceof Error) {
            setFatalError(error);
          }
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

    setMessages(nextMessages);
    setIsLoading(true);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        throw new Error('Your session expired. Please sign in again.');
      }
      const response = await fetch('/api/concierge/chat', {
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
          savedPlaces: itinerary.map((item) => ({
            title: item.title,
            day: item.day,
            slot: item.slot,
          })),
        }),
      });

      const data = (await response.json()) as ConciergeChatResponse;

      if (data.rateLimit) {
        setRateLimit(data.rateLimit);
      }

      if (!response.ok || data.error) {
        throw new Error(
          data.error || `Request failed with status ${response.status}.`
        );
      }

      if (data.provider) {
        setActiveProvider(data.provider);
      }

      const assistantMessage: ChatMessage = {
        id: makeId('model'),
        role: 'model',
        text: data.text,
        timestamp: formatNowTime(),
        places: Array.isArray(data.places) ? data.places : [],
        provider: data.provider,
      };

      const completedMessages = [...nextMessages, assistantMessage];
      setMessages(completedMessages);

      try {
        await persistChatUpdate(
          currentUser.id,
          targetChatId,
          isNewChat,
          completedMessages,
          currentBriefSummary
        );
      } catch (persistError) {
        if (persistError instanceof Error) {
          setFatalError(persistError);
        }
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
        addedAt: new Date().toISOString(),
      };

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
  };

  const handleUpdateItineraryItem = (
    id: string,
    patch: Partial<Pick<ItineraryItem, 'day' | 'slot' | 'note'>>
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
    void deleteChatSession(currentUser.id, chatId).catch((error) => {
      if (error instanceof Error) {
        setFatalError(error);
      }
    });
  };

  const handleSuggestWeekend = () => {
    void sendMessageToConcierge(
      `Build a balanced Saturday and Sunday weekend plan in ${brief.neighborhood.trim() || 'my neighborhood'} for ${getGroupSummary(brief.groupSize)} on a ${brief.budget} budget, covering restaurants, a park or walk, and a great local activity.`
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

  const isAuthenticated = Boolean(currentUser && emailVerified);
  const userLabel = getUserDisplayName(currentUser);
  const userEmail = currentUser?.email ?? '';

  return (
    <>
      <AnimatePresence>
        {showWelcome && <WelcomeSplash onComplete={handleDismissWelcome} />}
      </AnimatePresence>

      {!authReady ? (
        <div className="min-h-dvh w-full flex items-center justify-center bg-[#F5F6F7] dark:bg-[#0D1014] text-[#6B7280] dark:text-[#8490A0]">
          <div className="flex items-center gap-2.5 text-sm">
            <Loader2 className="w-4 h-4 animate-spin text-[#14532D] dark:text-[#6EE7B7]" aria-hidden="true" />
            <span>Preparing Quarter…</span>
          </div>
        </div>
      ) : !isAuthenticated ? (
        <div aria-hidden={showWelcome || undefined}>
          <AuthPage
            theme={theme}
            onToggleTheme={handleToggleTheme}
            unverifiedUser={currentUser && !emailVerified ? currentUser : null}
            onRefreshVerifiedUser={handleRefreshVerifiedUser}
          />
        </div>
      ) : (
        <motion.div
          initial={false}
          animate={
            showWelcome
              ? { opacity: 0.9, scale: 0.992 }
              : { opacity: 1, scale: 1 }
          }
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          aria-hidden={showWelcome || undefined}
          className="h-dvh min-h-0 flex flex-col bg-[#F5F6F7] dark:bg-[#0D1014] text-[#111827] dark:text-[#F3F5F8] overflow-hidden transition-colors duration-200"
        >
          <TopBar
            activePanel={activePanel}
            onSelectPanel={setActivePanel}
            onStartNewChat={handleStartNewChat}
            planCount={itinerary.length}
          />

          {workspaceLoading ? (
            <div className="flex-1 min-h-0 flex items-center justify-center">
              <div className="flex items-center gap-2.5 text-sm text-[#6B7280] dark:text-[#8490A0]">
                <Loader2 className="w-4 h-4 animate-spin text-[#14532D] dark:text-[#6EE7B7]" aria-hidden="true" />
                <span>Loading your recent chats and weekend brief…</span>
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 max-w-[1680px] w-full mx-auto flex overflow-hidden 2xl:border-x 2xl:border-[#E4E7EC] dark:2xl:border-[#252B34]">
              {/* Left Rail: Recent Chats + Weekend Brief */}
              <div
                className={`${
                  activePanel === 'brief'
                    ? 'flex w-full lg:w-[276px] xl:w-[292px] 2xl:w-[312px]'
                    : activePanel === 'plan'
                      ? 'hidden xl:flex xl:w-[292px] 2xl:w-[312px]'
                      : 'hidden lg:flex lg:w-[276px] xl:w-[292px] 2xl:w-[312px]'
                } shrink-0 h-full min-h-0`}
              >
                <BriefSidebar
                  brief={brief}
                  onChange={setBrief}
                  theme={theme}
                  onThemeChange={setTheme}
                  chats={chatHistory}
                  activeChatId={activeChatId}
                  onSelectChat={handleSelectChat}
                  onDeleteChat={handleDeleteChat}
                  onStartNewChat={handleStartNewChat}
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
                    ? 'flex w-full lg:w-[320px] xl:w-[328px] 2xl:w-[356px]'
                    : 'hidden xl:flex xl:w-[328px] 2xl:w-[356px]'
                } shrink-0 h-full min-h-0`}
              >
                <ItineraryPanel
                  items={itinerary}
                  brief={brief}
                  isLoading={isLoading}
                  onAddManualStop={handleAddManualStop}
                  onUpdateItem={handleUpdateItineraryItem}
                  onRemoveItem={handleRemoveItineraryItem}
                  onMoveItem={handleMoveItineraryItem}
                  onClearPlan={() => setItinerary([])}
                  onSuggestWeekend={handleSuggestWeekend}
                  onOptimizePlan={handleOptimizePlan}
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
        </motion.div>
      )}
    </>
  );
}
