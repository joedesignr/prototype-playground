import type { Metadata } from "next";
import { PitchPulse } from "./pitch-pulse";

export const metadata: Metadata = { title: "Pitch Pulse" };

export default function PitchPulsePage() {
  return <PitchPulse />;
}
