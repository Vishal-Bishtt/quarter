import {
  Compass,
  MapPin,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Share2,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NEIGHBORHOOD_PRESETS, type NeighborhoodPreset } from '../data/presets.ts';
import { EASE_SMOOTH, gsap, useGSAP } from '../lib/gsap.ts';
import type { ChatSessionRecord, ThemeMode } from '../types/concierge.ts';
import type { ActivePanel } from './TopBar.tsx';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  chats: ChatSessionRecord[];
  onStartNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onSelectPreset: (preset: NeighborhoodPreset) => void;
  onSelectPanel: (panel: ActivePanel) => void;
  onSuggestWeekend: () => void;
  onSharePlan: () => Promise<void>;
  hasPlanItems: boolean;
}

interface PaletteItem {
  id: string;
  group: 'Actions' | 'Indian Cities' | 'Recent Chats';
  label: string;
  hint?: string;
  icon: typeof Compass;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  theme,
  onToggleTheme,
  chats,
  onStartNewChat,
  onSelectChat,
  onSelectPreset,
  onSelectPanel,
  onSuggestWeekend,
  onSharePlan,
  hasPlanItems,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useGSAP(
    () => {
      if (!open || !dialogRef.current) return;
      if (
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      gsap.fromTo(
        dialogRef.current,
        { opacity: 0, y: -10, scale: 0.98 },
        { opacity: 1, y: 0, scale: 1, duration: 0.18, ease: EASE_SMOOTH }
      );
    },
    { scope: dialogRef, dependencies: [open] }
  );

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      {
        id: 'new-chat',
        group: 'Actions',
        label: 'Start a new concierge chat',
        hint: 'Clear thread',
        icon: Plus,
        run: onStartNewChat,
      },
      {
        id: 'suggest-weekend',
        group: 'Actions',
        label: 'Suggest a full Saturday–Sunday plan',
        hint: 'AI itinerary',
        icon: Sparkles,
        run: onSuggestWeekend,
      },
      {
        id: 'toggle-theme',
        group: 'Actions',
        label: theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme',
        hint: 'Appearance',
        icon: theme === 'dark' ? Sun : Moon,
        run: onToggleTheme,
      },
      {
        id: 'panel-concierge',
        group: 'Actions',
        label: 'Go to Concierge',
        icon: Compass,
        run: () => onSelectPanel('concierge'),
      },
      {
        id: 'panel-brief',
        group: 'Actions',
        label: 'Go to Weekend Brief / Preferences',
        icon: MapPin,
        run: () => onSelectPanel('brief'),
      },
      {
        id: 'panel-plan',
        group: 'Actions',
        label: 'Go to Weekend Plan',
        icon: Compass,
        run: () => onSelectPanel('plan'),
      },
    ];

    if (hasPlanItems) {
      actions.splice(2, 0, {
        id: 'share-plan',
        group: 'Actions',
        label: 'Share Weekend Plan link',
        hint: 'Copy public URL',
        icon: Share2,
        run: () => void onSharePlan(),
      });
    }

    const cityItems: PaletteItem[] = NEIGHBORHOOD_PRESETS.map((preset) => ({
      id: `city-${preset.label}`,
      group: 'Indian Cities',
      label: preset.label,
      hint: preset.city,
      icon: MapPin,
      run: () => onSelectPreset(preset),
    }));

    const chatItems: PaletteItem[] = chats.map((chat) => ({
      id: `chat-${chat.id}`,
      group: 'Recent Chats',
      label: chat.title,
      hint: chat.briefSummary,
      icon: MessageSquare,
      run: () => onSelectChat(chat.id),
    }));

    return [...actions, ...cityItems, ...chatItems];
  }, [
    theme,
    hasPlanItems,
    chats,
    onStartNewChat,
    onSuggestWeekend,
    onToggleTheme,
    onSelectPanel,
    onSharePlan,
    onSelectPreset,
    onSelectChat,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint && item.hint.toLowerCase().includes(q)) ||
        item.group.toLowerCase().includes(q)
    );
  }, [allItems, query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/45 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border">
          <Search className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to a city, recent chat, or action..."
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground bg-secondary border border-border rounded">
            ESC
          </kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto editorial-scroll p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No matching commands or cities.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-accent text-accent-foreground'
                      : 'text-foreground hover:bg-secondary'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 opacity-75" aria-hidden="true" />
                    <span className="text-xs sm:text-sm font-medium truncate">
                      {item.label}
                    </span>
                  </div>
                  {item.hint && (
                    <span className="text-[11px] text-muted-foreground truncate max-w-[140px] shrink-0">
                      {item.hint}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
