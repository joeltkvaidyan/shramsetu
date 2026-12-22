import type { Transition, Variants } from "framer-motion";

/**
 * Shared motion tokens. Every transition is between 150ms and 300ms and uses
 * the same quick-out easing, so the interface feels fast and consistent.
 */
export const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const DURATION = {
  fast: 0.15,
  base: 0.22,
  slow: 0.3,
} as const;

const easeTransition: Transition = { duration: DURATION.base, ease: EASE };

/** Subtle fade-and-rise used for cards and panels on mount. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: easeTransition },
};

/** Parent wrapper: children rise in order, 40ms apart. */
export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.04, delayChildren: 0.04 } },
};

/** Tactile hover lift for interactive cards. */
export const hoverLift = {
  whileHover: { y: -2 },
  whileTap: { scale: 0.98 },
  transition: easeTransition,
} as const;

/** Tactile press feedback for buttons. */
export const press = {
  whileTap: { scale: 0.98 },
  transition: { duration: DURATION.fast, ease: EASE },
} as const;

/** Slide-over panel: slides in from the right edge. */
export const slideOverPanel: Variants = {
  hidden: { x: "100%" },
  show: { x: 0, transition: { duration: DURATION.slow, ease: EASE } },
  exit: { x: "100%", transition: { duration: DURATION.base, ease: EASE } },
};

export const overlay: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: DURATION.fast, ease: EASE } },
  exit: { opacity: 0, transition: { duration: DURATION.fast, ease: EASE } },
};
