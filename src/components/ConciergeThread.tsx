import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  Compass,
  ExternalLink,
  History,
  MapPin,
  MessageSquare,
  Moon,
  Plus,
  RefreshCw,
  Star,
  Sun,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { EASE_SMOOTH, gsap, useGSAP } from '../lib/gsap.ts';
import { Badge } from './ui/badge.tsx';
import { Button } from './ui/button.tsx';
import {
  formatBriefSummary,
  HERO_PROMENADE_IMAGE,
  REFINEMENT_PROMPTS,
  STARTER_PROMPTS,
} from '../data/presets.ts';
import type {
  ChatMessage,
  ChatSessionRecord,
  ConciergeProvider,
  GroqModelOption,
  GroundedPlace,
  NeighborhoodPhotosResponse,
  RateLimitInfo,
  ThemeMode,
  WeekendBrief,
} from '../types/concierge.ts';
import { GroundedPlaceList } from './GroundedPlaceList.tsx';
import { ModelPicker } from './ModelPicker.tsx';

interface ConciergeThreadProps {
  messages: ChatMessage[];
  brief: WeekendBrief;
  isLoading: boolean;
  activeProvider: ConciergeProvider | null;
  models: GroqModelOption[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  savedPlaceIds: Set<string>;
  rateLimit: RateLimitInfo | null;
  chats: ChatSessionRecord[];
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onStartNewChat: () => void;
  onSendMessage: (text: string) => void;
  onRetryLast: () => void;
  onToggleSavePlace: (place: GroundedPlace) => void;
  onAskAboutPlace: (place: GroundedPlace) => void;
  onOpenPreferences: () => void;
}

function EditorialImage({
  src,
  alt,
  className,
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EEF2F0] via-[#E4EAE6] to-[#DCE4DF] dark:from-[#1B2320] dark:via-[#151C19] dark:to-[#111715] text-[#14532D] dark:text-[#6EE7B7] px-6 text-center ${className || ''}`}
      >
        <Compass className="w-7 h-7 mb-2 opacity-70" aria-hidden="true" />
        <span className="font-display text-sm font-medium">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

interface AssistantSection {
  markdown: string;
  place?: GroundedPlace;
}

function sanitizeMarkdownHtml(markdown: string): string {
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

function normalizeMatchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[*_`[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitAssistantSections(
  markdown: string,
  places: GroundedPlace[]
): { sections: AssistantSection[]; unmatchedPlaces: GroundedPlace[] } {
  if (!places || places.length === 0) {
    return { sections: [{ markdown }], unmatchedPlaces: [] };
  }

  const lines = markdown.split(/\r?\n/);
  const blocks: string[] = [];
  let current: string[] = [];

  const isSectionStart = (line: string) =>
    /^\s*(?:#{1,4}\s+|\*\*\s*\d+\.\s+|\d+\.\s+\*\*|\d+\.\s+[A-Z])/.test(line);

  for (const line of lines) {
    if (isSectionStart(line) && current.length > 0) {
      blocks.push(current.join('\n').trim());
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) {
    blocks.push(current.join('\n').trim());
  }

  const usedPlaceIds = new Set<string>();
  const sections: AssistantSection[] = blocks
    .filter(Boolean)
    .map((block) => {
      const firstLine = normalizeMatchText(block.split(/\r?\n/, 1)[0] || '');
      const matched = places.find((p) => {
        if (usedPlaceIds.has(p.id) || !p.imageUrl) return false;
        const normalizedTitle = normalizeMatchText(p.title);
        return normalizedTitle.length >= 3 && firstLine.includes(normalizedTitle);
      });
      if (matched) {
        usedPlaceIds.add(matched.id);
      }
      return { markdown: block, place: matched };
    });

  const unmatchedPlaces = places.filter((p) => !usedPlaceIds.has(p.id));
  return { sections, unmatchedPlaces };
}

export function ConciergeThread({
  messages,
  brief,
  isLoading,
  activeProvider,
  models,
  selectedModel,
  onSelectModel,
  theme,
  onToggleTheme,
  savedPlaceIds,
  rateLimit,
  chats,
  activeChatId,
  onSelectChat,
  onDeleteChat,
  onStartNewChat,
  onSendMessage,
  onRetryLast,
  onToggleSavePlace,
  onAskAboutPlace,
  onOpenPreferences,
}: ConciergeThreadProps) {
  const [draft, setDraft] = useState('');
  const [mobileChatsOpen, setMobileChatsOpen] = useState(false);
  const [neighborhoodPhotos, setNeighborhoodPhotos] =
    useState<NeighborhoodPhotosResponse | null>(null);
  const welcomeRef = useRef<HTMLDivElement | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useGSAP(
    () => {
      if (messages.length !== 0) return;
      const mm = gsap.matchMedia();
      mm.add(
        { reduceMotion: '(prefers-reduced-motion: reduce)' },
        (context) => {
          if (context.conditions?.reduceMotion) return;
          const tl = gsap.timeline({ defaults: { ease: EASE_SMOOTH } });
          tl.fromTo(
            '[data-hero-frame]',
            { y: 18, autoAlpha: 0, scale: 0.988 },
            { y: 0, autoAlpha: 1, scale: 1, duration: 0.55 }
          ).fromTo(
            '[data-starter-card]',
            { y: 16, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.42, stagger: 0.075 },
            '-=0.3'
          );
        }
      );
    },
    { scope: welcomeRef, dependencies: [messages.length] }
  );

  useGSAP(
    () => {
      if (messages.length === 0) return;
      const mm = gsap.matchMedia();
      mm.add(
        { reduceMotion: '(prefers-reduced-motion: reduce)' },
        (context) => {
          if (context.conditions?.reduceMotion) return;
          gsap.fromTo(
            '[data-message-latest="true"]',
            { y: 14, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.38, ease: EASE_SMOOTH }
          );
          gsap.fromTo(
            '[data-message-latest="true"] [data-venue-card]',
            { x: 10, autoAlpha: 0 },
            {
              x: 0,
              autoAlpha: 1,
              duration: 0.36,
              stagger: 0.065,
              ease: EASE_SMOOTH,
              delay: 0.08,
            }
          );
        }
      );
    },
    { scope: threadRef, dependencies: [messages.length] }
  );

  useEffect(() => {
    const area = brief.neighborhood.trim();
    if (!area) {
      setNeighborhoodPhotos(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ neighborhood: area });
      if (brief.coordinates) {
        params.set('lat', String(brief.coordinates.latitude));
        params.set('lng', String(brief.coordinates.longitude));
      }

      fetch(`/api/maps/neighborhood-photos?${params.toString()}`, {
        signal: controller.signal,
      })
        .then((res) => (res.ok ? (res.json() as Promise<NeighborhoodPhotosResponse>) : null))
        .then((data) => {
          if (data) setNeighborhoodPhotos(data);
        })
        .catch(() => {
          // Ignore aborted or transient photo lookups
        });
    }, 450);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [brief.neighborhood, brief.coordinates?.latitude, brief.coordinates?.longitude]);

  const isRateLimited = rateLimit !== null && rateLimit.remaining <= 0;
  const resetMinutes =
    isRateLimited && rateLimit?.resetAt
      ? Math.max(1, Math.ceil((rateLimit.resetAt - Date.now()) / 60000))
      : null;

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isLoading]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isLoading || isRateLimited) return;
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    onSendMessage(trimmed);
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const briefSummary = formatBriefSummary(brief);

  return (
    <main className="flex-1 min-w-0 h-full min-h-0 flex flex-col bg-[#F5F6F7] dark:bg-[#0D1014] transition-colors duration-200">
      {/* Scrollable Thread or Editorial Welcome */}
      <div className="flex-1 min-h-0 overflow-y-auto editorial-scroll">
        {/* Compact active-brief & recent-chats bar on <lg where left rail is tabbed */}
        <div className="lg:hidden bg-white dark:bg-[#14181E] border-b border-[#E4E7EC] dark:border-[#252B34]">
          <div className="px-3.5 sm:px-6 py-2 flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-2 text-xs text-[#4B5563] dark:text-[#A8B2C1]">
              <MapPin
                className="w-3.5 h-3.5 text-[#14532D] dark:text-[#6EE7B7] shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">{briefSummary}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setMobileChatsOpen((prev) => !prev)}
                aria-expanded={mobileChatsOpen}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#4B5563] dark:text-[#A8B2C1] hover:text-[#111827] dark:hover:text-[#F3F5F8] py-1 whitespace-nowrap cursor-pointer"
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Chats</span>
                <span className="font-mono tabular-nums text-[11px] text-[#6B7280] dark:text-[#8490A0]">
                  ({chats.length}/5)
                </span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-150 ${
                    mobileChatsOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={onOpenPreferences}
                className="text-xs font-medium text-[#14532D] dark:text-[#6EE7B7] hover:text-[#166534] dark:hover:text-[#A7F3D0] py-1 px-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Edit brief
              </button>
            </div>
          </div>

          {mobileChatsOpen && (
            <div className="px-3.5 sm:px-6 pb-3 pt-1 border-t border-[#ECEEF2] dark:border-[#232933] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#8490A0]">
                  Last 5 conversations
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileChatsOpen(false);
                    onStartNewChat();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#14532D] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New chat</span>
                </button>
              </div>
              {chats.length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-[#8490A0]">
                  No saved chats yet. Start asking Quarter below.
                </p>
              ) : (
                <ul className="space-y-1">
                  {chats.map((chat) => {
                    const isActive = chat.id === activeChatId;
                    return (
                      <li
                        key={chat.id}
                        className={`flex items-center gap-1 rounded-md border ${
                          isActive
                            ? 'bg-[#F0FDF4] dark:bg-[#14532D]/30 border-[#14532D]/35 dark:border-[#4ADE80]/35'
                            : 'bg-[#F8FAFC] dark:bg-[#1B2028] border-[#E4E7EC] dark:border-[#272E38]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setMobileChatsOpen(false);
                            onSelectChat(chat.id);
                          }}
                          className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 text-left cursor-pointer"
                        >
                          <MessageSquare
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive
                                ? 'text-[#14532D] dark:text-[#6EE7B7]'
                                : 'text-[#6B7280] dark:text-[#8490A0]'
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={`text-xs truncate ${
                              isActive
                                ? 'font-medium text-[#14532D] dark:text-[#6EE7B7]'
                                : 'text-[#374151] dark:text-[#D4DCE7]'
                            }`}
                          >
                            {chat.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteChat(chat.id)}
                          aria-label={`Delete chat ${chat.title}`}
                          className="p-1.5 mr-1 text-[#9CA3AF] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {messages.length === 0 ? (
          <div
            ref={welcomeRef}
            className="max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-7 space-y-5 sm:space-y-6"
          >
            {/* Hero Editorial Frame (auto-expands safely on narrow screens so text never clips) */}
            <section
              data-hero-frame
              className="relative overflow-hidden rounded-2xl border border-border bg-[#111827] shadow-sm ring-1 ring-black/5 dark:ring-white/5 min-h-[235px] sm:min-h-[268px] md:min-h-[290px]"
            >
              <EditorialImage
                src={neighborhoodPhotos?.hero?.imageUrl || HERO_PROMENADE_IMAGE}
                alt={
                  neighborhoodPhotos?.hero?.placeName
                    ? `${neighborhoodPhotos.hero.placeName} in ${brief.neighborhood.trim() || 'your area'}`
                    : 'Sunlit urban neighborhood promenade lined with outdoor cafes and lush trees'
                }
                fallbackTitle="Local Weekend Concierge"
                className="absolute inset-0 w-full h-full object-cover transition-opacity duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />
              {neighborhoodPhotos?.hero?.mapsUri && (
                <a
                  href={neighborhoodPhotos.hero.mapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-xs text-[11px] text-white/90 border border-white/15 transition-colors"
                >
                  <MapPin className="w-3 h-3 text-[#6EE7B7]" aria-hidden="true" />
                  <span className="max-w-[180px] truncate">
                    {neighborhoodPhotos.hero.placeName}
                  </span>
                  <ExternalLink className="w-2.5 h-2.5 opacity-75" aria-hidden="true" />
                </a>
              )}
              <div className="relative z-10 flex flex-col justify-end min-h-[235px] sm:min-h-[268px] md:min-h-[290px] p-4 sm:p-6 md:p-7 text-white">
                <p className="text-xs text-white/80 font-medium mb-1.5 truncate">
                  {brief.neighborhood.trim() || 'Your Neighborhood'}
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>Local Weekend Concierge</span>
                </p>
                <h1 className="font-display text-[clamp(1.375rem,3.6vw,1.95rem)] font-normal tracking-tight leading-tight max-w-xl">
                  Plan a local weekend worth stepping out for.
                </h1>
                <p className="mt-2 text-xs sm:text-sm text-white/85 max-w-lg leading-relaxed">
                  Ask for restaurants, parks, coffee spots, or a full Saturday–Sunday route tailored to your group and budget.
                </p>
              </div>
            </section>

            {/* Starter Prompts Grid */}
            <section aria-labelledby="starter-prompts-heading">
              <div className="flex items-baseline justify-between gap-3 mb-3">
                <h2
                  id="starter-prompts-heading"
                  className="font-display text-base sm:text-lg font-medium text-[#111827] dark:text-[#F3F5F8]"
                >
                  Start with a weekend mood
                </h2>
                <span className="text-xs text-[#6B7280] dark:text-[#8490A0] hidden sm:inline truncate max-w-[55%]">
                  {briefSummary}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                {STARTER_PROMPTS.map((starter) => {
                  const dynamicPhoto =
                    starter.id === 'dining-coffee'
                      ? neighborhoodPhotos?.dining
                      : starter.id === 'parks-outdoors'
                        ? neighborhoodPhotos?.parks
                        : null;
                  const cardImage = dynamicPhoto?.imageUrl || starter.image;

                  return (
                    <button
                      key={starter.id}
                      data-starter-card
                      type="button"
                      disabled={isLoading || isRateLimited}
                      onClick={() => onSendMessage(starter.buildPrompt(brief))}
                      className="group text-left bg-card border border-border hover:border-[#14532D]/45 dark:hover:border-[#4ADE80]/45 hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none rounded-xl overflow-hidden transition-all duration-200 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {cardImage && (
                        <div className="aspect-[16/9] w-full overflow-hidden bg-[#EEF2F0] dark:bg-[#1B2028]">
                          <EditorialImage
                            src={cardImage}
                            alt={
                              dynamicPhoto?.placeName
                                ? `${dynamicPhoto.placeName} near ${brief.neighborhood.trim() || 'your area'}`
                                : starter.imageAlt || starter.title
                            }
                            fallbackTitle={starter.kicker}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        </div>
                      )}
                    <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#6B7280] dark:text-[#8490A0] font-medium">
                          {starter.kicker}
                        </p>
                        <h3 className="mt-1 font-display text-base font-medium text-[#111827] dark:text-[#F3F5F8] group-hover:text-[#14532D] dark:group-hover:text-[#6EE7B7] transition-colors leading-snug">
                          {starter.title}
                        </h3>
                        <p className="mt-1.5 text-xs text-[#4B5563] dark:text-[#A8B2C1] leading-relaxed">
                          {starter.description}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#14532D] dark:text-[#6EE7B7]">
                        <span>Ask concierge</span>
                        <ArrowRight
                          className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </span>
                    </div>
                  </button>
                  );
                })}
              </div>
            </section>
          </div>
        ) : (
          <div
            ref={threadRef}
            className="max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6"
          >
            {messages.map((message, messageIndex) => {
              const isUser = message.role === 'user';
              const isLatest = messageIndex === messages.length - 1;

              return (
                <article
                  key={message.id}
                  data-message-latest={isLatest ? 'true' : undefined}
                  className={
                    isUser
                      ? 'flex flex-col items-end'
                      : 'bg-card border border-border rounded-2xl shadow-xs p-4 sm:p-6'
                  }
                >
                  {isUser ? (
                    <div className="max-w-[90%] sm:max-w-[78%]">
                      <div className="flex items-center justify-end gap-2 text-xs text-[#6B7280] dark:text-[#8490A0] mb-1.5">
                        <span>You</span>
                        <span aria-hidden="true">·</span>
                        <time className="font-mono tabular-nums">{message.timestamp}</time>
                      </div>
                      <div className="bg-[#111827] dark:bg-[#1E6F43] text-white rounded-xl px-3.5 sm:px-4 py-2.5 sm:py-3 text-sm leading-relaxed break-words">
                        {message.text}
                      </div>
                      {message.briefSummary && (
                        <p className="mt-1.5 text-[11px] text-[#6B7280] dark:text-[#8490A0] text-right break-words">
                          {message.briefSummary}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-[#ECEEF2] dark:border-[#232933]">
                        <div className="flex items-baseline gap-2 text-xs text-[#6B7280] dark:text-[#8490A0] min-w-0">
                          <span className="font-display text-sm font-medium text-[#111827] dark:text-[#F3F5F8] shrink-0">
                            Quarter
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">Local Concierge</span>
                        </div>
                        <time className="text-xs font-mono tabular-nums text-[#6B7280] dark:text-[#8490A0] shrink-0">
                          {message.timestamp}
                        </time>
                      </div>

                      {message.error ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-1">
                          <div className="flex items-start gap-2.5 text-sm text-[#991B1B] dark:text-[#FCA5A5] min-w-0">
                            <AlertCircle
                              className="w-4 h-4 mt-0.5 shrink-0"
                              aria-hidden="true"
                            />
                            <p className="break-words">{message.text}</p>
                          </div>
                          <button
                            type="button"
                            onClick={onRetryLast}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium text-[#111827] dark:text-[#F3F5F8] border border-[#D1D5DB] dark:border-[#2C333E] hover:bg-[#F9FAFB] dark:hover:bg-[#1E242D] rounded-md whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
                          >
                            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Try again</span>
                          </button>
                        </div>
                      ) : (
                        (() => {
                          const cleanText = sanitizeMarkdownHtml(message.text);
                          const { sections, unmatchedPlaces } = splitAssistantSections(
                            cleanText,
                            message.places || []
                          );
                          const markdownComponents = {
                            a: ({ href, children }: { href?: string; children?: React.ReactNode }) => {
                              const safeHref =
                                href && /^https?:\/\//i.test(href) ? href : undefined;
                              if (!safeHref) {
                                return <span>{children}</span>;
                              }
                              return (
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {children}
                                </a>
                              );
                            },
                          };

                          return (
                            <>
                              <div className="space-y-1">
                                {sections.map((section, idx) => {
                                  const place = section.place;
                                  if (!place || !place.imageUrl) {
                                    return (
                                      <div key={idx} className="concierge-prose">
                                        <ReactMarkdown
                                          remarkPlugins={[remarkGfm]}
                                          components={markdownComponents}
                                        >
                                          {section.markdown}
                                        </ReactMarkdown>
                                      </div>
                                    );
                                  }

                                  const isSaved =
                                    savedPlaceIds.has(place.uri) ||
                                    Boolean(place.placeId && savedPlaceIds.has(place.placeId));

                                  return (
                                    <div
                                      key={place.id || idx}
                                      className="flex flex-col sm:flex-row gap-4 items-start py-3 border-b border-[#ECEEF2] dark:border-[#232933] last:border-b-0"
                                    >
                                      <div className="flex-1 min-w-0 concierge-prose">
                                        <ReactMarkdown
                                          remarkPlugins={[remarkGfm]}
                                          components={markdownComponents}
                                        >
                                          {section.markdown}
                                        </ReactMarkdown>
                                      </div>

                                      <div
                                        data-venue-card
                                        className="w-full sm:w-48 lg:w-56 shrink-0 bg-secondary/60 dark:bg-[#1B2028] border border-border rounded-xl overflow-hidden shadow-xs hover:shadow-sm transition-shadow duration-200"
                                      >
                                        <a
                                          href={place.uri}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="block aspect-[4/3] w-full overflow-hidden bg-[#EEF2F0] dark:bg-[#14181E]"
                                        >
                                          <EditorialImage
                                            src={place.imageUrl}
                                            alt={place.title}
                                            fallbackTitle={place.title}
                                            className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                                          />
                                        </a>
                                        <div className="p-2.5 flex items-center justify-between gap-2">
                                          <a
                                            href={place.uri}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#14532D] dark:text-[#6EE7B7] hover:underline truncate"
                                          >
                                            <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                                            <span>Maps</span>
                                            {typeof place.rating === 'number' && (
                                              <span className="inline-flex items-center gap-0.5 text-[#6B7280] dark:text-[#8490A0] ml-1">
                                                <Star className="w-2.5 h-2.5 fill-current text-amber-500" aria-hidden="true" />
                                                {place.rating.toFixed(1)}
                                              </span>
                                            )}
                                          </a>
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant={isSaved ? 'default' : 'ghost'}
                                            onClick={() => onToggleSavePlace(place)}
                                            aria-pressed={isSaved}
                                            className="min-h-[26px] px-2 py-1 rounded-md text-[11px]"
                                          >
                                            {isSaved ? (
                                              <>
                                                <Check className="w-3 h-3" aria-hidden="true" />
                                                <span>Pinned</span>
                                              </>
                                            ) : (
                                              <>
                                                <Bookmark className="w-3 h-3" aria-hidden="true" />
                                                <span>Pin</span>
                                              </>
                                            )}
                                          </Button>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              <GroundedPlaceList
                                places={unmatchedPlaces}
                                savedPlaceIds={savedPlaceIds}
                                onToggleSave={onToggleSavePlace}
                                onAskAboutPlace={onAskAboutPlace}
                              />
                            </>
                          );
                        })()
                      )}
                    </div>
                  )}
                </article>
              );
            })}

            {isLoading && (
              <div
                role="status"
                aria-live="polite"
                className="bg-white dark:bg-[#14181E] border border-[#E4E7EC] dark:border-[#252B34] rounded-xl p-4 sm:p-6"
              >
                <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#ECEEF2] dark:border-[#232933]">
                  <span className="font-display text-sm font-medium text-[#111827] dark:text-[#F3F5F8] shrink-0">
                    Quarter
                  </span>
                  <span className="text-xs text-[#6B7280] dark:text-[#8490A0] truncate">
                    Curating weekend recommendations...
                  </span>
                </div>
                <div className="space-y-2.5 animate-pulse">
                  <div className="h-3.5 bg-[#ECEEF2] dark:bg-[#232933] rounded w-3/4" />
                  <div className="h-3.5 bg-[#ECEEF2] dark:bg-[#232933] rounded w-full" />
                  <div className="h-3.5 bg-[#ECEEF2] dark:bg-[#232933] rounded w-5/6" />
                  <div className="h-3.5 bg-[#ECEEF2] dark:bg-[#232933] rounded w-2/3" />
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Composer Dock */}
      <div className="shrink-0 bg-card/95 backdrop-blur-sm border-t border-border px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3.5 transition-colors duration-200">
        <div className="max-w-5xl mx-auto">
          {messages.length > 0 && !isLoading && !isRateLimited && (
            <div className="flex items-center gap-2 overflow-x-auto pb-2 editorial-scroll">
              {REFINEMENT_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onSendMessage(item.prompt)}
                  className="px-3 py-1.5 min-h-[34px] sm:min-h-[30px] text-xs font-medium text-[#4B5563] dark:text-[#A8B2C1] hover:text-[#111827] dark:hover:text-[#F3F5F8] bg-[#F8FAFC] dark:bg-[#1B2028] hover:bg-[#F3F4F6] dark:hover:bg-[#232933] border border-[#E4E7EC] dark:border-[#272E38] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-2 bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#D1D5DB] dark:border-[#2C333E] focus-within:border-[#14532D] dark:focus-within:border-[#4ADE80] focus-within:bg-white dark:focus-within:bg-[#1E242D] rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 transition-colors"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={handleTextareaChange}
              onKeyDown={handleKeyDown}
              disabled={isLoading || isRateLimited}
              aria-label="Ask Quarter for weekend recommendations"
              placeholder={
                isRateLimited
                  ? `Hourly limit reached (10/10). Next request available in ${resetMinutes ?? 1}m.`
                  : messages.length === 0
                    ? `Ask about restaurants, parks, or activities in ${brief.neighborhood.trim() || 'your area'}...`
                    : 'Ask a follow-up, swap a spot, or request a nearby park...'
              }
              className="flex-1 min-w-0 bg-transparent text-base sm:text-sm text-[#111827] dark:text-[#F3F5F8] placeholder:text-[#6B7280] dark:placeholder:text-[#7D8898] resize-none focus:outline-none py-1.5 max-h-[120px] sm:max-h-[140px] leading-relaxed disabled:opacity-70"
            />
            <Button
              type="submit"
              size="icon"
              disabled={isLoading || isRateLimited || !draft.trim()}
              aria-label="Send message"
              className="w-10 h-10 rounded-lg shrink-0"
            >
              <ArrowUp className="w-4 h-4" aria-hidden="true" />
            </Button>
          </form>

          <div className="mt-2 text-[11px] text-[#6B7280] dark:text-[#8490A0] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {rateLimit && (
                <Badge
                  variant={isRateLimited ? 'outline' : rateLimit.remaining <= 2 ? 'secondary' : 'accent'}
                  className={`font-mono tabular-nums whitespace-nowrap shrink-0 ${
                    isRateLimited
                      ? 'text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#7F1D1D]'
                      : rateLimit.remaining <= 2
                        ? 'text-[#B45309] dark:text-[#FCD34D]'
                        : ''
                  }`}
                >
                  {isRateLimited
                    ? `0/${rateLimit.limit} left · resets in ${resetMinutes ?? 1}m`
                    : `${rateLimit.remaining}/${rateLimit.limit} left this hour`}
                </Badge>
              )}
              <span className="hidden md:inline text-[#D1D5DB] dark:text-[#3A4352]" aria-hidden="true">
                ·
              </span>
              <span className="hidden md:block truncate min-w-0">
                {briefSummary}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0">
              {activeProvider !== 'groq' && (
                <span className="hidden lg:inline text-[#6B7280] dark:text-[#8490A0] whitespace-nowrap">
                  Add GROQ_API_KEY in Secrets
                </span>
              )}

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] sm:min-h-[32px] text-xs font-medium text-[#4B5563] dark:text-[#A8B2C1] hover:text-[#111827] dark:hover:text-[#F3F5F8] bg-[#F8FAFC] dark:bg-[#1B2028] hover:bg-white dark:hover:bg-[#1E242D] border border-[#E4E7EC] dark:border-[#272E38] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Dark</span>
                  </>
                )}
              </button>

              <ModelPicker
                models={models}
                selectedModel={selectedModel}
                onSelect={onSelectModel}
                disabled={isLoading}
              />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
