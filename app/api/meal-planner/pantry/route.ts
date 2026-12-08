import { NextResponse } from "next/server";
import { MAX_PHOTOS } from "@/app/prototypes/meal-planner/pantry";
import { ingredientList, parseScanOutput } from "@/app/prototypes/meal-planner/scan-output";
import { readAccounts, writeAccounts } from "../ai-account";
import { scanFreeFirst, type Photo } from "../providers";

export const maxDuration = 60;

const MEDIA_TYPES: Photo["mediaType"][] = ["image/jpeg", "image/png", "image/webp"];
type MediaType = Photo["mediaType"];
/** Base64 length cap per photo (~3 MB decoded); the client sends ~1280px JPEGs well under this. */
const MAX_PHOTO_CHARS = 4_000_000;

const SYSTEM = `You look at photos of a home fridge, freezer or pantry, or of a grocery receipt, and list every food and drink item in them.

Rules:
- Be thorough. A full fridge often holds 30 or more items. Scan every shelf, drawer and door, and include condiments, sauces, drinks, spreads, leftovers in clear containers, and anything identifiable by its packaging or label.
- Only list items that are visible or clearly labeled. Never guess what might be behind doors, in opaque unlabeled containers, or out of frame.
- On a receipt, list each food or drink line item. Expand store abbreviations into plain names (ORG BNNA -> bananas, GRK YOG -> greek yogurt). Skip bags, tax, totals, discounts, and non-food goods.
- Map each item to the single closest id from the ingredient list when it is the same ingredient or an obvious substitute a home cook would use (chicken thighs -> chicken, sourdough loaf -> toast, baby spinach -> spinach, any plain yogurt tub labeled Greek -> greek-yogurt). Use an empty string when nothing on the list fits, but still list the item.
- One entry per distinct item. Keep names short and plain, like "eggs", "red bell peppers" or "sriracha".
- Respond with JSON only, no prose: {"items":[{"name":"eggs","foodId":"egg"}]}. Use {"items":[]} if the photos show no food.`;

function readPhotos(body: unknown): Photo[] | string {
  const photos = (body as { photos?: unknown } | null)?.photos;
  if (!Array.isArray(photos) || photos.length === 0) return "Add at least one photo.";
  if (photos.length > MAX_PHOTOS) return `Send at most ${MAX_PHOTOS} photos at a time.`;
  const out: Photo[] = [];
  for (const photo of photos) {
    const { mediaType, data } = (photo ?? {}) as { mediaType?: unknown; data?: unknown };
    if (typeof mediaType !== "string" || !MEDIA_TYPES.includes(mediaType as MediaType)) {
      return "Photos must be JPEG, PNG or WebP.";
    }
    if (typeof data !== "string" || data.length === 0 || data.length > MAX_PHOTO_CHARS) {
      return "A photo was empty or too large.";
    }
    out.push({ mediaType: mediaType as MediaType, data });
  }
  return out;
}

export async function POST(request: Request) {
  try {
    const accounts = await readAccounts(request);
    if (accounts.length === 0) {
      return Response.json({ error: "Connect an AI account to scan photos.", reconnect: true }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Request body must be JSON." }, { status: 400 });
    }
    const photos = readPhotos(body);
    if (typeof photos === "string") return Response.json({ error: photos }, { status: 400 });

    const prompt = `Ingredient list (id: name):\n${ingredientList()}`;
    const run = await scanFreeFirst(accounts, SYSTEM, photos, prompt, parseScanOutput);
    const remaining = accounts.filter((a) => !run.rejected.includes(a.provider));
    const providers = remaining.map((a) => a.provider);
    const response = run.ok
      ? NextResponse.json({ ...run.value, billing: run.billing, providers })
      : NextResponse.json(
          { error: run.error, providers, ...(remaining.length === 0 ? { reconnect: true } : {}) },
          { status: run.status },
        );
    if (run.rejected.length > 0) await writeAccounts(response, remaining);
    return response;
  } catch (error) {
    console.error("meal-planner pantry route error", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}
