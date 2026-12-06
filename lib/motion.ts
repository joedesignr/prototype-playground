/** Shared motion tokens. Smooth deceleration, no overshoot. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const DURATION = { fast: 0.18, base: 0.28, slow: 0.45 } as const;

/**
 * Height open/close for rows the user adds or removes. Use with
 * <AnimatePresence initial={false}> and <motion.div {...collapse}>, and put
 * padding/margins on an inner element so height can reach 0.
 */
export const collapse = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: { duration: DURATION.base, ease: EASE_OUT },
  style: { overflow: "hidden" },
} as const;
