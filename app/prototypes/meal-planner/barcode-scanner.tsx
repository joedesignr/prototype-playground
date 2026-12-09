"use client";

import { useEffect, useRef, useState } from "react";
import { ScanBarcode, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { BarcodeCamera } from "./barcode-camera";
import { cleanBarcode } from "./barcode";
import { lookupProduct } from "./products";
import type { Product } from "./types";

type Phase =
  | { kind: "scan" }
  | { kind: "looking"; code: string }
  | { kind: "found"; product: Product }
  | { kind: "missing"; code: string }
  | { kind: "offline"; code: string };

type BarcodeScannerProps = {
  title: string;
  /** Text next to the icon from `sm:` up (always the accessible name). */
  label: string;
  /** Show the text label on phones too, not just from `sm:` up. */
  alwaysLabeled?: boolean;
  className?: string;
  /** What to do with the product, e.g. a Log button. Call `close` when done. */
  children: (product: Product, close: () => void) => React.ReactNode;
};

export function BarcodeScanner({ title, label, alwaysLabeled, className, children }: BarcodeScannerProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className={className} aria-label={label}>
          <ScanBarcode />
          <span className={alwaysLabeled ? undefined : "hidden sm:inline"}>{label}</span>
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="gap-3 sm:max-w-md">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle>{title}</DialogTitle>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" className="-mr-2 size-11 text-muted-foreground sm:size-8" aria-label="Close">
              <X />
            </Button>
          </DialogClose>
        </div>
        <DialogDescription className="sr-only">Point the camera at a barcode, or type its number.</DialogDescription>
        {open && <ScannerBody close={() => setOpen(false)}>{children}</ScannerBody>}
      </DialogContent>
    </Dialog>
  );
}

function ScannerBody({ close, children }: { close: () => void; children: BarcodeScannerProps["children"] }) {
  const [phase, setPhase] = useState<Phase>({ kind: "scan" });
  const [typed, setTyped] = useState("");
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  async function look(code: string) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setPhase({ kind: "looking", code });
    try {
      const result = await lookupProduct(code, controller.signal);
      setPhase(result.status === "found" ? { kind: "found", product: result.product } : { kind: result.status, code });
    } catch {
      // Aborted: the sheet closed or another lookup started.
    }
  }

  const typedCode = cleanBarcode(typed);

  if (phase.kind === "found") {
    return (
      <div className="flex flex-col gap-3">
        {children(phase.product, close)}
        <Button variant="ghost" className="h-11 w-fit text-muted-foreground sm:h-8" onClick={() => setPhase({ kind: "scan" })}>
          Scan another
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {phase.kind === "scan" ? (
        <BarcodeCamera onCode={look} />
      ) : (
        <div className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-lg bg-muted px-4 py-6 text-center text-sm">
          {phase.kind === "looking" && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Spinner /> Looking up {phase.code}…
            </p>
          )}
          {phase.kind === "missing" && <p>{phase.code} isn&apos;t in Open Food Facts yet.</p>}
          {phase.kind === "offline" && <p>Couldn&apos;t reach Open Food Facts. Check your connection.</p>}
          {phase.kind !== "looking" && (
            <div className="flex gap-2">
              {phase.kind === "offline" && (
                <Button variant="outline" className="h-11 sm:h-8" onClick={() => look(phase.code)}>
                  Try again
                </Button>
              )}
              <Button variant="outline" className="h-11 sm:h-8" onClick={() => setPhase({ kind: "scan" })}>
                Scan again
              </Button>
            </div>
          )}
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (typedCode) void look(typedCode);
        }}
      >
        <Input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          inputMode="numeric"
          autoComplete="off"
          placeholder="Or type the barcode number"
          aria-label="Barcode number"
          className="h-11 sm:h-9"
        />
        <Button type="submit" variant="secondary" disabled={!typedCode} className="h-11 sm:h-9">
          Look up
        </Button>
      </form>
    </div>
  );
}

/** Name, brand and calories per serving, shared by every place that scans. */
export function ProductSummary({ product }: { product: Product }) {
  const food = product.food;
  return (
    <div className="flex flex-col gap-0.5">
      <p className="font-medium">{product.name}</p>
      <p className="text-xs text-muted-foreground">
        {[
          product.brand,
          food && `${Math.round(((food.per100.kcal ?? 0) * food.serving) / 100)} kcal per ${food.unit === "serving" ? `serving (${food.serving} g)` : "100 g"}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </div>
  );
}
