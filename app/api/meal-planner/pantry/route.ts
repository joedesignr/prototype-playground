import Anthropic from "@anthropic-ai/sdk";
import { MAX_PHOTOS } from "@/app/prototypes/meal-planner/pantry";
import { ingredientList, parseScanOutput } from "@/app/prototypes/meal-planner/scan-output";

export const maxDuration = 60;

const MODEL = "claude-sonnet-5-5";
const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type MediaType = (typeof MEDIA_TYPES)[number];
/** Base64 length cap per photo (~3 MB decoded); the client sends ~1280px JPEGs well under this. */
const MAX_PHOTO_CHARS = 4_000_000;

const SYSTEM = `You look at photos of a home fridge, freezer or pantry and list the food ingredients you can actually see.

Rules:
- Only list items that are visible or clearly labeled. Never guess what might be behind doors, in opaque containers, or out of frame.
- Map each item to the single closest id from the ingredient list when it is the same ingredient or an obvious substitute a home cook would use (chicken thighs -> chicken, sourdough loaf -> toast, baby spinach -> spinach, any plain yogurt tub labeled Greek -> greek-yogurt). Use null when nothing on the list fits.
- One entry per distinct ingredient. Keep names short and plain, like "eggs" or "red bell peppers".
- Respond with JSON only, no prose: {"items":[{"name":"eggs","foodId":"egg"}]}. Use {"items":[]} if the photos show no food.`;

type PhotoInput = { mediaType: MediaType; data: string };

function readPhotos(body: unknown): PhotoInput[] | string {
  const photos = (body as { photos?: unknown } | null)?.photos;
  if (!Array.isArray(photos) || photos.length === 0) return "Add at least one photo.";
  if (photos.length > MAX_PHOTOS) return `Send at most ${MAX_PHOTOS} photos at a time.`;
  const out: PhotoInput[] = [];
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
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return Response.json({ error: "Photo scanning isn't set up yet (ANTHROPIC_API_KEY is missing)." }, { status: 503 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Request body must be JSON." }, { status: 400 });
    }
    const photos = readPhotos(body);
    if (typeof photos === "string") return Response.json({ error: photos }, { status: 400 });

    const client = new Anthropic({ apiKey });
    let text: string;
    try {
      const message = await client.messages.create({
        model: MODEL,
        max_tokens: 2000,
        system: SYSTEM,
        messages: [
          {
            role: "user",
            content: [
              ...photos.map((photo) => ({
                type: "image" as const,
                source: { type: "base64" as const, media_type: photo.mediaType, data: photo.data },
              })),
              { type: "text" as const, text: `Ingredient list (id: name):\n${ingredientList()}` },
            ],
          },
        ],
      });
      text = message.content.map((block) => (block.type === "text" ? block.text : "")).join("");
    } catch (error) {
      const status = error instanceof Anthropic.APIError ? error.status : undefined;
      console.error("meal-planner pantry scan failed", status, error instanceof Error ? error.message : error);
      return Response.json({ error: "Couldn't read the photos. Try again." }, { status: 502 });
    }

    const result = parseScanOutput(text);
    if (!result) return Response.json({ error: "Couldn't read the photos. Try again." }, { status: 502 });
    return Response.json(result);
  } catch (error) {
    console.error("meal-planner pantry route error", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}
