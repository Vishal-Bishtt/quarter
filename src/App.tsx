import { useEffect, useMemo, useState } from 'react';
import { BriefSidebar } from './components/BriefSidebar.tsx';
import { ConciergeThread } from './components/ConciergeThread.tsx';
import { ItineraryPanel } from './components/ItineraryPanel.tsx';
import { TopBar, type ActivePanel } from './components/TopBar.tsx';
import { DEFAULT_BRIEF, formatBriefSummary, getGroupSummary } from './data/presets.ts';
import type {
  BudgetTier,
  ChatMessage,
  ConciergeChatResponse,
  ConciergeConfigResponse,
  ConciergeProvider,
  GroqModelOption,
  GroundedPlace,
  ItineraryItem,
  PlanDay,
  PlanSlot,
  ThemeMode,
  WeekendBrief,
} from './types/concierge.ts';

const STORAGE_KEYS = {
  brief: 'quarter_weekend_brief_v1',
  messages: 'quarter_concierge_messages_v1',
  itinerary: 'quarter_weekend_itinerary_v1',
  model: 'quarter_groq_model_v1',
  theme: 'quarter_theme_v1',
} as const;

const FALLBACK_MODELS: GroqModelOption[] = [
  { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile' },
  { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant' },
  { id: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'Llama 4 Scout 17B' },
  { id: 'qwen/qwen3-32b', label: 'Qwen 3 32B' },
  { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B' },
  { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B' },
];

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

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadStoredBrief(): WeekendBrief {
  const stored = loadStored<WeekendBrief>(STORAGE_KEYS.brief, DEFAULT_BRIEF);
  const normalizedBudget = LEGACY_BUDGET_MAP[stored.budget] ?? '₹₹';
  return {
    ...DEFAULT_BRIEF,
    ...stored,
    budget: normalizedBudget,
  };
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
  const [brief, setBrief] = useState<WeekendBrief>(loadStoredBrief);
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadStored<ChatMessage[]>(STORAGE_KEYS.messages, [])
  );
  const [itinerary, setItinerary] = useState<ItineraryItem[]>(() =>
    loadStored<ItineraryItem[]>(STORAGE_KEYS.itinerary, [])
  );
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [activePanel, setActivePanel] = useState<ActivePanel>('concierge');
  const [isLoading, setIsLoading] = useState(false);
  const [activeProvider, setActiveProvider] = useState<ConciergeProvider | null>(null);
  const [availableModels, setAvailableModels] = useState<GroqModelOption[]>(FALLBACK_MODELS);
  const [selectedModel, setSelectedModel] = useState<string>(() =>
    loadStored<string>(STORAGE_KEYS.model, 'llama-3.3-70b-versatile')
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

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

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.model, JSON.stringify(selectedModel));
    } catch {
      // Ignore storage quota errors
    }
  }, [selectedModel]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.brief, JSON.stringify(brief));
    } catch {
      // Ignore storage quota errors
    }
  }, [brief]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(messages));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.itinerary, JSON.stringify(itinerary));
    } catch {
      // Ignore storage quota errors
    }
  }, [itinerary]);

  const savedPlaceIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of itinerary) {
      set.add(item.uri);
      if (item.placeId) set.add(item.placeId);
    }
    return set;
  }, [itinerary]);

  const sendMessageToConcierge = async (
    userText: string,
    baseHistory?: ChatMessage[]
  ) => {
    const trimmed = userText.trim();
    if (!trimmed || isLoading) return;

    setActivePanel('concierge');

    const priorMessages = baseHistory ?? messages;
    const historyForApi = priorMessages
      .filter((m) => !m.error)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMessage: ChatMessage = {
      id: makeId('user'),
      role: 'user',
      text: trimmed,
      timestamp: formatNowTime(),
      briefSummary: formatBriefSummary(brief),
    };

    const nextMessages = [...priorMessages, userMessage];
    setMessages(nextMessages);
    setIsLoading(true);

    try {
      const response = await fetch('/api/concierge/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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

      setMessages([...nextMessages, assistantMessage]);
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

  const handleNewPlan = () => {
    setMessages([]);
    setItinerary([]);
    setActivePanel('concierge');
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

  return (
    <div className="min-h-screen h-screen flex flex-col bg-[#F5F6F7] dark:bg-[#0D1014] text-[#111827] dark:text-[#F3F5F8] overflow-hidden transition-colors duration-200">
      <TopBar
        activePanel={activePanel}
        onSelectPanel={setActivePanel}
        onNewPlan={handleNewPlan}
        planCount={itinerary.length}
        hasMessages={messages.length > 0}
      />

      {/* Responsive 3-Pane Editorial Concierge Workspace */}
      <div className="flex-1 min-h-0 max-w-[1600px] w-full mx-auto flex overflow-hidden">
        {/* Left Rail: Weekend Brief (always visible on xl, toggled on smaller viewports) */}
        <div
          className={`${
            activePanel === 'brief' ? 'flex w-full xl:w-[300px]' : 'hidden xl:flex xl:w-[300px]'
          } shrink-0 h-full`}
        >
          <BriefSidebar
            brief={brief}
            onChange={setBrief}
            theme={theme}
            onThemeChange={setTheme}
            highlighted={activePanel === 'brief'}
          />
        </div>

        {/* Center Stage: Conversational Concierge */}
        <div
          className={`${
            activePanel === 'concierge' ? 'flex' : 'hidden xl:flex'
          } flex-1 min-w-0 h-full`}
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
            onSendMessage={(text) => void sendMessageToConcierge(text)}
            onRetryLast={handleRetryLast}
            onToggleSavePlace={handleToggleSavePlace}
            onAskAboutPlace={handleAskAboutPlace}
            onOpenPreferences={() => setActivePanel('brief')}
          />
        </div>

        {/* Right Rail: Weekend Itinerary (always visible on xl, toggled on smaller viewports) */}
        <div
          className={`${
            activePanel === 'plan' ? 'flex w-full xl:w-[340px]' : 'hidden xl:flex xl:w-[340px]'
          } shrink-0 h-full`}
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
    </div>
  );
}
