import type { ControlValues } from "@/components/control-panel";
import type { CONTROLS } from "./data";

export type Ring = {
  id: string;
  bodies: number;
};

export type OrbitSettings = ControlValues<typeof CONTROLS>;

export type Direction = OrbitSettings["direction"];
