import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { EASE_SMOOTH, gsap, useGSAP } from '../lib/gsap.ts';
import type { GroqModelOption } from '../types/concierge.ts';

interface ModelPickerProps {
  models: GroqModelOption[];
  selectedModel: string;
  onSelect: (modelId: string) => void;
  disabled?: boolean;
}

export function ModelPicker({
  models,
  selectedModel,
  onSelect,
  disabled,
}: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      if (!open || !menuRef.current) return;
      if (
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      gsap.fromTo(
        menuRef.current,
        { opacity: 0, y: 6, scale: 0.97 },
        { opacity: 1, y: 0, scale: 1, duration: 0.16, ease: EASE_SMOOTH }
      );
    },
    { scope: containerRef, dependencies: [open] }
  );

  const activeOption =
    models.find((m) => m.id === selectedModel) ??
    models[0] ?? { id: selectedModel, label: selectedModel };

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setFocusedIndex((prev) => (prev + 1) % models.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setFocusedIndex((prev) => (prev - 1 + models.length) % models.length);
      } else if (event.key === 'Enter' && models[focusedIndex]) {
        event.preventDefault();
        onSelect(models[focusedIndex].id);
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, models, focusedIndex, onSelect]);

  const toggleOpen = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const idx = models.findIndex((m) => m.id === selectedModel);
        setFocusedIndex(idx >= 0 ? idx : 0);
      }
      return next;
    });
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center max-w-full">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={toggleOpen}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Select Groq model, currently ${activeOption.label}`}
        className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 min-h-[36px] sm:min-h-[32px] text-xs font-medium rounded-lg border transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] ${
          open
            ? 'bg-white dark:bg-[#1E252E] border-[#14532D] dark:border-[#4ADE80]/60 text-[#121614] dark:text-[#F2F5F7]'
            : 'bg-[#F6F7F5] dark:bg-[#1A2027] border-[#E2E5E0] dark:border-[#28303B] text-[#121614] dark:text-[#E5E9F0] hover:border-[#CBD2DC] dark:hover:border-[#3A4352] hover:bg-white dark:hover:bg-[#1E252E]'
        }`}
      >
        <span className="max-w-[140px] sm:max-w-[175px] truncate">{activeOption.label}</span>
        <span
          className={`inline-flex items-center text-[#5E6661] dark:text-[#8A94A3] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </span>
      </button>

      {open && (
        <div
          ref={menuRef}
          role="listbox"
          aria-label="Available Groq models"
          style={{ transformOrigin: 'bottom right' }}
          className="absolute right-0 bottom-full mb-2 z-40 w-[min(276px,calc(100vw-1.75rem))] bg-white dark:bg-[#161B22] border border-[#E2E5E0] dark:border-[#2B3440] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.48)] overflow-hidden"
        >
            <div className="px-3 py-2 border-b border-[#EAECE8] dark:border-[#222932] flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#5E6661] dark:text-[#8A94A3]">
                Groq Model
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#5E6661] dark:text-[#8A94A3]">
                {models.length}
              </span>
            </div>

            <div className="max-h-[min(252px,45dvh)] overflow-y-auto editorial-scroll p-1.5 space-y-0.5">
              {models.map((option, idx) => {
                const isSelected = option.id === selectedModel;
                const isHighlighted = idx === focusedIndex;

                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setFocusedIndex(idx)}
                    onClick={() => {
                      onSelect(option.id);
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={`w-full text-left px-2.5 py-2.5 sm:py-2 rounded-lg flex items-center justify-between gap-2.5 transition-colors duration-120 cursor-pointer ${
                      isSelected
                        ? 'bg-[#EAF5EE] dark:bg-[#14532D]/30 text-[#14532D] dark:text-[#6EE7B7]'
                        : isHighlighted
                          ? 'bg-[#ECEEEB] dark:bg-[#212832] text-[#121614] dark:text-[#F2F5F7]'
                          : 'text-[#1F2937] dark:text-[#D4DCE7] hover:bg-[#ECEEEB] dark:hover:bg-[#212832]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">
                        {option.label}
                      </div>
                      <div className="text-[10px] font-mono text-[#5E6661] dark:text-[#8A94A3] truncate mt-0.5">
                        {option.id}
                      </div>
                    </div>
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0 text-[#14532D] dark:text-[#6EE7B7]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
        </div>
      )}
    </div>
  );
}
