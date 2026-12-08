import type { NextRequest } from "next/server";
import { loadRecipe, recipeJson } from "@/app/prototypes/meal-planner/recipe-details";

/**
 * JSON twin of /prototypes/meal-planner/recipe/[id], for native clients. Same `g` (grams per serving)
 * and `s` (servings) query as the page. Keep it in step with the page: anything the page shows belongs here.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/meal-planner/recipe/[id]">) {
  try {
    const { id } = await ctx.params;
    const query = Object.fromEntries(request.nextUrl.searchParams);
    const recipe = loadRecipe(id, query);
    if (!recipe) return Response.json({ error: "Unknown recipe." }, { status: 404 });
    return Response.json(recipeJson(recipe));
  } catch (error) {
    console.error("meal-planner recipe GET error", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}
