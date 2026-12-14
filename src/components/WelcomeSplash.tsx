import { ArrowRight } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect } from 'react';

interface WelcomeSplashProps {
  onComplete: () => void;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
const AUTO_DISMISS_MS = 2200;

export function WelcomeSplash({ onComplete }: WelcomeSplashProps) {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const duration = prefersReducedMotion ? 900 : AUTO_DISMISS_MS;
    const timer = window.setTimeout(onComplete, duration);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onComplete();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onComplete, prefersReducedMotion]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Quarter"
      onClick={onComplete}
      initial={{ opacity: 1 }}
      exit={
        prefersReducedMotion
          ? { opacity: 0, transition: { duration: 0.25 } }
          : {
              opacity: 0,
              y: -14,
              scale: 1.015,
              transition: { duration: 0.65, ease: EASE_OUT_EXPO },
            }
      }
      className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6 py-10 bg-[#F5F6F7] dark:bg-[#0D1014] text-[#111827] dark:text-[#F3F5F8] select-none cursor-pointer overflow-hidden"
    >
      {/* Subtle radial atmosphere using Quarter's forest-green editorial tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(20,83,45,0.06)_0%,transparent_68%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(74,222,128,0.07)_0%,transparent_65%)]"
      />

      <div className="relative z-10 w-full max-w-xl flex flex-col items-center text-center">
        {/* Editorial hairline rule */}
        <motion.div
          aria-hidden="true"
          initial={prefersReducedMotion ? { opacity: 0 } : { scaleX: 0, opacity: 0 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
          className="w-10 h-[1.5px] bg-[#14532D] dark:bg-[#6EE7B7] mb-6 origin-center"
        />

        {/* Quiet unboxed kicker */}
        <motion.p
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1, ease: EASE_OUT_EXPO }}
          className="text-xs sm:text-sm font-medium tracking-[0.06em] text-[#6B7280] dark:text-[#8490A0] mb-3"
        >
          Local Weekend Concierge
        </motion.p>

        {/* Masked display headline reveal */}
        <div className="overflow-hidden pb-1">
          <motion.h1
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 26 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.72, delay: 0.18, ease: EASE_OUT_EXPO }}
            className="font-display text-[clamp(2.25rem,6.5vw,4.25rem)] font-normal tracking-tight leading-[1.08] text-[#111827] dark:text-[#F3F5F8]"
          >
            Welcome to Quarter
          </motion.h1>
        </div>

        {/* Concise editorial subtitle */}
        <motion.p
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.34, ease: EASE_OUT_EXPO }}
          className="mt-4 text-sm sm:text-base text-[#4B5563] dark:text-[#A8B2C1] max-w-md leading-relaxed"
        >
          Neighborhood restaurants, parks, and weekend routes curated around your pace.
        </motion.p>

        {/* Smooth hairline progress indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35, delay: 0.42 }}
          className="mt-9 w-28 sm:w-36 h-[1.5px] bg-[#E4E7EC] dark:bg-[#252B34] overflow-hidden rounded-full"
          aria-hidden="true"
        >
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{
              duration: prefersReducedMotion ? 0.7 : (AUTO_DISMISS_MS - 450) / 1000,
              delay: 0.42,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="w-full h-full bg-[#14532D] dark:bg-[#6EE7B7] origin-left"
          />
        </motion.div>

        {/* Subtle interactive skip / enter affordance */}
        <motion.button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onComplete();
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.55 }}
          className="mt-6 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80] rounded-md"
        >
          <span>Continue</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </motion.button>
      </div>
    </motion.div>
  );
}
