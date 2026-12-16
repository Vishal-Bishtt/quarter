import { ArrowRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { EASE_EXIT, EASE_SMOOTH, gsap, useGSAP } from '../lib/gsap.ts';

interface WelcomeSplashProps {
  onComplete: () => void;
}

const AUTO_DISMISS_MS = 2200;

export function WelcomeSplash({ onComplete }: WelcomeSplashProps) {
  const splashRef = useRef<HTMLDivElement | null>(null);
  const dismissedRef = useRef(false);

  const { contextSafe } = useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        {
          reduceMotion: '(prefers-reduced-motion: reduce)',
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);

          if (reduceMotion) {
            gsap.set(
              '[data-splash-rule], [data-splash-kicker], [data-splash-title], [data-splash-subtitle], [data-splash-progress], [data-splash-skip]',
              { autoAlpha: 1, clearProps: 'transform' }
            );
            gsap.set('[data-splash-bar]', { scaleX: 1 });
            return;
          }

          const tl = gsap.timeline({ defaults: { ease: EASE_SMOOTH } });
          tl.fromTo(
            '[data-splash-rule]',
            { scaleX: 0, autoAlpha: 0 },
            { scaleX: 1, autoAlpha: 1, duration: 0.5 }
          )
            .fromTo(
              '[data-splash-kicker]',
              { y: 10, autoAlpha: 0 },
              { y: 0, autoAlpha: 1, duration: 0.45 },
              '-=0.3'
            )
            .fromTo(
              '[data-splash-title]',
              { yPercent: 100, autoAlpha: 0 },
              { yPercent: 0, autoAlpha: 1, duration: 0.65 },
              '-=0.28'
            )
            .fromTo(
              '[data-splash-subtitle]',
              { y: 12, autoAlpha: 0 },
              { y: 0, autoAlpha: 1, duration: 0.5 },
              '-=0.35'
            )
            .fromTo(
              '[data-splash-progress]',
              { autoAlpha: 0 },
              { autoAlpha: 1, duration: 0.3 },
              '-=0.3'
            )
            .fromTo(
              '[data-splash-bar]',
              { scaleX: 0 },
              { scaleX: 1, duration: (AUTO_DISMISS_MS - 450) / 1000, ease: 'power2.out' },
              '<'
            )
            .fromTo(
              '[data-splash-skip]',
              { y: 6, autoAlpha: 0 },
              { y: 0, autoAlpha: 1, duration: 0.35 },
              '-=1.1'
            );
        }
      );
    },
    { scope: splashRef }
  );

  const dismiss = contextSafe(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || !splashRef.current) {
      onComplete();
      return;
    }

    gsap.to(splashRef.current, {
      y: -18,
      autoAlpha: 0,
      scale: 1.015,
      duration: 0.45,
      ease: EASE_EXIT,
      onComplete,
    });
  });

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const duration = prefersReducedMotion ? 900 : AUTO_DISMISS_MS;
    const timer = window.setTimeout(dismiss, duration);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        dismiss();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dismiss]);

  return (
    <div
      ref={splashRef}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Quarter"
      onClick={dismiss}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6 py-10 bg-background text-foreground select-none cursor-pointer overflow-hidden"
    >
      {/* Subtle radial atmosphere using Quarter's forest-green editorial tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(20,83,45,0.07)_0%,transparent_68%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(74,222,128,0.08)_0%,transparent_65%)]"
      />

      <div className="relative z-10 w-full max-w-xl flex flex-col items-center text-center">
        {/* Editorial hairline rule */}
        <div
          data-splash-rule
          aria-hidden="true"
          className="invisible opacity-0 w-10 h-[1.5px] bg-[#14532D] dark:bg-[#6EE7B7] mb-6 origin-center"
        />

        {/* Quiet unboxed kicker */}
        <p
          data-splash-kicker
          className="invisible opacity-0 text-xs sm:text-sm font-medium tracking-[0.06em] text-muted-foreground mb-3"
        >
          Local Weekend Concierge
        </p>

        {/* Masked display headline reveal */}
        <div className="overflow-hidden pb-1">
          <h1
            data-splash-title
            className="invisible opacity-0 font-display text-[clamp(2.25rem,6.5vw,4.25rem)] font-normal tracking-tight leading-[1.08] text-foreground"
          >
            Welcome to Quarter
          </h1>
        </div>

        {/* Concise editorial subtitle */}
        <p
          data-splash-subtitle
          className="invisible opacity-0 mt-4 text-sm sm:text-base text-[#4B5563] dark:text-[#A8B2C1] max-w-md leading-relaxed"
        >
          Neighborhood restaurants, parks, and weekend routes curated around your pace.
        </p>

        {/* Smooth hairline progress indicator */}
        <div
          data-splash-progress
          className="invisible opacity-0 mt-9 w-28 sm:w-36 h-[1.5px] bg-border overflow-hidden rounded-full"
          aria-hidden="true"
        >
          <div
            data-splash-bar
            className="w-full h-full bg-[#14532D] dark:bg-[#6EE7B7] origin-left scale-x-0"
          />
        </div>

        {/* Subtle interactive skip / enter affordance */}
        <button
          data-splash-skip
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            dismiss();
          }}
          className="invisible opacity-0 mt-6 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring rounded-md"
        >
          <span>Continue</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
