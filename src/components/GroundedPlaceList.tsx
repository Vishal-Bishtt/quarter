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
    <div className="mt-5 pt-4 border-t border-[#E4E7EC] dark:border-[#252B34]">
      <div className="flex items-center justify-between gap-4 mb-3">
        <p className="text-xs text-[#6B7280] dark:text-[#8490A0]">
          <span className="font-medium text-[#111827] dark:text-[#F3F5F8]">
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

      <ul className="divide-y divide-[#ECEEF2] dark:divide-[#232933] border-t border-b border-[#ECEEF2] dark:border-[#232933]">
        {places.map((place, index) => {
          const isSaved =
            savedPlaceIds.has(place.uri) ||
            (place.placeId ? savedPlaceIds.has(place.placeId) : false);

          return (
            <li key={place.id} className="py-3 flex flex-col gap-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 flex items-baseline gap-2.5 flex-1">
                  <span className="font-mono text-[11px] tabular-nums text-[#6B7280] dark:text-[#8490A0] shrink-0">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <a
                    href={place.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-[#111827] dark:text-[#F3F5F8] hover:text-[#14532D] dark:hover:text-[#6EE7B7] transition-colors inline-flex items-center gap-1 group min-w-0"
                  >
                    <span className="break-words sm:truncate">{place.title}</span>
                    <ArrowUpRight
                      className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#8490A0] group-hover:text-[#14532D] dark:group-hover:text-[#6EE7B7] shrink-0 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 pl-6 sm:pl-0">
                  <a
                    href={place.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] sm:min-h-[30px] text-xs font-medium text-[#4B5563] dark:text-[#A8B2C1] hover:text-[#111827] dark:hover:text-[#F3F5F8] border border-[#E4E7EC] dark:border-[#272E38] hover:border-[#D1D5DB] dark:hover:border-[#3A4352] bg-white dark:bg-[#1B2028] rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Maps</span>
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </a>

                  <button
                    type="button"
                    onClick={() => onAskAboutPlace(place)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] sm:min-h-[30px] text-xs font-medium text-[#4B5563] dark:text-[#A8B2C1] hover:text-[#111827] dark:hover:text-[#F3F5F8] border border-[#E4E7EC] dark:border-[#272E38] hover:border-[#D1D5DB] dark:hover:border-[#3A4352] bg-white dark:bg-[#1B2028] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
                  >
                    <MessageSquarePlus className="w-3 h-3" aria-hidden="true" />
                    <span>Ask details</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleSave(place)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] sm:min-h-[30px] text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
                      isSaved
                        ? 'bg-[#F0FDF4] dark:bg-[#14532D]/30 border-[#14532D]/40 dark:border-[#4ADE80]/40 text-[#14532D] dark:text-[#6EE7B7]'
                        : 'bg-[#14532D] dark:bg-[#1E6F43] border-[#14532D] dark:border-[#1E6F43] text-white hover:bg-[#166534] dark:hover:bg-[#23824F]'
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
                        <span className="text-[#6B7280] dark:text-[#8490A0]">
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
                            className="text-[#14532D] dark:text-[#6EE7B7] underline underline-offset-2 hover:text-[#166534] dark:hover:text-[#A7F3D0]"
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
