import {
  Cloud,
  CloudLightning,
  CloudRain,
  LocateFixed,
  Loader2,
  LogOut,
  MapPin,
  MessageSquare,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import {
  FOCUS_CATEGORIES,
  GROUP_NOTE_OPTIONS,
  GROUP_SIZE_OPTIONS,
  NEIGHBORHOOD_PRESETS,
  WEEKEND_WINDOWS,
  budgetAmountToTier,
  budgetTierToDefaultAmount,
  formatBudgetAmount,
  getBudgetVibeLabel,
} from '../data/presets.ts';
import type {
  ChatSessionRecord,
  FocusCategory,
  GroupNoteOption,
  ThemeMode,
  WeekendBrief,
  WeekendWeatherDay,
  WeekendWeatherResponse,
} from '../types/concierge.ts';

interface BriefSidebarProps {
  brief: WeekendBrief;
  onChange: (next: WeekendBrief) => void;
  weather: WeekendWeatherResponse | null;
  theme: ThemeMode;
  onThemeChange: (next: ThemeMode) => void;
  chats: ChatSessionRecord[];
  activeChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onStartNewChat: () => void;
  onSubmitPreferences: () => void;
  isLoading?: boolean;
  userLabel: string;
  userEmail: string;
  onSignOut: () => void;
  highlighted?: boolean;
}

function WeatherIcon({ icon }: { icon: WeekendWeatherDay['icon'] }) {
  switch (icon) {
    case 'sun':
      return <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />;
    case 'rain':
      return <CloudRain className="w-3.5 h-3.5 text-sky-500 shrink-0" aria-hidden="true" />;
    case 'storm':
      return <CloudLightning className="w-3.5 h-3.5 text-indigo-500 shrink-0" aria-hidden="true" />;
    default:
      return <Cloud className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#8490A0] shrink-0" aria-hidden="true" />;
  }
}

export function BriefSidebar({
  brief,
  onChange,
  weather,
  theme,
  onThemeChange,
  chats,
  activeChatId,
  onSelectChat,
  onDeleteChat,
  onStartNewChat,
  onSubmitPreferences,
  isLoading,
  userLabel,
  userEmail,
  onSignOut,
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
      async (position) => {
        const coarseLat = Number(position.coords.latitude.toFixed(2));
        const coarseLng = Number(position.coords.longitude.toFixed(2));

        try {
          const res = await fetch(
            `/api/maps/reverse-geocode?lat=${coarseLat}&lng=${coarseLng}`
          );
          if (res.ok) {
            const data = (await res.json()) as {
              postalCode?: string | null;
              label?: string;
              coordinates?: { latitude: number; longitude: number };
            };
            onChange({
              ...brief,
              neighborhood: data.label || `Near ${coarseLat.toFixed(2)}, ${coarseLng.toFixed(2)}`,
              coordinates: data.coordinates || { latitude: coarseLat, longitude: coarseLng },
              locationSource: 'gps',
            });
            setGeoMessage(
              data.postalCode
                ? `Using postal code ${data.postalCode} area for nearby recommendations.`
                : 'Using your approximate postal area for nearby recommendations.'
            );
            setLocating(false);
            return;
          }
        } catch {
          // Fall back to coarse 2-decimal coordinates
        }

        onChange({
          ...brief,
          neighborhood: `Near ${coarseLat.toFixed(2)}, ${coarseLng.toFixed(2)}`,
          coordinates: { latitude: coarseLat, longitude: coarseLng },
          locationSource: 'gps',
        });
        setLocating(false);
        setGeoMessage('Using your approximate postal area for nearby recommendations.');
      },
      () => {
        setLocating(false);
        setGeoMessage('Location permission denied. Enter any neighborhood or city name instead.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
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

  const activeBudgetAmount =
    typeof brief.budgetAmount === 'number'
      ? brief.budgetAmount
      : budgetTierToDefaultAmount(brief.budget);

  return (
    <aside
      aria-label="Weekend preferences"
      className={`h-full min-h-0 w-full flex flex-col bg-white dark:bg-[#14181E] lg:border-r border-[#E4E7EC] dark:border-[#252B34] transition-colors duration-200 ${
        highlighted ? 'lg:ring-1 lg:ring-inset lg:ring-[#14532D]/30 dark:lg:ring-[#4ADE80]/30' : ''
      }`}
    >
      <div className="shrink-0 px-4 sm:px-6 lg:px-5 py-3.5 sm:py-4 border-b border-[#E4E7EC] dark:border-[#252B34]">
        <div className="max-w-2xl mx-auto w-full lg:max-w-none">
          <h2 className="font-display text-lg font-medium text-[#111827] dark:text-[#F3F5F8]">
            Weekend Brief
          </h2>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#8490A0] leading-relaxed">
            Every recommendation adapts to your neighborhood, group, and budget in real time.
          </p>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto editorial-scroll px-4 sm:px-6 lg:px-5 py-4 sm:py-5">
        <div className="max-w-2xl mx-auto w-full lg:max-w-none space-y-6">
          {/* Recent Chats (Last 5 stored in Supabase) */}
          <section aria-labelledby="recent-chats-heading">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-baseline gap-2 min-w-0">
                <span
                  id="recent-chats-heading"
                  className="text-xs font-semibold text-[#111827] dark:text-[#E5E9F0]"
                >
                  Recent Chats
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#8490A0]">
                  {chats.length}/5
                </span>
              </div>
              <button
                type="button"
                onClick={onStartNewChat}
                aria-label="Start a new chat"
                title="Start a new chat"
                className="inline-flex items-center gap-1 py-0.5 px-1.5 text-xs font-medium text-[#14532D] dark:text-[#6EE7B7] hover:text-[#166534] dark:hover:text-[#A7F3D0] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New</span>
              </button>
            </div>

            {chats.length === 0 ? (
              <p className="text-xs text-[#6B7280] dark:text-[#8490A0] leading-relaxed py-1">
                Your last 5 conversations appear here automatically.
              </p>
            ) : (
              <ul className="space-y-1">
                {chats.map((chat) => {
                  const isActive = chat.id === activeChatId;
                  return (
                    <li
                      key={chat.id}
                      className={`group flex items-center gap-1 rounded-md border transition-colors ${
                        isActive
                          ? 'bg-[#F0FDF4] dark:bg-[#14532D]/30 border-[#14532D]/35 dark:border-[#4ADE80]/35'
                          : 'bg-white dark:bg-[#1B2028] border-[#E4E7EC] dark:border-[#272E38] hover:border-[#D1D5DB] dark:hover:border-[#3A4352]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectChat(chat.id)}
                        className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] rounded-md"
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
                        title="Delete chat"
                        className="p-1.5 mr-1 text-[#9CA3AF] dark:text-[#647080] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] rounded transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <hr className="border-[#E4E7EC] dark:border-[#252B34]" />

          {/* Neighborhood & Geolocation */}
          <section aria-labelledby="brief-neighborhood-label">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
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
                className="inline-flex items-center gap-1 py-1 text-xs font-medium text-[#14532D] dark:text-[#6EE7B7] hover:text-[#166534] dark:hover:text-[#A7F3D0] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] rounded-sm"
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
                className="w-full pl-9 pr-3 py-2.5 text-base sm:text-sm text-[#111827] dark:text-[#F3F5F8] placeholder:text-[#9CA3AF] dark:placeholder:text-[#647080] bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#D1D5DB] dark:border-[#2C333E] rounded-md focus:bg-white dark:focus:bg-[#1E242D] focus:border-[#14532D] dark:focus:border-[#4ADE80] focus:outline-none transition-colors"
              />
            </div>

            {geoMessage && (
              <p className="mt-1.5 text-xs text-[#4B5563] dark:text-[#A8B2C1] leading-snug">
                {geoMessage}
              </p>
            )}

            {brief.coordinates && (
              <p className="mt-1.5 text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#8490A0]">
                {brief.locationSource === 'gps' ? 'Postal area' : 'Area coordinates'} ·{' '}
                {brief.locationSource === 'gps'
                  ? `${brief.coordinates.latitude.toFixed(2)}, ${brief.coordinates.longitude.toFixed(2)}`
                  : `${brief.coordinates.latitude.toFixed(4)}, ${brief.coordinates.longitude.toFixed(4)}`}
              </p>
            )}

            <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-2">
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
                    className={`py-0.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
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

            {weather && weather.days.length > 0 && (
              <div className="mt-3 p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#E4E7EC] dark:border-[#272E38] space-y-2">
                <div className="flex items-center justify-between text-[11px] font-medium text-[#6B7280] dark:text-[#8490A0]">
                  <span>Weekend forecast</span>
                  <span>Adapted in chat</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {weather.days.map((day) => (
                    <div
                      key={day.label}
                      className="rounded-md bg-white dark:bg-[#14181E] border border-[#ECEEF2] dark:border-[#232933] px-2.5 py-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-[#111827] dark:text-[#F3F5F8]">
                          {day.label.slice(0, 3)}
                        </span>
                        <WeatherIcon icon={day.icon} />
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#111827] dark:text-[#E5E9F0]">
                        {day.tempMaxC}° <span className="text-[#6B7280] dark:text-[#8490A0]">/ {day.tempMinC}°</span>
                      </div>
                      <div className="text-[10px] text-[#6B7280] dark:text-[#8490A0] truncate">
                        {day.condition}
                        {day.rainChance >= 30 ? ` · ${day.rainChance}%` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <hr className="border-[#E4E7EC] dark:border-[#252B34]" />

          {/* Group Size & Budget (2-col side by side on tablet, stacked on phone & docked rail) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-6">
            {/* Group Size */}
            <section aria-labelledby="brief-group-label">
              <div className="flex items-baseline justify-between gap-2 mb-2">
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
                      className={`py-2.5 lg:py-2 px-1 sm:px-2 text-[11px] sm:text-xs font-medium rounded transition-colors duration-150 whitespace-nowrap truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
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

            {/* Budget Slider (Indian Rupees per person) */}
            <section aria-labelledby="brief-budget-label">
              <div className="flex items-baseline justify-between gap-2 mb-2.5">
                <label
                  id="brief-budget-label"
                  htmlFor="budget-slider"
                  className="text-xs font-semibold text-[#111827] dark:text-[#E5E9F0]"
                >
                  Budget
                </label>
                <span className="text-xs font-mono tabular-nums text-[#14532D] dark:text-[#6EE7B7] font-medium truncate">
                  {formatBudgetAmount(activeBudgetAmount)} · {getBudgetVibeLabel(activeBudgetAmount)}
                </span>
              </div>
              <div className="px-0.5">
                <input
                  id="budget-slider"
                  type="range"
                  min={300}
                  max={5000}
                  step={100}
                  value={activeBudgetAmount}
                  onChange={(e) => {
                    const nextAmount = Number(e.target.value);
                    onChange({
                      ...brief,
                      budgetAmount: nextAmount,
                      budget: budgetAmountToTier(nextAmount),
                    });
                  }}
                  aria-valuetext={`${formatBudgetAmount(activeBudgetAmount)} (${getBudgetVibeLabel(activeBudgetAmount)})`}
                  className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-[#E4E7EC] dark:bg-[#252B34] accent-[#14532D] dark:accent-[#6EE7B7]"
                />
                <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono tabular-nums text-[#6B7280] dark:text-[#8490A0]">
                  <span>₹300</span>
                  <span>₹1.5k</span>
                  <span>₹3k</span>
                  <span>₹5k+</span>
                </div>
              </div>
            </section>
          </div>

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
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5"
            >
              {WEEKEND_WINDOWS.map((win) => {
                const active = brief.window === win;
                return (
                  <button
                    key={win}
                    type="button"
                    onClick={() => onChange({ ...brief, window: win })}
                    aria-pressed={active}
                    className={`px-2.5 py-2.5 lg:py-2 text-xs font-medium rounded-md border text-center transition-colors duration-150 whitespace-nowrap truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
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
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5">
              {FOCUS_CATEGORIES.map((category) => {
                const active = brief.focuses.includes(category);
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => toggleFocus(category)}
                    aria-pressed={active}
                    className={`px-2.5 py-2.5 lg:py-2 text-xs font-medium rounded-md border text-left transition-colors duration-150 whitespace-nowrap truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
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
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5">
              {GROUP_NOTE_OPTIONS.map((note) => {
                const active = brief.notes.includes(note);
                return (
                  <button
                    key={note}
                    type="button"
                    onClick={() => toggleNote(note)}
                    aria-pressed={active}
                    className={`px-2.5 py-2.5 lg:py-2 text-xs font-medium rounded-md border text-left transition-colors duration-150 whitespace-nowrap truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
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

          <button
            type="button"
            disabled={isLoading}
            onClick={onSubmitPreferences}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[42px] text-xs font-medium text-white bg-[#14532D] hover:bg-[#166534] dark:bg-[#1E6F43] dark:hover:bg-[#23824F] disabled:opacity-55 rounded-lg shadow-xs transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
          >
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isLoading ? 'Planning…' : 'Apply preferences & ask Quarter'}</span>
          </button>
        </div>
      </div>

      {/* Account & Appearance Footer */}
      <div className="shrink-0 px-4 sm:px-6 lg:px-5 py-3 sm:py-3.5 border-t border-[#E4E7EC] dark:border-[#252B34] bg-[#FAFAFB] dark:bg-[#11151B] space-y-3">
        <div className="max-w-2xl mx-auto w-full lg:max-w-none flex items-center justify-between gap-2 pb-2.5 border-b border-[#ECEEF2] dark:border-[#232933]">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#111827] dark:text-[#F3F5F8] truncate">
              {userLabel}
            </p>
            {userEmail && (
              <p className="text-[11px] text-[#6B7280] dark:text-[#8490A0] truncate">
                {userEmail}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] lg:min-h-[30px] text-xs font-medium text-[#4B5563] dark:text-[#A8B2C1] hover:text-[#111827] dark:hover:text-[#F3F5F8] bg-white dark:bg-[#1B2028] hover:bg-[#F3F4F6] dark:hover:bg-[#232933] border border-[#E4E7EC] dark:border-[#272E38] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>

        <div className="max-w-2xl mx-auto w-full lg:max-w-none flex items-center justify-between gap-3">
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
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[34px] lg:min-h-[30px] text-xs font-medium rounded transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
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
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[34px] lg:min-h-[30px] text-xs font-medium rounded transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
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
