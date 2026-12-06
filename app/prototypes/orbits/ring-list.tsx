"use client";

import { Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { collapse } from "@/lib/motion";
import { MAX_RINGS } from "./data";
import { addRing, removeRing, setBodies } from "./rings";
import { RingRow } from "./ring-row";
import type { Ring } from "./types";

type RingListProps = {
  rings: Ring[];
  onChange: (update: (rings: Ring[]) => Ring[]) => void;
};

export function RingList({ rings, onChange }: RingListProps) {
  return (
    <section aria-label="Rings" className="rounded-xl border border-border bg-card px-3 py-2">
      <AnimatePresence initial={false}>
        {rings.map((ring, index) => (
          <motion.div key={ring.id} {...collapse}>
            <RingRow
              ring={ring}
              index={index}
              canRemove={rings.length > 1}
              onBodiesChange={(count) => onChange((current) => setBodies(current, ring.id, count))}
              onRemove={() => onChange((current) => removeRing(current, ring.id))}
            />
          </motion.div>
        ))}
      </AnimatePresence>
      <Button
        variant="ghost"
        className="mt-1 h-11 w-full justify-start px-2 text-muted-foreground sm:h-8"
        disabled={rings.length >= MAX_RINGS}
        onClick={() => onChange((current) => addRing(current, `ring-${crypto.randomUUID()}`))}
      >
        <Plus />
        Add ring
      </Button>
    </section>
  );
}
