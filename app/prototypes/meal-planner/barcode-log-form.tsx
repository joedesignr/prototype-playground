"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductSummary } from "./barcode-scanner";
import { foodNutrients } from "./nutrition";
import type { Food, Product } from "./types";

type BarcodeLogFormProps = { product: Product; onLog: (food: Food, grams: number) => void };

/** How much of a scanned product was eaten: servings when the label gives one, grams otherwise. */
export function BarcodeLogForm({ product, onLog }: BarcodeLogFormProps) {
  const food = product.food;
  const byServing = food?.unit === "serving";
  const [amount, setAmount] = useState(byServing ? "1" : String(food?.serving ?? 100));

  if (!food) {
    return (
      <div className="flex flex-col gap-2">
        <ProductSummary product={product} />
        <p className="text-sm text-muted-foreground">
          This product has no nutrition facts in Open Food Facts yet, so it can&apos;t be logged.
        </p>
      </div>
    );
  }

  const value = Number(amount);
  const grams = Number.isFinite(value) && value > 0 ? Math.round(byServing ? value * food.serving : value) : 0;
  const n = foodNutrients(food, grams);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (grams > 0) onLog(food, grams);
      }}
    >
      <ProductSummary product={product} />
      <div className="flex items-center gap-2">
        <Input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          aria-label={byServing ? "Servings" : "Grams"}
          className="h-11 w-24 tabular-nums sm:h-9"
        />
        <span className="text-sm text-muted-foreground">{byServing ? (value === 1 ? "serving" : "servings") : "g"}</span>
      </div>
      <p className="text-sm text-muted-foreground tabular-nums">
        {grams} g · {Math.round(n.kcal)} kcal · P {Math.round(n.protein)}g · C {Math.round(n.carbs)}g · F {Math.round(n.fat)}g
      </p>
      <Button type="submit" disabled={grams === 0} className="h-11 sm:h-9 sm:w-fit">
        <Plus />
        Log it
      </Button>
    </form>
  );
}
