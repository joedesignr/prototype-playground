"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { collapse } from "@/lib/motion";
import { BarcodeLogForm } from "./barcode-log-form";
import { BarcodeScanner } from "./barcode-scanner";
import { EXAMPLES } from "./data";
import { parseMeal } from "./parse";
import type { ParsedItem } from "./types";

type MealInputProps = { onAdd: (items: ParsedItem[]) => void };

export function MealInput({ onAdd }: MealInputProps) {
  const [text, setText] = useState("");
  const parsed = useMemo(() => parseMeal(text), [text]);
  const hasPreview = parsed.items.length > 0 || parsed.unknown.length > 0;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (parsed.items.length === 0) return;
    onAdd(parsed.items);
    setText("");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What did you eat? e.g. 2 eggs and toast"
          aria-label="Meal"
          className="h-11 sm:h-9"
        />
        <BarcodeScanner title="Log by barcode" label="Scan barcode" className="h-11 min-w-11 sm:h-9">
          {(product, close) => (
            <BarcodeLogForm
              product={product}
              onLog={(food, grams) => {
                onAdd([{ food, grams, text: product.name }]);
                close();
              }}
            />
          )}
        </BarcodeScanner>
        <Button type="submit" disabled={parsed.items.length === 0} className="h-11 sm:h-9" aria-label="Log meal">
          <Plus />
          <span className="hidden sm:inline">Log</span>
        </Button>
      </div>
      <AnimatePresence initial={false}>
        {hasPreview ? (
          <motion.div key="preview" {...collapse}>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {parsed.items.map((item, i) => (
                <Badge key={i} variant="secondary">
                  {item.food.name} · {item.grams} g
                </Badge>
              ))}
              {parsed.unknown.map((u, i) => (
                <Badge key={`u${i}`} variant="outline" className="text-muted-foreground line-through">
                  {u}
                </Badge>
              ))}
            </div>
          </motion.div>
        ) : (
          <motion.div key="examples" {...collapse}>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {EXAMPLES.map((ex) => (
                <Button
                  key={ex}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-11 text-muted-foreground sm:h-7"
                  onClick={() => setText(ex)}
                >
                  {ex}
                </Button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}
