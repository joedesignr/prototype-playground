import type { MealTemplate } from "./types";

/** Base portions; the planner scales each whole meal to fit what's left. */
export const MEALS: MealTemplate[] = [
  { id: "oat-bowl", name: "Oatmeal with berries, chia & walnuts", kind: "breakfast", ingredients: [{ foodId: "oats", grams: 234 }, { foodId: "blueberries", grams: 75 }, { foodId: "chia", grams: 12 }, { foodId: "walnuts", grams: 14 }] },
  { id: "eggs-toast", name: "Scrambled eggs, spinach & toast", kind: "breakfast", ingredients: [{ foodId: "egg", grams: 100 }, { foodId: "spinach", grams: 30 }, { foodId: "toast", grams: 64 }, { foodId: "orange", grams: 131 }] },
  { id: "yogurt-parfait", name: "Greek yogurt parfait", kind: "breakfast", ingredients: [{ foodId: "greek-yogurt", grams: 200 }, { foodId: "strawberries", grams: 100 }, { foodId: "granola", grams: 30 }] },
  { id: "avo-toast", name: "Avocado toast with egg", kind: "breakfast", ingredients: [{ foodId: "toast", grams: 64 }, { foodId: "avocado", grams: 50 }, { foodId: "egg", grams: 50 }, { foodId: "tomato", grams: 60 }] },
  { id: "tofu-scramble", name: "Tofu scramble with peppers", kind: "breakfast", ingredients: [{ foodId: "tofu", grams: 150 }, { foodId: "bell-pepper", grams: 60 }, { foodId: "spinach", grams: 30 }, { foodId: "toast", grams: 32 }] },
  { id: "pb-banana", name: "PB banana toast & soy milk", kind: "breakfast", ingredients: [{ foodId: "toast", grams: 64 }, { foodId: "peanut-butter", grams: 16 }, { foodId: "banana", grams: 118 }, { foodId: "soy-milk", grams: 243 }] },

  { id: "chicken-quinoa", name: "Chicken quinoa bowl", kind: "lunch", ingredients: [{ foodId: "chicken", grams: 120 }, { foodId: "quinoa", grams: 150 }, { foodId: "bell-pepper", grams: 60 }, { foodId: "spinach", grams: 30 }, { foodId: "olive-oil", grams: 7 }] },
  { id: "tuna-salad", name: "Tuna salad with chickpeas", kind: "lunch", ingredients: [{ foodId: "tuna", grams: 142 }, { foodId: "salad", grams: 85 }, { foodId: "chickpeas", grams: 82 }, { foodId: "tomato", grams: 60 }, { foodId: "olive-oil", grams: 10 }] },
  { id: "turkey-wrap", name: "Turkey & hummus wrap", kind: "lunch", ingredients: [{ foodId: "tortilla", grams: 45 }, { foodId: "turkey", grams: 84 }, { foodId: "hummus", grams: 30 }, { foodId: "spinach", grams: 20 }, { foodId: "carrots", grams: 85 }] },
  { id: "lentil-bowl", name: "Lentil, rice & greens bowl", kind: "lunch", ingredients: [{ foodId: "lentils", grams: 150 }, { foodId: "rice", grams: 100 }, { foodId: "spinach", grams: 40 }, { foodId: "avocado", grams: 40 }] },
  { id: "bean-burrito", name: "Black bean burrito bowl", kind: "lunch", ingredients: [{ foodId: "black-beans", grams: 130 }, { foodId: "rice", grams: 120 }, { foodId: "bell-pepper", grams: 60 }, { foodId: "avocado", grams: 50 }, { foodId: "tomato", grams: 60 }] },

  { id: "salmon-sweet-potato", name: "Salmon, sweet potato & broccoli", kind: "dinner", ingredients: [{ foodId: "salmon", grams: 140 }, { foodId: "sweet-potato", grams: 150 }, { foodId: "broccoli", grams: 120 }] },
  { id: "beef-rice", name: "Lean beef, rice & peppers stir-fry", kind: "dinner", ingredients: [{ foodId: "beef", grams: 113 }, { foodId: "white-rice", grams: 158 }, { foodId: "bell-pepper", grams: 90 }, { foodId: "broccoli", grams: 80 }, { foodId: "olive-oil", grams: 7 }] },
  { id: "chicken-pasta", name: "Chicken pasta with spinach", kind: "dinner", ingredients: [{ foodId: "chicken", grams: 110 }, { foodId: "pasta", grams: 140 }, { foodId: "spinach", grams: 40 }, { foodId: "tomato", grams: 120 }, { foodId: "olive-oil", grams: 7 }] },
  { id: "tofu-stirfry", name: "Tofu & broccoli stir-fry with rice", kind: "dinner", ingredients: [{ foodId: "tofu", grams: 170 }, { foodId: "broccoli", grams: 120 }, { foodId: "rice", grams: 150 }, { foodId: "olive-oil", grams: 7 }] },
  { id: "lentil-curry", name: "Lentil curry with potato", kind: "dinner", ingredients: [{ foodId: "lentils", grams: 200 }, { foodId: "potato", grams: 120 }, { foodId: "spinach", grams: 40 }, { foodId: "olive-oil", grams: 7 }] },

  { id: "apple-pb", name: "Apple with peanut butter", kind: "snack", ingredients: [{ foodId: "apple", grams: 182 }, { foodId: "peanut-butter", grams: 16 }] },
  { id: "yogurt-berries", name: "Greek yogurt & blueberries", kind: "snack", ingredients: [{ foodId: "greek-yogurt", grams: 170 }, { foodId: "blueberries", grams: 75 }] },
  { id: "almonds-orange", name: "Almonds & an orange", kind: "snack", ingredients: [{ foodId: "almonds", grams: 28 }, { foodId: "orange", grams: 131 }] },
  { id: "hummus-veg", name: "Hummus, carrots & pepper", kind: "snack", ingredients: [{ foodId: "hummus", grams: 60 }, { foodId: "carrots", grams: 85 }, { foodId: "bell-pepper", grams: 60 }] },
  { id: "cottage-fruit", name: "Cottage cheese & strawberries", kind: "snack", ingredients: [{ foodId: "cottage-cheese", grams: 113 }, { foodId: "strawberries", grams: 100 }] },
  { id: "seeds-choc", name: "Pumpkin seeds & dark chocolate", kind: "snack", ingredients: [{ foodId: "pumpkin-seeds", grams: 20 }, { foodId: "dark-chocolate", grams: 14 }] },
  { id: "banana-milk", name: "Banana & a glass of milk", kind: "snack", ingredients: [{ foodId: "banana", grams: 118 }, { foodId: "milk", grams: 244 }] },
];
