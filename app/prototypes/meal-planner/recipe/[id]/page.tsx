import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecipeDetail } from "../../recipe-detail";
import { findDish, loadRecipe } from "../../recipe-details";

type Props = PageProps<"/prototypes/meal-planner/recipe/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const dish = findDish((await params).id);
  return { title: dish ? dish.name : "Recipe not found" };
}

export default async function RecipePage({ params, searchParams }: Props) {
  const recipe = loadRecipe((await params).id, await searchParams);
  if (!recipe) notFound();
  return <RecipeDetail dish={recipe.dish} grams={recipe.grams} servings={recipe.servings} details={recipe.details} />;
}
