import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import type { BrowserContext } from "playwright";
import { AUTH_COOKIE, authToken } from "../../lib/auth";

export type ProductionServer = {
  url: string;
  /** Adds the auth cookie so the password gate lets the browser through. */
  authorize: (context: BrowserContext) => Promise<void>;
  stop: () => void;
};

export function build() {
  console.log("Building for production…");
  const result = spawnSync("npm", ["run", "build"], { stdio: "inherit" });
  if (result.status !== 0) throw new Error("Production build failed.");
}

async function waitForServer(url: string, child: ChildProcess, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (child.exitCode !== null) throw new Error("`next start` exited early.");
    try {
      const response = await fetch(`${url}/login`);
      if (response.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`Server did not start within ${timeoutMs / 1000}s.`);
}

/** Starts `next start` with a throwaway SITE_PASSWORD, so no real secret is needed. */
export async function startProductionServer(port: number): Promise<ProductionServer> {
  const password = randomBytes(16).toString("hex");
  const child = spawn("npx", ["next", "start", "-p", String(port)], {
    env: { ...process.env, NODE_ENV: "production", SITE_PASSWORD: password },
    stdio: ["ignore", "ignore", "inherit"],
    detached: true,
  });
  const url = `http://localhost:${port}`;
  const stop = () => {
    try {
      if (child.pid) process.kill(-child.pid, "SIGTERM");
    } catch {
      // already gone
    }
  };
  process.on("exit", stop);
  process.on("SIGINT", () => {
    stop();
    process.exit(130);
  });

  try {
    await waitForServer(url, child);
  } catch (error) {
    stop();
    throw error;
  }

  const token = await authToken(password);
  return {
    url,
    stop,
    authorize: (context) =>
      context.addCookies([{ name: AUTH_COOKIE, value: token, url }]),
  };
}

/** Hides playground chrome (back bar, floating buttons) so captures show only the prototype. */
export const HIDE_CHROME_CSS = "[data-playground-chrome] { display: none !important; }";

export function parseArgs(argv: string[]) {
  const flags = new Set<string>();
  const values = new Map<string, string>();
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const [name, inline] = arg.slice(2).split("=", 2);
      if (inline !== undefined) values.set(name, inline);
      else if (argv[i + 1] && !argv[i + 1].startsWith("--") && name === "port") values.set(name, argv[++i]);
      else flags.add(name);
    } else {
      positional.push(...arg.split(",").filter(Boolean));
    }
  }
  return { flags, values, positional };
}
