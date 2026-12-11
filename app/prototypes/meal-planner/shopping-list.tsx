"use client";

import { useState } from "react";
import { Check, Copy, ListPlus, Send, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { collapse } from "@/lib/motion";
import { BarcodeScanner, ProductSummary } from "./barcode-scanner";
import { itemKey } from "./pantry";
import { RemindersSetup } from "./reminders-setup";
import { listText, shortcutUrl } from "./shopping";
import type { ScanItem, ShoppingItem } from "./types";

type ShoppingListProps = {
  list: ShoppingItem[];
  /** Ingredients of today's meals that aren't on hand or on the list. */
  missing: ScanItem[];
  remindersReady: boolean;
  onReadyChange: (ready: boolean) => void;
  onAdd: (items: ScanItem[]) => void;
  onRemove: (key: string) => void;
  onGot: (item: ShoppingItem) => void;
  onSent: (keys: string[]) => void;
};

export function ShoppingList({
  list,
  missing,
  remindersReady,
  onReadyChange,
  onAdd,
  onRemove,
  onGot,
  onSent,
}: ShoppingListProps) {
  const [setupOpen, setSetupOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const unsent = list.filter((item) => !item.sent);
  const toSend = unsent.length > 0 ? unsent : list;

  async function copy(items: ShoppingItem[]): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(listText(items));
      return true;
    } catch {
      setNote("Couldn't copy the list. Allow clipboard access and try again.");
      return false;
    }
  }

  async function send(confirmed = remindersReady) {
    setNote(null);
    if (!confirmed) {
      setSetupOpen(true);
      return;
    }
    if (!(await copy(toSend))) return;
    onSent(toSend.map(itemKey));
    window.location.href = shortcutUrl();
  }

  async function copyOnly() {
    setNote(null);
    if (await copy(list)) {
      setNote("Copied. In Reminders, paste into a new item and each line becomes its own reminder.");
    }
  }

  return (
    <section aria-label="Shopping list" className="flex flex-col gap-3">
      <h2 className="font-medium">Shopping list</h2>
      <AnimatePresence initial={false}>
        {missing.length > 0 && (
          <motion.div key="missing" {...collapse}>
            <Button variant="outline" className="h-11 w-full justify-start sm:h-8 sm:w-fit" onClick={() => onAdd(missing)}>
              <ListPlus />
              Add {missing.length} missing from today&apos;s meals
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
      <BarcodeScanner title="Add by barcode" label="Scan a barcode" alwaysLabeled className="h-11 w-fit sm:h-8">
        {(product, close) => {
          const item = { name: product.name, foodId: null };
          const listed = list.some((existing) => itemKey(existing) === itemKey(item));
          return (
            <>
              <ProductSummary product={product} />
              <Button
                className="h-11 sm:h-9 sm:w-fit"
                disabled={listed}
                onClick={() => {
                  onAdd([item]);
                  close();
                }}
              >
                {listed ? "Already on the list" : "Add to shopping list"}
              </Button>
            </>
          );
        }}
      </BarcodeScanner>
      <div className="rounded-xl border border-border bg-card px-3 py-1">
        {list.length === 0 && (
          <p className="px-1 py-3 text-sm text-muted-foreground">
            Nothing to buy. Tap the cart next to a meal ingredient you don&apos;t have, or scan a barcode.
          </p>
        )}
        <AnimatePresence initial={false}>
          {list.map((item) => (
            <motion.div key={itemKey(item)} {...collapse}>
              <div className="flex items-center gap-1 py-0.5 pl-1">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{item.name}</p>
                  {item.sent && <p className="text-xs text-muted-foreground">Sent to Reminders</p>}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0 text-muted-foreground sm:size-8"
                  aria-label={`Got ${item.name}. Move to Ingredients I have`}
                  title="Got it"
                  onClick={() => onGot(item)}
                >
                  <Check />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0 text-muted-foreground sm:size-8"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => onRemove(itemKey(item))}
                >
                  <X />
                </Button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {list.length > 0 && (
          <motion.div key="actions" {...collapse}>
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <Button
                  className="h-11 flex-1 sm:h-8 sm:flex-none"
                  onClick={() => send()}
                  aria-expanded={!remindersReady ? setupOpen : undefined}
                >
                  <Send />
                  {unsent.length > 0 ? `Send ${unsent.length} to Reminders` : "Send all again"}
                </Button>
                <Button variant="outline" className="h-11 sm:h-8" onClick={copyOnly} aria-label="Copy list">
                  <Copy />
                  <span className="hidden sm:inline">Copy list</span>
                </Button>
              </div>
              <Button
                variant="link"
                className="h-11 w-fit px-0 text-xs text-muted-foreground sm:h-6"
                onClick={() => setSetupOpen((open) => !open)}
                aria-expanded={setupOpen}
              >
                {setupOpen ? "Hide shortcut setup" : "Reminders shortcut setup"}
              </Button>
            </div>
          </motion.div>
        )}
        {setupOpen && (
          <motion.div key="setup" {...collapse}>
            <RemindersSetup
              ready={remindersReady}
              onReady={() => {
                onReadyChange(true);
                setSetupOpen(false);
                void send(true);
              }}
            />
          </motion.div>
        )}
        {note && (
          <motion.div key="note" {...collapse}>
            <p className="text-sm text-muted-foreground" role="status">
              {note}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
