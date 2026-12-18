import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Calendar,
  Check,
  Copy,
  GripVertical,
  List,
  Loader2,
  Map as MapIcon,
  Navigation,
  Plus,
  Route,
  Share2,
  Trash2,
} from 'lucide-react';
import { Suspense, lazy, useRef, useState } from 'react';
import { toast } from 'sonner';
import { EASE_SMOOTH, gsap, useGSAP } from '../lib/gsap.ts';
import type {
  ItineraryItem,
  PlanDay,
  PlanSlot,
  ThemeMode,
  WeekendBrief,
} from '../types/concierge.ts';
import { buildGoogleMapsRouteUrl } from './SharedPlanView.tsx';
import { Badge } from './ui/badge.tsx';
import { Button } from './ui/button.tsx';

const ItineraryMap = lazy(() =>
  import('./ItineraryMap.tsx').then((m) => ({ default: m.ItineraryMap }))
);

interface ItineraryPanelProps {
  items: ItineraryItem[];
  brief: WeekendBrief;
  theme: ThemeMode;
  isLoading: boolean;
  onAddManualStop: (title: string, day: PlanDay, slot: PlanSlot) => void;
  onUpdateItem: (
    id: string,
    patch: Partial<Pick<ItineraryItem, 'day' | 'slot' | 'note' | 'estimatedCost'>>
  ) => void;
  onRemoveItem: (id: string) => void;
  onMoveItem: (id: string, direction: 'up' | 'down') => void;
  onReorderItems: (fromId: string, toId: string) => void;
  onClearPlan: () => void;
  onSuggestWeekend: () => void;
  onOptimizePlan: () => void;
  onSharePlan: () => Promise<void>;
  highlighted?: boolean;
}

const GROUP_MULTIPLIER: Record<WeekendBrief['groupSize'], number> = {
  solo: 1,
  couple: 2,
  small: 4,
  large: 6,
};

const DAYS: PlanDay[] = ['Saturday', 'Sunday'];
const SLOTS: PlanSlot[] = ['Morning', 'Afternoon', 'Evening'];

export function ItineraryPanel({
  items,
  brief,
  theme,
  isLoading,
  onAddManualStop,
  onUpdateItem,
  onRemoveItem,
  onMoveItem,
  onReorderItems,
  onClearPlan,
  onSuggestWeekend,
  onOptimizePlan,
  onSharePlan,
  highlighted,
}: ItineraryPanelProps) {
  const [dayFilter, setDayFilter] = useState<'All' | PlanDay>('All');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [newStopTitle, setNewStopTitle] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement | null>(null);
  const prevCountRef = useRef(items.length);

  useGSAP(
    () => {
      if (items.length > prevCountRef.current && listRef.current?.lastElementChild) {
        if (
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ) {
          prevCountRef.current = items.length;
          return;
        }
        gsap.fromTo(
          listRef.current.lastElementChild,
          { y: 10, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.32, ease: EASE_SMOOTH }
        );
      }
      prevCountRef.current = items.length;
    },
    { scope: listRef, dependencies: [items.length] }
  );

  const visibleItems =
    dayFilter === 'All' ? items : items.filter((item) => item.day === dayFilter);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newStopTitle.trim();
    if (!trimmed) return;
    const targetDay: PlanDay = dayFilter === 'Sunday' ? 'Sunday' : 'Saturday';
    const dayCount = items.filter((i) => i.day === targetDay).length;
    const targetSlot: PlanSlot =
      dayCount === 0 ? 'Morning' : dayCount === 1 ? 'Afternoon' : 'Evening';
    onAddManualStop(trimmed, targetDay, targetSlot);
    setNewStopTitle('');
  };

  const handleCopyPlan = async () => {
    if (items.length === 0) return;

    const lines: string[] = [
      `Weekend Plan — ${brief.neighborhood.trim() || 'Local Outing'} (${brief.budget})`,
      '',
    ];

    for (const day of DAYS) {
      const dayItems = items.filter((i) => i.day === day);
      if (dayItems.length === 0) continue;
      lines.push(day);
      for (const item of dayItems) {
        const noteText = item.note.trim() ? ` — ${item.note.trim()}` : '';
        lines.push(`  [${item.slot}] ${item.title}${noteText}`);
        lines.push(`  ${item.uri}`);
      }
      lines.push('');
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n').trim());
      setCopied(true);
      toast.success('Weekend plan copied to clipboard');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      toast.error('Could not copy to clipboard');
    }
  };

  return (
    <aside
      aria-label="Weekend itinerary"
      className={`h-full min-h-0 w-full flex flex-col bg-white dark:bg-[#14181E] lg:border-l border-[#E4E7EC] dark:border-[#252B34] transition-colors duration-200 ${
        highlighted ? 'lg:ring-1 lg:ring-inset lg:ring-[#14532D]/30 dark:lg:ring-[#4ADE80]/30' : ''
      }`}
    >
      {/* Header */}
      <div className="shrink-0 px-4 sm:px-6 lg:px-5 py-3.5 sm:py-4 border-b border-[#E4E7EC] dark:border-[#252B34]">
        <div className="max-w-2xl mx-auto w-full lg:max-w-none">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-medium text-foreground">
              Weekend Plan
            </h2>
            <div className="flex items-center gap-1.5">
              {items.length > 0 && (
                <div
                  role="group"
                  aria-label="Itinerary view mode"
                  className="inline-flex items-center p-0.5 rounded-md bg-secondary border border-border"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-pressed={viewMode === 'list'}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <List className="w-3 h-3" aria-hidden="true" />
                    <span>List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('map')}
                    aria-pressed={viewMode === 'map'}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      viewMode === 'map'
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <MapIcon className="w-3 h-3" aria-hidden="true" />
                    <span>Map</span>
                  </button>
                </div>
              )}
              <Badge variant="secondary" className="font-mono tabular-nums">
                {items.length} {items.length === 1 ? 'stop' : 'stops'}
              </Badge>
            </div>
          </div>

          {/* Day Segmented Filter */}
          <div
            role="group"
            aria-label="Filter itinerary by day"
            className="mt-3 grid grid-cols-3 gap-1 p-1 bg-[#F3F4F6] dark:bg-[#1B2028] rounded-md"
          >
            {(['All', 'Saturday', 'Sunday'] as const).map((tab) => {
              const active = dayFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setDayFilter(tab)}
                  aria-pressed={active}
                  className={`py-2 lg:py-1.5 px-2 text-xs font-medium rounded transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
                    active
                      ? 'bg-white dark:bg-[#262D37] text-[#111827] dark:text-[#F3F5F8] shadow-xs'
                      : 'text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          {/* Quick Add Stop Input */}
          <form onSubmit={handleManualSubmit} className="mt-3 flex items-center gap-1.5">
            <input
              type="text"
              value={newStopTitle}
              onChange={(e) => setNewStopTitle(e.target.value)}
              placeholder="Pin a place to your plan..."
              aria-label="Add a place to your weekend plan"
              className="flex-1 min-w-0 px-3 lg:px-2.5 py-2 lg:py-1.5 text-base sm:text-xs text-[#111827] dark:text-[#F3F5F8] placeholder:text-[#9CA3AF] dark:placeholder:text-[#647080] bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#E4E7EC] dark:border-[#2C333E] rounded-md focus:bg-white dark:focus:bg-[#1E242D] focus:border-[#14532D] dark:focus:border-[#4ADE80] focus:outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={!newStopTitle.trim()}
              aria-label="Add stop"
              className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] lg:min-w-[32px] lg:min-h-[32px] px-2.5 py-1.5 text-xs font-medium text-white bg-[#14532D] hover:bg-[#166534] dark:bg-[#1E6F43] dark:hover:bg-[#23824F] disabled:bg-[#E4E7EC] dark:disabled:bg-[#232933] disabled:text-[#9CA3AF] dark:disabled:text-[#647080] rounded-md transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4 lg:w-3.5 lg:h-3.5" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto editorial-scroll px-4 sm:px-6 lg:px-5 py-4">
        <div className="max-w-2xl mx-auto w-full lg:max-w-none">
          {items.length === 0 ? (
            <div className="py-8 sm:py-10 text-left space-y-4">
              <div className="w-9 h-9 rounded-lg bg-[#F5F6F7] dark:bg-[#1B2028] border border-[#E4E7EC] dark:border-[#272E38] flex items-center justify-center text-[#14532D] dark:text-[#6EE7B7]">
                <Calendar className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-base font-medium text-[#111827] dark:text-[#F3F5F8]">
                  No stops pinned yet
                </h3>
                <p className="mt-1.5 text-xs text-[#6B7280] dark:text-[#8490A0] leading-relaxed">
                  Ask the concierge for restaurants, parks, or neighborhood walks, then pin your favorites above to build your Saturday and Sunday schedule.
                </p>
              </div>
              <Button
                type="button"
                variant="subtle"
                disabled={isLoading}
                onClick={onSuggestWeekend}
                className="min-h-[40px] lg:min-h-[38px]"
              >
                Suggest a full weekend
              </Button>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="py-8 text-xs text-[#6B7280] dark:text-[#8490A0]">
              No stops assigned to {dayFilter} yet. Switch a saved stop’s day below or ask Quarter for {dayFilter} ideas.
            </div>
          ) : viewMode === 'map' ? (
            <Suspense
              fallback={
                <div className="h-[340px] flex items-center justify-center rounded-xl border border-border bg-secondary text-xs text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin mr-2" aria-hidden="true" />
                  Loading map…
                </div>
              }
            >
              <ItineraryMap
                items={visibleItems}
                neighborhood={brief.neighborhood}
                centerCoordinates={brief.coordinates}
                theme={theme}
              />
            </Suspense>
          ) : (
            <ol ref={listRef} className="divide-y divide-border">
              {visibleItems.map((item, idx) => (
                <li
                  key={item.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggedId(item.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', item.id);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverId !== item.id) setDragOverId(item.id);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const fromId = draggedId || e.dataTransfer.getData('text/plain');
                    if (fromId && fromId !== item.id) {
                      onReorderItems(fromId, item.id);
                    }
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  className={`py-4 first:pt-1 space-y-2.5 transition-all duration-150 ${
                    draggedId === item.id ? 'opacity-45' : ''
                  } ${
                    dragOverId === item.id && draggedId !== item.id
                      ? 'ring-1 ring-[#14532D] dark:ring-[#6EE7B7] rounded-lg px-2 bg-[#F0FDF4]/50 dark:bg-[#14532D]/15'
                      : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex items-baseline gap-1.5">
                      <span
                        title="Drag to reorder"
                        className="text-[#9CA3AF] dark:text-[#647080] hover:text-foreground cursor-grab active:cursor-grabbing self-center shrink-0"
                        aria-hidden="true"
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[#6B7280] dark:text-[#8490A0] shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <a
                        href={item.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-medium text-[#111827] dark:text-[#F3F5F8] hover:text-[#14532D] dark:hover:text-[#6EE7B7] transition-colors inline-flex items-center gap-1 group leading-snug min-w-0"
                      >
                        <span className="break-words">{item.title}</span>
                        <ArrowUpRight
                          className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#8490A0] group-hover:text-[#14532D] dark:group-hover:text-[#6EE7B7] shrink-0"
                          aria-hidden="true"
                        />
                      </a>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMoveItem(item.id, 'up')}
                        disabled={idx === 0}
                        aria-label={`Move ${item.title} up`}
                        className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] lg:min-w-[26px] lg:min-h-[26px] text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8] disabled:opacity-30 rounded cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveItem(item.id, 'down')}
                        disabled={idx === visibleItems.length - 1}
                        aria-label={`Move ${item.title} down`}
                        className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] lg:min-w-[26px] lg:min-h-[26px] text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8] disabled:opacity-30 rounded cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        aria-label={`Remove ${item.title} from weekend plan`}
                        className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] lg:min-w-[26px] lg:min-h-[26px] text-[#6B7280] dark:text-[#8490A0] hover:text-[#B91C1C] dark:hover:text-[#F87171] rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Day & Time Slot Controls */}
                  <div className="pl-5 flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Day for ${item.title}`}
                      value={item.day}
                      onChange={(e) =>
                        onUpdateItem(item.id, { day: e.target.value as PlanDay })
                      }
                      className="min-h-[34px] lg:min-h-[28px] text-sm sm:text-xs text-[#374151] dark:text-[#D4DCE7] bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#E4E7EC] dark:border-[#2C333E] rounded px-2 py-1 focus:border-[#14532D] dark:focus:border-[#4ADE80] focus:outline-none cursor-pointer"
                    >
                      {DAYS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Time slot for ${item.title}`}
                      value={item.slot}
                      onChange={(e) =>
                        onUpdateItem(item.id, { slot: e.target.value as PlanSlot })
                      }
                      className="min-h-[34px] lg:min-h-[28px] text-sm sm:text-xs text-[#374151] dark:text-[#D4DCE7] bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#E4E7EC] dark:border-[#2C333E] rounded px-2 py-1 focus:border-[#14532D] dark:focus:border-[#4ADE80] focus:outline-none cursor-pointer"
                    >
                      {SLOTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    <div className="inline-flex items-center bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#E4E7EC] dark:border-[#2C333E] rounded px-2 py-1 min-h-[34px] lg:min-h-[28px] focus-within:border-[#14532D] dark:focus-within:border-[#4ADE80]">
                      <span className="text-xs text-[#6B7280] dark:text-[#8490A0] mr-1">₹</span>
                      <input
                        type="number"
                        min={0}
                        max={500000}
                        step={50}
                        value={item.estimatedCost ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          onUpdateItem(item.id, {
                            estimatedCost: raw === '' ? undefined : Math.max(0, Number(raw)),
                          });
                        }}
                        placeholder="per person"
                        aria-label={`Estimated cost per person for ${item.title}`}
                        className="w-[74px] bg-transparent text-xs font-mono tabular-nums text-[#374151] dark:text-[#D4DCE7] placeholder:text-[#9CA3AF] dark:placeholder:text-[#647080] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Personal Note */}
                  <div className="pl-5">
                    <input
                      type="text"
                      value={item.note}
                      onChange={(e) => onUpdateItem(item.id, { note: e.target.value })}
                      placeholder="Add a note (e.g. book patio for 7 PM)..."
                      aria-label={`Note for ${item.title}`}
                      className="w-full text-sm sm:text-xs text-[#4B5563] dark:text-[#A8B2C1] placeholder:text-[#9CA3AF] dark:placeholder:text-[#647080] bg-transparent border-b border-transparent hover:border-[#E4E7EC] dark:hover:border-[#2C333E] focus:border-[#14532D] dark:focus:border-[#4ADE80] focus:outline-none py-1.5 lg:py-1 transition-colors"
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {/* Action Footer */}
      {items.length > 0 && (
        <div className="shrink-0 px-4 sm:px-6 lg:px-5 py-3.5 border-t border-[#E4E7EC] dark:border-[#252B34] bg-[#FAFAFB] dark:bg-[#11151B]">
          <div className="max-w-2xl mx-auto w-full lg:max-w-none space-y-2.5">
            {(() => {
              const perPersonTotal = visibleItems.reduce(
                (sum, item) => sum + (item.estimatedCost ?? 0),
                0
              );
              if (perPersonTotal <= 0) return null;
              const groupCount = GROUP_MULTIPLIER[brief.groupSize] ?? 2;
              const groupTotal = perPersonTotal * groupCount;
              return (
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-card border border-border text-xs">
                  <span className="text-muted-foreground">Est. budget</span>
                  <div className="font-mono tabular-nums text-right">
                    <span className="font-semibold text-foreground">
                      ₹{perPersonTotal.toLocaleString('en-IN')}
                    </span>
                    <span className="text-muted-foreground">/person</span>
                    {groupCount > 1 && (
                      <span className="text-muted-foreground ml-1.5">
                        · ₹{groupTotal.toLocaleString('en-IN')} total
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}
            {items.length >= 2 && (
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={onOptimizePlan}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 lg:py-2 min-h-[42px] lg:min-h-[38px] text-xs font-medium text-white bg-[#14532D] hover:bg-[#166534] dark:bg-[#1E6F43] dark:hover:bg-[#23824F] disabled:bg-[#E4E7EC] dark:disabled:bg-[#232933] disabled:text-[#6B7280] dark:disabled:text-[#647080] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Route className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Optimize route & timing</span>
                </button>

                {(() => {
                  const routeUrl = buildGoogleMapsRouteUrl(visibleItems, brief.neighborhood);
                  if (!routeUrl) return null;
                  return (
                    <a
                      href={routeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] text-xs font-medium text-[#14532D] dark:text-[#6EE7B7] bg-[#F0FDF4] dark:bg-[#14532D]/25 hover:bg-[#DCFCE7] dark:hover:bg-[#14532D]/40 border border-[#14532D]/25 dark:border-[#4ADE80]/30 rounded-md transition-colors whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Open route in Google Maps</span>
                      <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                    </a>
                  );
                })()}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleCopyPlan}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] lg:min-h-[36px] text-xs font-medium text-[#111827] dark:text-[#E5E9F0] bg-white dark:bg-[#1B2028] hover:bg-[#F3F4F6] dark:hover:bg-[#242B35] border border-[#D1D5DB] dark:border-[#2C333E] rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#14532D] dark:text-[#6EE7B7]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#8490A0]" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={sharing}
                onClick={() => {
                  setSharing(true);
                  void onSharePlan().finally(() => setSharing(false));
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] lg:min-h-[36px] text-xs font-medium text-[#111827] dark:text-[#E5E9F0] bg-white dark:bg-[#1B2028] hover:bg-[#F3F4F6] dark:hover:bg-[#242B35] border border-[#D1D5DB] dark:border-[#2C333E] rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {sharing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#8490A0]" aria-hidden="true" />
                )}
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={onClearPlan}
                className="px-2.5 py-2 min-h-[40px] lg:min-h-[36px] text-xs font-medium text-[#6B7280] dark:text-[#8490A0] hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors whitespace-nowrap cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
