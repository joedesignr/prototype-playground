import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecipeDetail } from "../../recipe-detail";
import { recipeDetails } from "../../recipe-details";
import { DISH_BY_ID } from "../../recipes";

type Props = PageProps<"/prototypes/meal-planner/recipe/[id]">;

const dishFor = (id: string) => (/^\d{1,10}$/.test(id) ? DISH_BY_ID.get(`dish-${id}`) : undefined);

function number(value: string | string[] | undefined, min: number, max: number): number | undefined {
  const n = Math.round(Number(Array.isArray(value) ? value[0] : value));
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const dish = dishFor((await params).id);
  return { title: dish ? dish.name : "Recipe not found" };
}

export default async function RecipePage({ params, searchParams }: Props) {
  const { id } = await params;
  const dish = dishFor(id);
  if (!dish) notFound();
  const query = await searchParams;
  const grams = number(query.g, 20, 2000) ?? dish.food.serving;
  const details = recipeDetails(id, grams);
  if (!details) notFound();
  return <RecipeDetail dish={dish} grams={grams} servings={number(query.s, 1, 12) ?? 1} details={details} />;
}
