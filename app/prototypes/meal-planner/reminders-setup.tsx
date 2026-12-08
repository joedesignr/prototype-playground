import { Button } from "@/components/ui/button";
import { SHORTCUT_NAME } from "./shopping";

type RemindersSetupProps = {
  ready: boolean;
  onReady: () => void;
};

const STEPS = [
  "Open the Shortcuts app and tap +.",
  "Add the action Get Clipboard.",
  "Add Split Text. It splits the clipboard by New Lines.",
  "Add Repeat with Each. Inside it, add Add New Reminder, set its title to Repeat Item, and pick your grocery list.",
  `Rename the shortcut "${SHORTCUT_NAME}" and tap Done.`,
];

/** One-time steps for the Shortcuts recipe that turns the copied list into reminders. */
export function RemindersSetup({ ready, onReady }: RemindersSetupProps) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-sm">
      <p className="text-muted-foreground">
        Websites can&apos;t write to Reminders directly. A shortcut on your iPhone or Mac does it, and you only make it
        once.
      </p>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5">
        {STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="h-11 sm:h-8" asChild>
          <a href="shortcuts://create-shortcut">Open Shortcuts</a>
        </Button>
        {!ready && (
          <Button className="h-11 sm:h-8" onClick={onReady}>
            I made it. Send now
          </Button>
        )}
      </div>
    </div>
  );
}
