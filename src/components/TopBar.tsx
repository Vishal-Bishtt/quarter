import { Calendar, Compass, Search, SlidersHorizontal } from 'lucide-react';
import { cn } from '../lib/utils.ts';
import { Badge } from './ui/badge.tsx';

export type ActivePanel = 'concierge' | 'plan' | 'brief';

interface TopBarProps {
  activePanel: ActivePanel;
  onSelectPanel: (panel: ActivePanel) => void;
  onOpenCommandPalette: () => void;
  planCount: number;
}

export function TopBar({
  activePanel,
  onSelectPanel,
  onOpenCommandPalette,
  planCount,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 shrink-0 bg-card/90 backdrop-blur-md border-b border-border transition-colors duration-200">
      <div className="w-full px-3.5 sm:px-6 h-12 md:h-14 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectPanel('concierge')}
          className="font-display text-lg md:text-xl font-medium tracking-tight text-foreground whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring rounded-sm"
        >
          Quarter
        </button>

        {/* Zone 2: Concise single-line navigation links (tablet & laptop where panes tab) */}
        <nav
          aria-label="Workspace sections"
          className="hidden md:flex xl:hidden items-center gap-1.5 p-1 rounded-xl bg-secondary/70 border border-border text-xs sm:text-sm font-medium"
        >
          <button
            type="button"
            onClick={() => onSelectPanel('concierge')}
            className={cn(
              'px-3.5 py-1.5 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              activePanel === 'concierge'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Concierge
          </button>

          <button
            type="button"
            onClick={() => onSelectPanel('brief')}
            className={cn(
              'px-3.5 py-1.5 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              activePanel === 'brief'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Preferences
          </button>

          <button
            type="button"
            onClick={() => onSelectPanel('plan')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              activePanel === 'plan'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>Weekend Plan</span>
            {planCount > 0 && (
              <Badge variant="accent" className="font-mono tabular-nums px-1.5 py-0 text-[10px]">
                {planCount}
              </Badge>
            )}
          </button>
        </nav>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette"
          className="hidden md:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-secondary/70 hover:bg-secondary text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
        >
          <Search className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Quick jump</span>
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-card border border-border rounded">
            Ctrl K
          </kbd>
        </button>
      </div>
    </header>
  );
}

interface MobileBottomNavProps {
  activePanel: ActivePanel;
  onSelectPanel: (panel: ActivePanel) => void;
  planCount: number;
}

export function MobileBottomNav({
  activePanel,
  onSelectPanel,
  planCount,
}: MobileBottomNavProps) {
  const items: {
    id: ActivePanel;
    label: string;
    icon: typeof Compass;
    count?: number;
  }[] = [
    { id: 'concierge', label: 'Concierge', icon: Compass },
    { id: 'brief', label: 'Preferences', icon: SlidersHorizontal },
    { id: 'plan', label: 'Plan', icon: Calendar, count: planCount },
  ];

  return (
    <nav
      aria-label="Mobile workspace navigation"
      className="md:hidden shrink-0 z-30 bg-white/95 dark:bg-[#14181E]/95 backdrop-blur-sm border-t border-[#E4E7EC] dark:border-[#252B34] pb-safe transition-colors duration-200"
    >
      <div className="grid grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activePanel === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPanel(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[50px] pt-1.5 pb-1 text-[11px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
                active
                  ? 'text-[#14532D] dark:text-[#6EE7B7]'
                  : 'text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
              }`}
            >
              {active && (
                <span className="absolute top-0 inset-x-6 h-[2px] bg-[#14532D] dark:bg-[#4ADE80] rounded-b-full" />
              )}
              <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="leading-none">
                {item.label}
                {item.count !== undefined && item.count > 0 && (
                  <span className="ml-1 font-mono tabular-nums">
                    ({item.count})
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
