import { RotateCcw } from 'lucide-react';

export type ActivePanel = 'concierge' | 'plan' | 'brief';

interface TopBarProps {
  activePanel: ActivePanel;
  onSelectPanel: (panel: ActivePanel) => void;
  onNewPlan: () => void;
  planCount: number;
  hasMessages: boolean;
}

export function TopBar({
  activePanel,
  onSelectPanel,
  onNewPlan,
  planCount,
  hasMessages,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#14181E]/95 backdrop-blur-sm border-b border-[#E4E7EC] dark:border-[#252B34] transition-colors duration-200">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectPanel('concierge')}
          className="font-display text-xl font-medium tracking-tight text-[#111827] dark:text-[#F3F5F8] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] rounded-sm"
        >
          Quarter
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Workspace sections"
          className="flex items-center gap-5 sm:gap-7 text-sm font-medium"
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

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewPlan}
            disabled={!hasMessages && planCount === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-white bg-[#14532D] hover:bg-[#166534] dark:bg-[#1E6F43] dark:hover:bg-[#23824F] disabled:bg-[#E4E7EC] dark:disabled:bg-[#232933] disabled:text-[#6B7280] dark:disabled:text-[#647080] disabled:cursor-not-allowed rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Plan</span>
          </button>
        </div>
      </div>
    </header>
  );
}
