"use client";

import { useTheme } from "next-themes";
import { ControlPanel, type Controls } from "@/components/control-panel";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { CONTROLS } from "./data";

type SettingsPanelProps = {
  controls: Controls<typeof CONTROLS>;
  customMatchCount: number;
  onResetMatches: () => void;
};

export function SettingsPanel({ controls, customMatchCount, onResetMatches }: SettingsPanelProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const mode = theme === "light" || theme === "dark" ? theme : resolvedTheme;

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="settings-pitch" className="flex flex-col gap-3">
        <h2 id="settings-pitch" className="font-medium">
          Pitch & athlete profile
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
          <ToggleGroupItem
            value="dark"
            className="h-11 flex-1 px-4 text-muted-foreground data-[state=on]:text-foreground sm:h-8"
          >
            Dark
          </ToggleGroupItem>
          <ToggleGroupItem
            value="light"
            className="h-11 flex-1 px-4 text-muted-foreground data-[state=on]:text-foreground sm:h-8"
          >
            Light
          </ToggleGroupItem>
        </ToggleGroup>
      </section>

      {customMatchCount > 0 && (
        <section aria-labelledby="settings-data" className="flex flex-col gap-3">
          <h2 id="settings-data" className="font-medium">
            Stored matches
          </h2>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">
              {customMatchCount} recorded or imported match{customMatchCount === 1 ? "" : "es"} saved
              on this device.
            </p>
            <Button variant="destructive" onClick={onResetMatches} className="h-11 shrink-0 sm:h-8">
              Restore samples
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
