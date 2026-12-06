import fs from "node:fs";
import path from "node:path";

export type PrototypeMetadata = {
  title: string;
  description: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  hidden?: boolean;
  public?: boolean;
};

export type ThemeName = "light" | "dark";

export type Prototype = Required<PrototypeMetadata> & {
  slug: string;
  thumbnails: Record<ThemeName, string | null>;
};

const ROOT = process.cwd();
export const PROTOTYPES_DIR = path.join(ROOT, "app", "prototypes");
export const THUMBNAILS_DIR = path.join(ROOT, "public", "thumbnails");
export const SHARE_DIR = path.join(ROOT, "public", "share");

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function thumbnailFile(slug: string, theme: ThemeName) {
  return `${slug}-${theme}.jpg`;
}

function thumbnailUrl(slug: string, theme: ThemeName) {
  const file = thumbnailFile(slug, theme);
  return fs.existsSync(path.join(THUMBNAILS_DIR, file))
    ? `/thumbnails/${file}`
    : null;
}

export function getPrototypeSlugs(): string[] {
  if (!fs.existsSync(PROTOTYPES_DIR)) return [];
  return fs
    .readdirSync(PROTOTYPES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && SLUG_PATTERN.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

function fail(slug: string, message: string): never {
  throw new Error(`app/prototypes/${slug}/metadata.json: ${message}`);
}

function parseMetadata(slug: string, raw: unknown): Required<PrototypeMetadata> {
  if (!raw || typeof raw !== "object") fail(slug, "must be a JSON object");
  const data = raw as Record<string, unknown>;
  for (const key of ["title", "description", "createdAt", "updatedAt"]) {
    if (typeof data[key] !== "string" || !data[key]) {
      fail(slug, `"${key}" must be a non-empty string`);
    }
  }
  if (!Array.isArray(data.tags) || data.tags.some((t) => typeof t !== "string")) {
    fail(slug, `"tags" must be an array of strings`);
  }
  if (Number.isNaN(Date.parse(data.updatedAt as string))) {
    fail(slug, `"updatedAt" must be an ISO timestamp`);
  }
  return {
    title: data.title as string,
    description: data.description as string,
    tags: data.tags as string[],
    createdAt: data.createdAt as string,
    updatedAt: data.updatedAt as string,
    hidden: data.hidden === true,
    public: data.public === true,
  };
}

export function getPrototype(slug: string): Prototype | null {
  if (!SLUG_PATTERN.test(slug)) return null;
  const dir = path.join(PROTOTYPES_DIR, slug);
  const metadataPath = path.join(dir, "metadata.json");
  if (!fs.existsSync(metadataPath)) {
    if (fs.existsSync(dir)) fail(slug, "file is missing");
    return null;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(metadataPath, "utf8"));
  } catch (error) {
    fail(slug, `invalid JSON (${(error as Error).message})`);
  }
  return {
    slug,
    ...parseMetadata(slug, raw),
    thumbnails: {
      light: thumbnailUrl(slug, "light"),
      dark: thumbnailUrl(slug, "dark"),
    },
  };
}

/** All prototypes, most recently updated first. */
export function getPrototypes(): Prototype[] {
  return getPrototypeSlugs()
    .map((slug) => getPrototype(slug))
    .filter((p): p is Prototype => p !== null)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function getPublicPrototypes(): Prototype[] {
  return getPrototypes().filter((p) => p.public);
}

export type ShareAssets = {
  image: string | null;
  video: { url: string; type: string } | null;
};

/** Open Graph assets for a public prototype, captured by `npm run og`. */
export function getShareAssets(slug: string): ShareAssets {
  const dir = path.join(SHARE_DIR, slug);
  const has = (file: string) => fs.existsSync(path.join(dir, file));
  const video = has("og.mp4")
    ? { url: `/share/${slug}/og.mp4`, type: "video/mp4" }
    : has("og.webm")
      ? { url: `/share/${slug}/og.webm`, type: "video/webm" }
      : null;
  return { image: has("og.png") ? `/share/${slug}/og.png` : null, video };
}
