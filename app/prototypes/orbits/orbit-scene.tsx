"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { DURATION, EASE_OUT } from "@/lib/motion";
import {
  angularVelocity,
  bodyAngles,
  directionSign,
  polar,
  ringRadius,
  trailGhosts,
  viewRadius,
  wrapAngle,
} from "./orbit-math";
import type { OrbitSettings, Ring } from "./types";

type OrbitSceneProps = {
  rings: Ring[];
  settings: OrbitSettings;
};

/**
 * React renders the bodies; a requestAnimationFrame loop only rotates one <g>
 * per ring, so even many bodies cost a handful of attribute writes per frame.
 * Colors come from token classes, so light/dark needs no theme logic here.
 */
export function OrbitScene({ rings, settings }: OrbitSceneProps) {
  const groups = useRef(new Map<string, SVGGElement>());
  const angles = useRef(new Map<string, number>());
  const latest = useRef({ rings, settings });
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    latest.current = { rings, settings };
  }, [rings, settings]);

  useEffect(() => {
    if (reducedMotion) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { rings, settings } = latest.current;
      rings.forEach((ring, index) => {
        const velocity = angularVelocity(index, settings.speed, settings.direction);
        const angle = wrapAngle((angles.current.get(ring.id) ?? 0) + velocity * dt);
        angles.current.set(ring.id, angle);
        groups.current.get(ring.id)?.setAttribute("transform", `rotate(${(angle * 180) / Math.PI})`);
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reducedMotion]);

  const view = viewRadius(rings.length, settings.spacing, settings.size);

  return (
    <motion.svg
      initial={false}
      animate={{ viewBox: `${-view} ${-view} ${view * 2} ${view * 2}` }}
      transition={{ duration: DURATION.slow, ease: EASE_OUT }}
      className="mx-auto aspect-square w-full max-w-md"
      role="img"
      aria-label={`${rings.length} orbits`}
    >
      <circle r={6} className="fill-muted-foreground" />
      <AnimatePresence initial={false}>
        {rings.map((ring, index) => {
          const radius = ringRadius(index, settings.spacing);
          const sign = directionSign(index, settings.direction);
          const ghosts = trailGhosts(settings.trail, settings.size, radius, sign);
          return (
            <motion.g
              key={ring.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DURATION.slow, ease: EASE_OUT }}
            >
              {settings.showPaths && (
                <circle r={radius} className="fill-none stroke-border" strokeWidth={1} />
              )}
              <g
                ref={(el) => {
                  if (el) groups.current.set(ring.id, el);
                  else groups.current.delete(ring.id);
                }}
              >
                {bodyAngles(ring.bodies).map((angle) => {
                  const body = polar(radius, angle);
                  return (
                    <g key={angle}>
                      {ghosts.map((ghost) => {
                        const p = polar(radius, angle + ghost.angle);
                        return (
                          <circle
                            key={ghost.angle}
                            cx={p.x}
                            cy={p.y}
                            r={settings.size * 0.8}
                            opacity={ghost.opacity}
                            className="fill-foreground"
                          />
                        );
                      })}
                      <circle cx={body.x} cy={body.y} r={settings.size} className="fill-foreground" />
                    </g>
                  );
                })}
              </g>
            </motion.g>
          );
        })}
      </AnimatePresence>
    </motion.svg>
  );
}
