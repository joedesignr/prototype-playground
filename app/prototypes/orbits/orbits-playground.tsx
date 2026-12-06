"use client";

import { ControlPanel, ControlsLayout, useControls } from "@/components/control-panel";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { CONTROLS, DEFAULT_RINGS, SLUG } from "./data";
import { OrbitScene } from "./orbit-scene";
import { RingList } from "./ring-list";
import { sanitizeRings } from "./rings";

export function OrbitsPlayground() {
  const controls = useControls(SLUG, CONTROLS);
  const [rings, setRings] = usePersistentState(SLUG, "rings", DEFAULT_RINGS, sanitizeRings);

  return (
    <ControlsLayout panel={<ControlPanel controls={controls} />}>
      <div className="flex flex-col gap-6">
        <h1 className="text-lg font-medium">Orbits</h1>
        <OrbitScene rings={rings} settings={controls.values} />
        <RingList rings={rings} onChange={setRings} />
      </div>
    </ControlsLayout>
  );
}
