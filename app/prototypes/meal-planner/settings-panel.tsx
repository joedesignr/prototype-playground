"use client";

import { useTheme } from "next-themes";
import { ControlPanel, type Controls } from "@/components/control-panel";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { CONTROLS } from "./data";

/** The Settings tab: goals and schedule (the control panel), then appearance. New settings go here. */
export function SettingsPanel({ controls }: { controls: Controls<typeof CONTROLS> }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  // "System" (still offered by the site header) shows as whichever theme it resolved to.
  const mode = theme === "light" || theme === "dark" ? theme : resolvedTheme;

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="settings-goals" className="flex flex-col gap-3">
        <h2 id="settings-goals" className="font-medium">
          Goals and schedule
        </h2>
        <div className="rounded-xl border border-border bg-card p-4">
          <ControlPanel controls={controls} />
        </div>
      </section>
      <section aria-labelledby="settings-appearance" className="flex flex-col gap-3">
        <h2 id="settings-appearance" className="font-medium">
          Appearance
        </h2>
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          value={mode ?? ""}
          onValueChange={(value) => {
            if (value === "light" || value === "dark") setTheme(value);
          }}
          aria-label="Theme"
          className="w-full sm:w-64"
        >
          <ToggleGroupItem value="dark" className="h-11 flex-1 px-4 text-muted-foreground data-[state=on]:text-foreground sm:h-8">
            Dark
          </ToggleGroupItem>
          <ToggleGroupItem value="light" className="h-11 flex-1 px-4 text-muted-foreground data-[state=on]:text-foreground sm:h-8">
            Light
          </ToggleGroupItem>
        </ToggleGroup>
      </section>
    </div>
  );
}
