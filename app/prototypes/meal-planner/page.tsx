import type { Metadata } from "next";
import { MealPlanner } from "./meal-planner";

export const metadata: Metadata = { title: "Meal Planner" };

export default function MealPlannerPage() {
  return <MealPlanner />;
}
