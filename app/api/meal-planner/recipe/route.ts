import { NextResponse } from "next/server";
import { recipeDetails } from "@/app/prototypes/meal-planner/recipe-details";
import { parseSteps } from "@/app/prototypes/meal-planner/recipe-steps";
import { DISH_BY_ID } from "@/app/prototypes/meal-planner/recipes";
import { readAccounts, writeAccounts } from "../ai-account";
import { scanFreeFirst } from "../providers";

export const maxDuration = 60;

const SYSTEM = `You write clear home-cooking instructions for one dish, given its exact ingredient list from the USDA food database.

Rules:
- Use only the listed ingredients, plus water. Never add ingredients.
- Ingredients described as already cooked ("Rice, white, cooked", "Chicken, roasted") must be cooked first: put that in prep in one short step.
- Never repeat quantities; the reader sees them next to the ingredient list and may scale the recipe. Refer to ingredients by plain name.
- prep: washing, chopping, measuring, preheating. cook: the cooking itself in order, with heat level, oven temperature in °F and °C, times, and how to tell it's done. For dishes with no cooking (a yogurt bowl, a salad, a sandwich), put the assembly in cook and set cookMinutes to 0.
- At most 8 steps in each list. One action per step, plain short sentences, no numbering.
- tips: at most 2, only if useful (storage, a common substitution, a doneness check).
- prepMinutes and cookMinutes are realistic whole numbers for the batch.
- Respond with JSON only, no prose: {"prepMinutes":10,"cookMinutes":25,"prep":["..."],"cook":["..."],"tips":["..."]}`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    prepMinutes: { type: "integer" },
    cookMinutes: { type: "integer" },
    prep: { type: "array", items: { type: "string" } },
    cook: { type: "array", items: { type: "string" } },
    tips: { type: "array", items: { type: "string" } },
  },
  required: ["prepMinutes", "cookMinutes", "prep", "cook", "tips"],
};

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Request body must be JSON." }, { status: 400 });
    }
    const code = (body as { id?: unknown } | null)?.id;
    const dish = typeof code === "string" && /^\d{1,10}$/.test(code) ? DISH_BY_ID.get(`dish-${code}`) : undefined;
    const details = dish && recipeDetails(code as string, dish.food.serving);
    if (!dish || !details) return Response.json({ error: "Unknown recipe." }, { status: 400 });

    const accounts = await readAccounts(request);
    if (accounts.length === 0) {
      return Response.json({ error: "Connect an AI account to write the steps.", reconnect: true }, { status: 401 });
    }

    const servings = Math.max(1, Math.round(details.yieldGrams / dish.food.serving));
    const prompt = [
      `Dish: ${dish.name}`,
      `Makes about ${details.yieldGrams} g, roughly ${servings} serving${servings === 1 ? "" : "s"}.`,
      "Ingredients (USDA description):",
      ...details.ingredients.map((i) => `- ${i.description}${i.measure ? ` (${i.measure})` : ` (${Math.round(i.batchGrams)} g)`}`),
    ].join("\n");

    const run = await scanFreeFirst(accounts, SYSTEM, [], prompt, parseSteps, {
      schema: SCHEMA,
      unreadable: "The steps came back unreadable. Try again.",
    });
    const remaining = accounts.filter((a) => !run.rejected.includes(a.provider));
    const providers = remaining.map((a) => a.provider);
    const response = run.ok
      ? NextResponse.json({ steps: run.value, billing: run.billing, providers })
      : NextResponse.json(
          { error: run.error, providers, ...(remaining.length === 0 ? { reconnect: true } : {}) },
          { status: run.status },
        );
    if (run.rejected.length > 0) await writeAccounts(response, remaining);
    return response;
  } catch (error) {
    console.error("meal-planner recipe route error", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}
