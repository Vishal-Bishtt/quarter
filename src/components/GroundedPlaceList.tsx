import { ArrowUpRight, Check, MessageSquarePlus, Plus } from 'lucide-react';
import type { GroundedPlace } from '../types/concierge.ts';

interface GroundedPlaceListProps {
  places: GroundedPlace[];
  savedPlaceIds: Set<string>;
  onToggleSave: (place: GroundedPlace) => void;
  onAskAboutPlace: (place: GroundedPlace) => void;
}

export function GroundedPlaceList({
  places,
  savedPlaceIds,
  onToggleSave,
  onAskAboutPlace,
}: GroundedPlaceListProps) {
  if (!places || places.length === 0) {
    return null;
  }

  return (
    <div className="mt-5 pt-4 border-t border-[#E8E2D9] dark:border-[#2B2621]">
      <div className="flex items-center justify-between gap-4 mb-3">
        <p className="text-xs text-[#6B655E] dark:text-[#A39B90]">
          <span className="font-medium text-[#1C1917] dark:text-[#F5F2EC]">
            Google Maps sources
          </span>
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums">
            {places.length} {places.length === 1 ? 'place' : 'places'}
          </span>
        </p>
      </div>

      <ul className="divide-y divide-[#EFEAE2] dark:divide-[#2B2621] border-t border-b border-[#EFEAE2] dark:border-[#2B2621]">
        {places.map((place, index) => {
          const isSaved =
            savedPlaceIds.has(place.uri) ||
            (place.placeId ? savedPlaceIds.has(place.placeId) : false);

          return (
            <li key={place.id} className="py-3 flex flex-col gap-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 flex items-baseline gap-2.5 flex-1">
                  <span className="font-mono text-[11px] tabular-nums text-[#6B655E] dark:text-[#A39B90] shrink-0">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <a
                    href={place.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-[#1C1917] dark:text-[#F5F2EC] hover:text-[#9A3412] dark:hover:text-[#FDBA74] transition-colors inline-flex items-center gap-1 group min-w-0"
                  >
                    <span className="break-words sm:truncate">{place.title}</span>
                    <ArrowUpRight
                      className="w-3.5 h-3.5 text-[#6B655E] dark:text-[#A39B90] group-hover:text-[#9A3412] dark:group-hover:text-[#FDBA74] shrink-0 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 pl-6 sm:pl-0">
                  <a
                    href={place.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] sm:min-h-[30px] text-xs font-medium text-[#4B5563] dark:text-[#A8B2C1] hover:text-[#1C1917] dark:hover:text-[#F5F2EC] border border-[#E8E2D9] dark:border-[#322C26] hover:border-[#D6CEC3] dark:hover:border-[#3A4352] bg-white dark:bg-[#241F1B] rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Maps</span>
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </a>

                  <button
                    type="button"
                    onClick={() => onAskAboutPlace(place)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] sm:min-h-[30px] text-xs font-medium text-[#4B5563] dark:text-[#A8B2C1] hover:text-[#1C1917] dark:hover:text-[#F5F2EC] border border-[#E8E2D9] dark:border-[#322C26] hover:border-[#D6CEC3] dark:hover:border-[#3A4352] bg-white dark:bg-[#241F1B] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#9A3412] dark:focus-visible:outline-[#FB923C]"
                  >
                    <MessageSquarePlus className="w-3 h-3" aria-hidden="true" />
                    <span>Ask details</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleSave(place)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] sm:min-h-[30px] text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#9A3412] dark:focus-visible:outline-[#FB923C] ${
                      isSaved
                        ? 'bg-[#FFF3ED] dark:bg-[#9A3412]/30 border-[#9A3412]/40 dark:border-[#FB923C]/40 text-[#9A3412] dark:text-[#FDBA74]'
                        : 'bg-[#9A3412] dark:bg-[#C2410C] border-[#9A3412] dark:border-[#C2410C] text-white hover:bg-[#7C2D12] dark:hover:bg-[#EA580C]'
                    }`}
                  >
                    {isSaved ? (
                      <>
                        <Check className="w-3 h-3" aria-hidden="true" />
                        <span>In Plan</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Add to Plan</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {place.reviewSnippets.length > 0 && (
                <div className="pl-6 space-y-1">
                  {place.reviewSnippets.map((snippet, snippetIdx) => (
                    <p
                      key={`${place.id}-snip-${snippetIdx}`}
                      className="text-xs text-[#4B5563] dark:text-[#A8B2C1] leading-relaxed"
                    >
                      <span className="italic">“{snippet.text}”</span>
                      {snippet.author && (
                        <span className="text-[#6B655E] dark:text-[#A39B90]">
                          {' '}
                          — {snippet.author}
                        </span>
                      )}
                      {snippet.uri && (
                        <>
                          <span
                            className="mx-1.5 text-[#9CA3AF] dark:text-[#647080]"
                            aria-hidden="true"
                          >
                            ·
                          </span>
                          <a
                            href={snippet.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#9A3412] dark:text-[#FDBA74] underline underline-offset-2 hover:text-[#7C2D12] dark:hover:text-[#FED7AA]"
                          >
                            Read review
                          </a>
                        </>
                      )}
                    </p>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
