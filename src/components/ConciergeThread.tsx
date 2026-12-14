import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  Compass,
  MapPin,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  formatBriefSummary,
  HERO_PROMENADE_IMAGE,
  REFINEMENT_PROMPTS,
  STARTER_PROMPTS,
} from '../data/presets.ts';
import type {
  ChatMessage,
  ConciergeProvider,
  GroqModelOption,
  GroundedPlace,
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
  onSendMessage,
  onRetryLast,
  onToggleSavePlace,
  onAskAboutPlace,
  onOpenPreferences,
}: ConciergeThreadProps) {
  const [draft, setDraft] = useState('');
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isLoading]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isLoading) return;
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
    <main className="flex-1 min-w-0 h-full flex flex-col bg-[#F5F6F7] dark:bg-[#0D1014] transition-colors duration-200">
      {/* Compact active-brief bar for smaller viewports where left rail is hidden */}
      <div className="xl:hidden bg-white dark:bg-[#14181E] border-b border-[#E4E7EC] dark:border-[#252B34] px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-2 text-xs text-[#4B5563] dark:text-[#A8B2C1]">
          <MapPin
            className="w-3.5 h-3.5 text-[#14532D] dark:text-[#6EE7B7] shrink-0"
            aria-hidden="true"
          />
          <span className="truncate">{briefSummary}</span>
        </div>
        <button
          type="button"
          onClick={onOpenPreferences}
          className="text-xs font-medium text-[#14532D] dark:text-[#6EE7B7] hover:text-[#166534] dark:hover:text-[#A7F3D0] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Edit brief
        </button>
      </div>

      {/* Scrollable Thread or Editorial Welcome */}
      <div className="flex-1 overflow-y-auto editorial-scroll">
        {messages.length === 0 ? (
          <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
            {/* Hero Editorial Frame */}
            <section className="relative overflow-hidden rounded-xl border border-[#E4E7EC] dark:border-[#252B34] bg-[#111827] aspect-[16/8.2] min-h-[220px]">
              <EditorialImage
                src={HERO_PROMENADE_IMAGE}
                alt="Sunlit urban neighborhood promenade lined with outdoor cafes and lush trees"
                fallbackTitle="Local Weekend Concierge"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/35 to-black/10" />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 text-white">
                <p className="text-xs text-white/80 font-medium mb-1.5">
                  {brief.neighborhood.trim() || 'Your Neighborhood'}
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>Local Weekend Concierge</span>
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight leading-tight max-w-xl">
                  Plan a local weekend worth stepping out for.
                </h1>
                <p className="mt-2 text-sm text-white/85 max-w-lg leading-relaxed">
                  Ask for restaurants, parks, coffee spots, or a full Saturday–Sunday route tailored to your group and budget.
                </p>
              </div>
            </section>

            {/* Starter Prompts Grid */}
            <section aria-labelledby="starter-prompts-heading">
              <div className="flex items-baseline justify-between mb-3">
                <h2
                  id="starter-prompts-heading"
                  className="font-display text-lg font-medium text-[#111827] dark:text-[#F3F5F8]"
                >
                  Start with a weekend mood
                </h2>
                <span className="text-xs text-[#6B7280] dark:text-[#8490A0] hidden sm:inline">
                  {briefSummary}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter.id}
                    type="button"
                    disabled={isLoading}
                    onClick={() => onSendMessage(starter.buildPrompt(brief))}
                    className="group text-left bg-white dark:bg-[#14181E] border border-[#E4E7EC] dark:border-[#252B34] hover:border-[#14532D]/45 dark:hover:border-[#4ADE80]/45 rounded-xl overflow-hidden transition-colors duration-150 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
                  >
                    {starter.image && (
                      <div className="aspect-[16/9] w-full overflow-hidden bg-[#EEF2F0] dark:bg-[#1B2028]">
                        <EditorialImage
                          src={starter.image}
                          alt={starter.imageAlt || starter.title}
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
                ))}
              </div>
            </section>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto px-4 sm:px-8 py-6 space-y-6">
            {messages.map((message) => {
              const isUser = message.role === 'user';

              return (
                <article
                  key={message.id}
                  className={
                    isUser
                      ? 'flex flex-col items-end'
                      : 'bg-white dark:bg-[#14181E] border border-[#E4E7EC] dark:border-[#252B34] rounded-xl p-5 sm:p-6'
                  }
                >
                  {isUser ? (
                    <div className="max-w-[85%] sm:max-w-[78%]">
                      <div className="flex items-center justify-end gap-2 text-xs text-[#6B7280] dark:text-[#8490A0] mb-1.5">
                        <span>You</span>
                        <span aria-hidden="true">·</span>
                        <time className="font-mono tabular-nums">{message.timestamp}</time>
                      </div>
                      <div className="bg-[#111827] dark:bg-[#1E6F43] text-white rounded-xl px-4 py-3 text-sm leading-relaxed">
                        {message.text}
                      </div>
                      {message.briefSummary && (
                        <p className="mt-1.5 text-[11px] text-[#6B7280] dark:text-[#8490A0] text-right">
                          {message.briefSummary}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between gap-4 pb-3 mb-3 border-b border-[#ECEEF2] dark:border-[#232933]">
                        <div className="flex items-baseline gap-2 text-xs text-[#6B7280] dark:text-[#8490A0]">
                          <span className="font-display text-sm font-medium text-[#111827] dark:text-[#F3F5F8]">
                            Quarter
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Local Concierge</span>
                        </div>
                        <time className="text-xs font-mono tabular-nums text-[#6B7280] dark:text-[#8490A0]">
                          {message.timestamp}
                        </time>
                      </div>

                      {message.error ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-1">
                          <div className="flex items-start gap-2.5 text-sm text-[#991B1B] dark:text-[#FCA5A5]">
                            <AlertCircle
                              className="w-4 h-4 mt-0.5 shrink-0"
                              aria-hidden="true"
                            />
                            <p>{message.text}</p>
                          </div>
                          <button
                            type="button"
                            onClick={onRetryLast}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] dark:text-[#F3F5F8] border border-[#D1D5DB] dark:border-[#2C333E] hover:bg-[#F9FAFB] dark:hover:bg-[#1E242D] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Try again</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="concierge-prose">
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                a: ({ href, children }) => {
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
                              }}
                            >
                              {message.text}
                            </ReactMarkdown>
                          </div>

                          <GroundedPlaceList
                            places={message.places || []}
                            savedPlaceIds={savedPlaceIds}
                            onToggleSave={onToggleSavePlace}
                            onAskAboutPlace={onAskAboutPlace}
                          />
                        </>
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
                className="bg-white dark:bg-[#14181E] border border-[#E4E7EC] dark:border-[#252B34] rounded-xl p-5 sm:p-6"
              >
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#ECEEF2] dark:border-[#232933]">
                  <span className="font-display text-sm font-medium text-[#111827] dark:text-[#F3F5F8]">
                    Quarter
                  </span>
                  <span className="text-xs text-[#6B7280] dark:text-[#8490A0]">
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
      <div className="bg-white dark:bg-[#14181E] border-t border-[#E4E7EC] dark:border-[#252B34] px-4 sm:px-8 py-3.5 transition-colors duration-200">
        <div className="max-w-3xl mx-auto">
          {messages.length > 0 && !isLoading && (
            <div className="flex items-center gap-2 overflow-x-auto pb-2.5 editorial-scroll">
              {REFINEMENT_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onSendMessage(item.prompt)}
                  className="px-3 py-1.5 text-xs font-medium text-[#4B5563] dark:text-[#A8B2C1] hover:text-[#111827] dark:hover:text-[#F3F5F8] bg-[#F8FAFC] dark:bg-[#1B2028] hover:bg-[#F3F4F6] dark:hover:bg-[#232933] border border-[#E4E7EC] dark:border-[#272E38] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-2.5 bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#D1D5DB] dark:border-[#2C333E] focus-within:border-[#14532D] dark:focus-within:border-[#4ADE80] focus-within:bg-white dark:focus-within:bg-[#1E242D] rounded-xl px-3.5 py-2.5 transition-colors"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={handleTextareaChange}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              aria-label="Ask Quarter for weekend recommendations"
              placeholder={
                messages.length === 0
                  ? `Ask about restaurants, parks, or activities in ${brief.neighborhood.trim() || 'your area'}...`
                  : 'Ask a follow-up, swap a spot, or request a nearby park...'
              }
              className="flex-1 bg-transparent text-sm text-[#111827] dark:text-[#F3F5F8] placeholder:text-[#6B7280] dark:placeholder:text-[#7D8898] resize-none focus:outline-none py-1.5 max-h-[140px] leading-relaxed"
            />
            <button
              type="submit"
              disabled={isLoading || !draft.trim()}
              aria-label="Send message"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#14532D] hover:bg-[#166534] dark:bg-[#1E6F43] dark:hover:bg-[#23824F] disabled:bg-[#E4E7EC] dark:disabled:bg-[#232933] disabled:text-[#9CA3AF] dark:disabled:text-[#647080] text-white transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
            >
              <ArrowUp className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <div className="mt-2.5 text-[11px] text-[#6B7280] dark:text-[#8490A0] flex flex-wrap items-center justify-between gap-2.5">
            <span className="truncate max-w-full sm:max-w-[48%]">
              Tailored to: {briefSummary}
            </span>

            <div className="flex items-center gap-2 shrink-0">
              {activeProvider !== 'groq' && (
                <span className="hidden md:inline text-[#6B7280] dark:text-[#8490A0] whitespace-nowrap">
                  Add GROQ_API_KEY in Secrets
                </span>
              )}

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#4B5563] dark:text-[#A8B2C1] hover:text-[#111827] dark:hover:text-[#F3F5F8] bg-[#F8FAFC] dark:bg-[#1B2028] hover:bg-white dark:hover:bg-[#1E242D] border border-[#E4E7EC] dark:border-[#272E38] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Dark</span>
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
