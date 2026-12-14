import { LocateFixed, Loader2, MapPin, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import {
  BUDGET_OPTIONS,
  FOCUS_CATEGORIES,
  GROUP_NOTE_OPTIONS,
  GROUP_SIZE_OPTIONS,
  NEIGHBORHOOD_PRESETS,
  WEEKEND_WINDOWS,
} from '../data/presets.ts';
import type {
  FocusCategory,
  GroupNoteOption,
  ThemeMode,
  WeekendBrief,
} from '../types/concierge.ts';

interface BriefSidebarProps {
  brief: WeekendBrief;
  onChange: (next: WeekendBrief) => void;
  theme: ThemeMode;
  onThemeChange: (next: ThemeMode) => void;
  highlighted?: boolean;
}

export function BriefSidebar({
  brief,
  onChange,
  theme,
  onThemeChange,
  highlighted,
}: BriefSidebarProps) {
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Location access is unavailable in this browser. Type your neighborhood above.');
      return;
    }

    setLocating(true);
    setGeoMessage(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        onChange({
          ...brief,
          neighborhood: `Near ${latitude.toFixed(3)}, ${longitude.toFixed(3)}`,
          coordinates: { latitude, longitude },
          locationSource: 'gps',
        });
        setLocating(false);
        setGeoMessage('Using your live coordinates for nearby results.');
      },
      () => {
        setLocating(false);
        setGeoMessage('Location permission denied. Enter any neighborhood or city name instead.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const toggleFocus = (category: FocusCategory) => {
    const exists = brief.focuses.includes(category);
    const nextFocuses = exists
      ? brief.focuses.filter((c) => c !== category)
      : [...brief.focuses, category];
    onChange({ ...brief, focuses: nextFocuses });
  };

  const toggleNote = (note: GroupNoteOption) => {
    const exists = brief.notes.includes(note);
    const nextNotes = exists
      ? brief.notes.filter((n) => n !== note)
      : [...brief.notes, note];
    onChange({ ...brief, notes: nextNotes });
  };

  const activeBudgetGuide =
    BUDGET_OPTIONS.find((item) => item.value === brief.budget)?.range ?? '';

  return (
    <aside
      aria-label="Weekend preferences"
      className={`h-full w-full flex flex-col bg-white dark:bg-[#14181E] border-r border-[#E4E7EC] dark:border-[#252B34] transition-colors duration-200 ${
        highlighted ? 'ring-1 ring-inset ring-[#14532D]/30 dark:ring-[#4ADE80]/30' : ''
      }`}
    >
      <div className="px-5 py-4 border-b border-[#E4E7EC] dark:border-[#252B34]">
        <h2 className="font-display text-lg font-medium text-[#111827] dark:text-[#F3F5F8]">
          Weekend Brief
        </h2>
        <p className="mt-1 text-xs text-[#6B7280] dark:text-[#8490A0] leading-relaxed">
          Every recommendation adapts to your neighborhood, group, and budget in real time.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto editorial-scroll px-5 py-5 space-y-6">
        {/* Neighborhood & Geolocation */}
        <section aria-labelledby="brief-neighborhood-label">
          <div className="flex items-center justify-between gap-2 mb-2">
            <label
              id="brief-neighborhood-label"
              htmlFor="neighborhood-input"
              className="text-xs font-semibold text-[#111827] dark:text-[#E5E9F0]"
            >
              Neighborhood or City
            </label>
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={locating}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#14532D] dark:text-[#6EE7B7] hover:text-[#166534] dark:hover:text-[#A7F3D0] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] rounded-sm"
            >
              {locating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{locating ? 'Locating...' : 'Use my location'}</span>
            </button>
          </div>

          <div className="relative">
            <MapPin
              className="w-4 h-4 text-[#6B7280] dark:text-[#8490A0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="neighborhood-input"
              type="text"
              value={brief.neighborhood}
              onChange={(e) =>
                onChange({
                  ...brief,
                  neighborhood: e.target.value,
                  coordinates: null,
                  locationSource: 'manual',
                })
              }
              placeholder="e.g. Indiranagar, Bengaluru"
              className="w-full pl-9 pr-3 py-2.5 text-sm text-[#111827] dark:text-[#F3F5F8] placeholder:text-[#9CA3AF] dark:placeholder:text-[#647080] bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#D1D5DB] dark:border-[#2C333E] rounded-md focus:bg-white dark:focus:bg-[#1E242D] focus:border-[#14532D] dark:focus:border-[#4ADE80] focus:outline-none transition-colors"
            />
          </div>

          {geoMessage && (
            <p className="mt-1.5 text-xs text-[#4B5563] dark:text-[#A8B2C1] leading-snug">
              {geoMessage}
            </p>
          )}

          {brief.coordinates && (
            <p className="mt-1.5 text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#8490A0]">
              {brief.locationSource === 'gps' ? 'GPS anchored' : 'Area coordinates'} ·{' '}
              {brief.coordinates.latitude.toFixed(4)}, {brief.coordinates.longitude.toFixed(4)}
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1.5">
            {NEIGHBORHOOD_PRESETS.map((preset) => {
              const isSelected = brief.neighborhood === preset.label;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setGeoMessage(null);
                    onChange({
                      ...brief,
                      neighborhood: preset.label,
                      coordinates: preset.coordinates,
                      locationSource: 'preset',
                    });
                  }}
                  className={`text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
                    isSelected
                      ? 'font-semibold text-[#14532D] dark:text-[#6EE7B7] underline underline-offset-4'
                      : 'text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
                  }`}
                >
                  {preset.label.split(',')[0]}
                </button>
              );
            })}
          </div>
        </section>

        <hr className="border-[#E4E7EC] dark:border-[#252B34]" />

        {/* Group Size */}
        <section aria-labelledby="brief-group-label">
          <div className="flex items-baseline justify-between mb-2">
            <span
              id="brief-group-label"
              className="text-xs font-semibold text-[#111827] dark:text-[#E5E9F0]"
            >
              Group Size
            </span>
            <span className="text-xs font-mono tabular-nums text-[#6B7280] dark:text-[#8490A0]">
              {GROUP_SIZE_OPTIONS.find((o) => o.value === brief.groupSize)?.short}
            </span>
          </div>
          <div
            role="group"
            aria-labelledby="brief-group-label"
            className="grid grid-cols-4 gap-1 p-1 bg-[#F3F4F6] dark:bg-[#1B2028] rounded-md"
          >
            {GROUP_SIZE_OPTIONS.map((option) => {
              const active = brief.groupSize === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onChange({ ...brief, groupSize: option.value })}
                  aria-pressed={active}
                  className={`py-2 px-2 text-xs font-medium rounded transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
                    active
                      ? 'bg-white dark:bg-[#262D37] text-[#111827] dark:text-[#F3F5F8] shadow-xs'
                      : 'text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Budget (Indian Rupees) */}
        <section aria-labelledby="brief-budget-label">
          <div className="flex items-baseline justify-between mb-2">
            <span
              id="brief-budget-label"
              className="text-xs font-semibold text-[#111827] dark:text-[#E5E9F0]"
            >
              Budget
            </span>
            <span className="text-xs font-mono tabular-nums text-[#6B7280] dark:text-[#8490A0]">
              {activeBudgetGuide}
            </span>
          </div>
          <div
            role="group"
            aria-labelledby="brief-budget-label"
            className="grid grid-cols-4 gap-1 p-1 bg-[#F3F4F6] dark:bg-[#1B2028] rounded-md"
          >
            {BUDGET_OPTIONS.map((option) => {
              const active = brief.budget === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onChange({ ...brief, budget: option.value })}
                  aria-pressed={active}
                  className={`py-2 px-2 text-xs font-mono font-medium rounded transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
                    active
                      ? 'bg-white dark:bg-[#262D37] text-[#14532D] dark:text-[#6EE7B7] shadow-xs'
                      : 'text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
                  }`}
                >
                  {option.value}
                </button>
              );
            })}
          </div>
        </section>

        <hr className="border-[#E4E7EC] dark:border-[#252B34]" />

        {/* Timing Window */}
        <section aria-labelledby="brief-window-label">
          <span
            id="brief-window-label"
            className="block text-xs font-semibold text-[#111827] dark:text-[#E5E9F0] mb-2"
          >
            Timing
          </span>
          <div
            role="group"
            aria-labelledby="brief-window-label"
            className="grid grid-cols-3 gap-1.5"
          >
            {WEEKEND_WINDOWS.map((win) => {
              const active = brief.window === win;
              return (
                <button
                  key={win}
                  type="button"
                  onClick={() => onChange({ ...brief, window: win })}
                  aria-pressed={active}
                  className={`px-2.5 py-2 text-xs font-medium rounded-md border text-center transition-colors duration-150 whitespace-nowrap truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
                    active
                      ? 'bg-[#F0FDF4] dark:bg-[#14532D]/30 border-[#14532D]/40 dark:border-[#4ADE80]/40 text-[#14532D] dark:text-[#6EE7B7]'
                      : 'bg-white dark:bg-[#1B2028] border-[#E4E7EC] dark:border-[#272E38] text-[#4B5563] dark:text-[#A8B2C1] hover:border-[#D1D5DB] dark:hover:border-[#3A4352] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
                  }`}
                >
                  {win}
                </button>
              );
            })}
          </div>
        </section>

        {/* Focus Categories */}
        <section aria-labelledby="brief-focus-label">
          <div className="flex items-baseline justify-between mb-2">
            <span
              id="brief-focus-label"
              className="text-xs font-semibold text-[#111827] dark:text-[#E5E9F0]"
            >
              Interests
            </span>
            <span className="text-xs font-mono tabular-nums text-[#6B7280] dark:text-[#8490A0]">
              {brief.focuses.length} selected
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {FOCUS_CATEGORIES.map((category) => {
              const active = brief.focuses.includes(category);
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => toggleFocus(category)}
                  aria-pressed={active}
                  className={`px-2.5 py-2 text-xs font-medium rounded-md border text-left transition-colors duration-150 whitespace-nowrap truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
                    active
                      ? 'bg-[#F0FDF4] dark:bg-[#14532D]/30 border-[#14532D]/40 dark:border-[#4ADE80]/40 text-[#14532D] dark:text-[#6EE7B7]'
                      : 'bg-white dark:bg-[#1B2028] border-[#E4E7EC] dark:border-[#272E38] text-[#4B5563] dark:text-[#A8B2C1] hover:border-[#D1D5DB] dark:hover:border-[#3A4352] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </section>

        {/* Practical Preferences */}
        <section aria-labelledby="brief-notes-label">
          <span
            id="brief-notes-label"
            className="block text-xs font-semibold text-[#111827] dark:text-[#E5E9F0] mb-2"
          >
            Practical Notes
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {GROUP_NOTE_OPTIONS.map((note) => {
              const active = brief.notes.includes(note);
              return (
                <button
                  key={note}
                  type="button"
                  onClick={() => toggleNote(note)}
                  aria-pressed={active}
                  className={`px-2.5 py-2 text-xs font-medium rounded-md border text-left transition-colors duration-150 whitespace-nowrap truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
                    active
                      ? 'bg-[#F0FDF4] dark:bg-[#14532D]/30 border-[#14532D]/40 dark:border-[#4ADE80]/40 text-[#14532D] dark:text-[#6EE7B7]'
                      : 'bg-white dark:bg-[#1B2028] border-[#E4E7EC] dark:border-[#272E38] text-[#4B5563] dark:text-[#A8B2C1] hover:border-[#D1D5DB] dark:hover:border-[#3A4352] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
                  }`}
                >
                  {note}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Appearance Theme Switcher Footer */}
      <div className="px-5 py-3.5 border-t border-[#E4E7EC] dark:border-[#252B34] bg-[#FAFAFB] dark:bg-[#11151B]">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-[#111827] dark:text-[#E5E9F0]">
            Appearance
          </span>
          <div
            role="group"
            aria-label="Color theme"
            className="inline-grid grid-cols-2 gap-1 p-1 bg-[#F3F4F6] dark:bg-[#1B2028] rounded-md"
          >
            <button
              type="button"
              onClick={() => onThemeChange('light')}
              aria-pressed={theme === 'light'}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
                theme === 'light'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => onThemeChange('dark')}
              aria-pressed={theme === 'dark'}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
                theme === 'dark'
                  ? 'bg-[#262D37] text-[#F3F5F8] shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dark</span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
