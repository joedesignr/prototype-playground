/**
 * Captures Open Graph assets for public prototypes: a 1200×630 image and a
 * short looping video. Run it whenever a prototype is made public or changes
 * visually while public.
 *
 *   npm run og -- orbits          one or more slugs (must have "public": true)
 *   npm run og -- --skip-build    reuse the existing .next build
 *   npm run og -- --seconds 6     video length (default 5)
 *   npm run og -- --theme light   capture theme (default dark)
 *
 * Writes public/share/<slug>/og.png and og.mp4 (og.webm if ffmpeg is missing).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { getPrototype, SHARE_DIR } from "../lib/prototypes";
import { build, HIDE_CHROME_CSS, parseArgs, startProductionServer } from "./lib/production-server";

const SIZE = { width: 1200, height: 630 };

function hasFfmpeg() {
  return spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
}

async function main() {
  const { flags, values, positional } = parseArgs(process.argv.slice(2));
  if (positional.length === 0) throw new Error("Pass at least one public prototype slug.");
  for (const slug of positional) {
    const prototype = getPrototype(slug);
    if (!prototype) throw new Error(`Unknown prototype: ${slug}`);
    if (!prototype.public) throw new Error(`"${slug}" is not public. Only public prototypes get OG assets.`);
  }
  const seconds = Number(values.get("seconds") ?? 5);
  const theme = values.get("theme") === "light" ? "light" : "dark";

  if (!flags.has("skip-build")) build();
  const server = await startProductionServer(Number(values.get("port") ?? 3998));
  const browser = await chromium.launch();
  const ffmpeg = hasFfmpeg();

  try {
    for (const slug of positional) {
      const outDir = path.join(SHARE_DIR, slug);
      const videoDir = fs.mkdtempSync(path.join(os.tmpdir(), `og-${slug}-`));
      fs.mkdirSync(outDir, { recursive: true });

      const context = await browser.newContext({
        viewport: SIZE,
        colorScheme: theme,
        recordVideo: { dir: videoDir, size: SIZE },
      });
      await server.authorize(context);
      await context.addInitScript((t) => window.localStorage.setItem("theme", t), theme);
      const page = await context.newPage();
      await page.goto(`${server.url}/p/${slug}`, { waitUntil: "networkidle" });
      await page.addStyleTag({ content: HIDE_CHROME_CSS });
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(outDir, "og.png") });
      await page.waitForTimeout(seconds * 1000);
      const recording = await page.video()?.path();
      await context.close();
      if (!recording) throw new Error("Video recording failed.");

      for (const old of ["og.mp4", "og.webm"]) fs.rmSync(path.join(outDir, old), { force: true });
      if (ffmpeg) {
        const mp4 = path.join(outDir, "og.mp4");
        const result = spawnSync(
          "ffmpeg",
          ["-y", "-ss", "1", "-i", recording, "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-crf", "28", mp4],
          { stdio: "ignore" },
        );
        if (result.status !== 0) throw new Error("ffmpeg failed to convert the recording.");
      } else {
        console.warn("ffmpeg not found; keeping WebM (some platforms only preview MP4).");
        fs.copyFileSync(recording, path.join(outDir, "og.webm"));
      }
      fs.rmSync(videoDir, { recursive: true, force: true });
      console.log(`  public/share/${slug}/: ${fs.readdirSync(outDir).join(", ")}`);
    }
  } finally {
    await browser.close();
    server.stop();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
