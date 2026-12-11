"use client";

import { useRef } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from "motion/react";
import { DURATION, EASE_OUT } from "@/lib/motion";

/** How far (px) or how fast (px/s) a release has to be to count as a swipe instead of a nudge. */
const SWIPE_DISTANCE = 90;
const SWIPE_SPEED = 500;
/** Movement before a press stops counting as a tap, so dragging the card never opens the recipe. */
const TAP_SLOP = 6;

type SwipeStackProps = {
  /** Changes when a new card arrives; the new card rises from the stack. */
  cardKey: string;
  label: string;
  onDiscard: () => void;
  children: React.ReactNode;
};

/**
 * One meal slot as an endless stack: drag the top card away in either direction and the next
 * similar dish takes its place. Left and right mean the same thing. Arrow keys do it too.
 */
export function SwipeStack({ cardKey, label, onDiscard, children }: SwipeStackProps) {
  return (
    <div className="relative pb-3">
      <div aria-hidden className="absolute inset-x-4 top-3 bottom-0 rounded-xl border border-border bg-card opacity-50" />
      <div aria-hidden className="absolute inset-x-2 top-1.5 bottom-1.5 rounded-xl border border-border bg-card" />
      <TopCard key={cardKey} label={label} onDiscard={onDiscard}>
        {children}
      </TopCard>
    </div>
  );
}

function TopCard({ label, onDiscard, children }: Omit<SwipeStackProps, "cardKey">) {
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 0, 240], [-8, 0, 8]);
  const opacity = useTransform(x, [-360, -160, 0, 160, 360], [0, 1, 1, 1, 0]);
  const moved = useRef(false);
  const gone = useRef(false);

  function fling(direction: 1 | -1) {
    if (gone.current) return;
    gone.current = true;
    if (reduced) {
      onDiscard();
      return;
    }
    const distance = (typeof window === "undefined" ? 400 : window.innerWidth) + 120;
    animate(x, direction * distance, { duration: DURATION.base, ease: EASE_OUT }).then(onDiscard);
  }

  function release(_: PointerEvent | MouseEvent | TouchEvent, info: PanInfo) {
    const far = Math.abs(info.offset.x) > SWIPE_DISTANCE;
    const fast = Math.abs(info.velocity.x) > SWIPE_SPEED;
    if (far || fast) fling(((fast ? info.velocity.x : info.offset.x) || 1) > 0 ? 1 : -1);
    else animate(x, 0, { duration: DURATION.fast, ease: EASE_OUT });
  }

  return (
    <motion.div
      className="relative touch-pan-y select-none"
      style={{ x, rotate, opacity }}
      initial={reduced ? false : { scale: 0.97, y: 8 }}
      animate={{ scale: 1, y: 0 }}
      transition={{ duration: DURATION.base, ease: EASE_OUT }}
      drag="x"
      dragMomentum={false}
      onPointerDown={() => (moved.current = false)}
      onDrag={(_, info) => {
        if (Math.abs(info.offset.x) > TAP_SLOP) moved.current = true;
      }}
      onDragEnd={release}
      onClickCapture={(e) => {
        if (!moved.current) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onKeyDown={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest("input, textarea, select")) return;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          fling(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
      aria-roledescription="swipeable card"
      aria-keyshortcuts="ArrowLeft ArrowRight"
    >
      {children}
      <button
        type="button"
        onClick={() => fling(1)}
        className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:right-3 focus-visible:bottom-3 focus-visible:z-20 focus-visible:rounded-md focus-visible:bg-secondary focus-visible:px-3 focus-visible:py-2 focus-visible:text-sm"
      >
        Show another {label.toLowerCase()}
      </button>
    </motion.div>
  );
}
