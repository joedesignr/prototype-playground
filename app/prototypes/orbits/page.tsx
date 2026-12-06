import type { Metadata } from "next";
import { OrbitsPlayground } from "./orbits-playground";

export const metadata: Metadata = { title: "Orbits" };

export default function OrbitsPage() {
  return <OrbitsPlayground />;
}
