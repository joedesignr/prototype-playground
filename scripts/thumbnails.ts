/**
 * Captures light and dark thumbnails for prototypes from a production build.
 *
 *   npm run thumbnails                     all prototypes
 *   npm run thumbnails -- orbits           one
 *   npm run thumbnails -- orbits other     several (or orbits,other)
 *   npm run thumbnails -- --missing        only prototypes missing a thumbnail
 *   npm run thumbnails -- --skip-build     reuse the existing .next build
 *   npm run thumbnails -- --port 3999      use another port (default 3999)
 *
 * Writes public/thumbnails/<slug>-light.jpg and <slug>-dark.jpg. Look at them
 * before committing.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { getPrototypeSlugs, thumbnailFile, THUMBNAILS_DIR, type ThemeName } from "../lib/prototypes";
import { build, HIDE_CHROME_CSS, parseArgs, startProductionServer } from "./lib/production-server";

const VIEWPORT = { width: 800, height: 500 };
const SETTLE_MS = 1500;
const THEMES: ThemeName[] = ["light", "dark"];

function hasThumbnails(slug: string) {
  return THEMES.every((theme) => fs.existsSync(path.join(THUMBNAILS_DIR, thumbnailFile(slug, theme))));
}

function selectSlugs(requested: string[], missingOnly: boolean): string[] {
  const all = getPrototypeSlugs();
  const unknown = requested.filter((slug) => !all.includes(slug));
  if (unknown.length) {
    throw new Error(`Unknown prototype(s): ${unknown.join(", ")}. Known: ${all.join(", ") || "none"}`);
  }
  const base = requested.length ? requested : all;
  return missingOnly ? base.filter((slug) => !hasThumbnails(slug)) : base;
}

async function main() {
  const { flags, values, positional } = parseArgs(process.argv.slice(2));
  const slugs = selectSlugs(positional, flags.has("missing"));
  if (slugs.length === 0) {
    console.log("Nothing to capture.");
    return;
  }
  console.log(`Capturing: ${slugs.join(", ")}`);

  if (!flags.has("skip-build")) build();
  const server = await startProductionServer(Number(values.get("port") ?? 3999));
  const browser = await chromium.launch();
  fs.mkdirSync(THUMBNAILS_DIR, { recursive: true });
  const written: string[] = [];

  try {
    for (const theme of THEMES) {
      const context = await browser.newContext({
        viewport: VIEWPORT,
        deviceScaleFactor: 1,
        colorScheme: theme,
      });
      await server.authorize(context);
      await context.addInitScript((t) => window.localStorage.setItem("theme", t), theme);

      for (const slug of slugs) {
        const page = await context.newPage();
        const response = await page.goto(`${server.url}/prototypes/${slug}`, { waitUntil: "networkidle" });
        if (!response?.ok()) throw new Error(`/prototypes/${slug} returned ${response?.status()}`);
        await page.addStyleTag({ content: HIDE_CHROME_CSS });
        await page.waitForTimeout(SETTLE_MS);
        const file = path.join(THUMBNAILS_DIR, thumbnailFile(slug, theme));
        await page.screenshot({ path: file, type: "jpeg", quality: 80 });
        written.push(file);
        await page.close();
      }
      await context.close();
    }
  } finally {
    await browser.close();
    server.stop();
  }

  for (const file of written) {
    const kb = (fs.statSync(file).size / 1024).toFixed(0);
    console.log(`  ${path.relative(process.cwd(), file)} (${kb} KB)`);
  }
  console.log("Done. Open the images and check them before committing.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
