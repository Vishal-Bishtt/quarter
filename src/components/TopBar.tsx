import { Calendar, Compass, SlidersHorizontal } from 'lucide-react';

export type ActivePanel = 'concierge' | 'plan' | 'brief';

interface TopBarProps {
  activePanel: ActivePanel;
  onSelectPanel: (panel: ActivePanel) => void;
  planCount: number;
}

export function TopBar({
  activePanel,
  onSelectPanel,
  planCount,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 shrink-0 bg-white/95 dark:bg-[#14181E]/95 backdrop-blur-sm border-b border-[#E4E7EC] dark:border-[#252B34] transition-colors duration-200">
      <div className="w-full px-3.5 sm:px-6 h-12 md:h-14 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectPanel('concierge')}
          className="font-display text-lg md:text-xl font-medium tracking-tight text-[#111827] dark:text-[#F3F5F8] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] rounded-sm"
        >
          Quarter
        </button>

        {/* Zone 2: Concise single-line navigation links (tablet & desktop) */}
        <nav
          aria-label="Workspace sections"
          className="hidden md:flex items-center gap-6 lg:gap-8 text-sm font-medium"
        >
          <button
            type="button"
            onClick={() => onSelectPanel('concierge')}
            className={`relative py-4 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
              activePanel === 'concierge'
                ? 'text-[#111827] dark:text-[#F3F5F8]'
                : 'text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
            }`}
          >
            Concierge
            {activePanel === 'concierge' && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#14532D] dark:bg-[#4ADE80]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectPanel('brief')}
            className={`relative py-4 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
              activePanel === 'brief'
                ? 'text-[#111827] dark:text-[#F3F5F8]'
                : 'text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
            }`}
          >
            Preferences
            {activePanel === 'brief' && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#14532D] dark:bg-[#4ADE80]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectPanel('plan')}
            className={`relative py-4 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
              activePanel === 'plan'
                ? 'text-[#111827] dark:text-[#F3F5F8]'
                : 'text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
            }`}
          >
            <span>Weekend Plan</span>
            {planCount > 0 && (
              <span className="ml-1.5 font-mono text-xs tabular-nums text-[#14532D] dark:text-[#6EE7B7]">
                ({planCount})
              </span>
            )}
            {activePanel === 'plan' && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#14532D] dark:bg-[#4ADE80]" />
            )}
          </button>
        </nav>

        <div className="hidden md:block w-16 shrink-0" aria-hidden="true" />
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
