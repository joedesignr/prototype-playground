#!/usr/bin/env python3
"""Download USDA FNDDS (Survey Foods) and write recipes.json for meal suggestions.

FNDDS is the public-domain database USDA uses for What We Eat in America. Each dish lists its
ingredients by gram weight and carries nutrients per 100 g, adjusted for cooking. This keeps dishes
that make a breakfast, lunch, dinner or snack, folds near-duplicates ("made with butter / oil /
margarine") into one, flattens nested recipes to their base ingredients, and maps those to plain
grocery names (all six cooking oils become "oil"). The raw archive is not committed. Re-run from
the repo root:

    python3 app/prototypes/meal-planner/build-recipes.py
"""

import json
import math
import re
import urllib.request
import zipfile
from collections import defaultdict
from io import BytesIO
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "recipes.json"
DETAILS_OUT = HERE / "recipe-details.json"
URL = "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip"
CITATION = (
    "U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. "
    "Food and Nutrient Database for Dietary Studies (FNDDS) 2021-2023, October 2024. fdc.nal.usda.gov."
)

ENERGY, PROTEIN, CARBS, FAT, FIBER = 1008, 1003, 1005, 1004, 1079
VIT_C, VIT_D, CALCIUM, IRON, POTASSIUM, MAGNESIUM, B12 = 1162, 1114, 1087, 1089, 1092, 1090, 1178
OMEGA3 = (1404, 1278, 1272, 1280)
NUTRIENTS = [
    (ENERGY, 0),
    (PROTEIN, 1),
    (CARBS, 1),
    (FAT, 1),
    (FIBER, 1),
    (VIT_C, 1),
    (VIT_D, 2),
    (CALCIUM, 0),
    (IRON, 2),
    (POTASSIUM, 0),
    (MAGNESIUM, 0),
    (B12, 2),
]

B, L, D, S = 1, 2, 4, 8
MEAL = L | D

# WWEIA category → meal slots the dish fits. Categories not listed (drinks, desserts, sauces,
# condiments, baby food, plain vegetables that are only sides) are left out.
KINDS = {
    "Eggs and omelets": B | L,
    "Egg/breakfast sandwiches": B,
    "Pancakes, waffles, French toast": B,
    "Oatmeal": B,
    "Grits and other cooked cereals": B,
    "Ready-to-eat cereal, lower sugar (=<21.2g/100g)": B,
    "Bagels and English muffins": B,
    "Biscuits, muffins, quick breads": B,
    "Yogurt, Greek": B | S,
    "Yogurt, regular": B | S,
    "Plant-based yogurt": B | S,
    "Cottage/ricotta cheese": B | S,
    "Smoothies and grain drinks": B | S,
    "Meat mixed dishes": MEAL,
    "Pasta mixed dishes, excludes macaroni and cheese": MEAL,
    "Macaroni and cheese": MEAL,
    "Poultry mixed dishes": MEAL,
    "Rice mixed dishes": MEAL,
    "Seafood mixed dishes": MEAL,
    "Pizza": MEAL,
    "Stir-fry and soy-based sauce mixtures": MEAL,
    "Burritos and tacos": MEAL,
    "Other Mexican mixed dishes": MEAL,
    "Soups, broth-based": MEAL,
    "Soups, cream-based": MEAL,
    "Ramen and Asian broth-based soups": MEAL,
    "Fried rice and lo/chow mein": MEAL,
    "Egg rolls, dumplings, sushi": MEAL,
    "Bean, pea, legume dishes": MEAL,
    "Vegetable dishes": MEAL,
    "Soy and meat-alternative products": MEAL,
    "Chicken, whole pieces": D,
    "Fish": MEAL,
    "Shellfish": D,
    "Turkey, duck, other poultry": D,
    "Beef, excludes ground": D,
    "Pork": D,
    "Lamb, goat, game": D,
    "Burgers": MEAL,
    "Deli and cured meat sandwiches": L,
    "Chicken fillet sandwiches": L,
    "Meat and BBQ sandwiches": L,
    "Seafood sandwiches": L,
    "Cheese sandwiches": L,
    "Vegetable sandwiches/burgers": L,
    "Peanut butter and jelly sandwiches": L | S,
    "Lettuce and lettuce salads": MEAL,
    "Coleslaw, non-lettuce salads": L,
    "Apples": S,
    "Bananas": S,
    "Citrus fruits": S,
    "Blueberries and other berries": S,
    "Strawberries": S,
    "Grapes": S,
    "Pears": S,
    "Peaches and nectarines": S,
    "Mango and papaya": S,
    "Pineapple": S,
    "Melons": S,
    "Other fruits and fruit salads": S,
    "Dried fruits": S,
    "Nuts and seeds": S,
    "Cheese": S,
    "Popcorn": S,
    "Crackers, excludes saltines": S,
}

SKIP_WORDS = (
    "baby",
    "infant",
    "toddler",
    "school lunch",
    "frozen meal",
    "candy",
    "chocolate covered",
    "egg substitute",
    "nfs",
    "ns as to",
    "opossum",
    "raccoon",
    "squirrel",
    "turtle",
    "moose",
    "frog",
    "dove",
    "ostrich",
    "pheasant",
    "quail",
    "goose",
    "bear",
    "beaver",
    "goat",
    "tripe",
    "chitterlings",
    "brains",
    "tail",
    "cracklings",
    "skins",
    "feet",
    "neck",
    "gizzard",
    "giblets",
    "school",
    "cafeteria",
    "fortified",
    "textured vegetable protein",
    "protein powder",
    "gelatin",
    "grated",
)
# Spreads and toppings that aren't a snack on their own.
SKIP_STARTS = ("peanut butter,", "almond butter,", "peanut butter and chocolate", "nutella", "cashew butter",
               "sunflower butter", "sesame butter", "tahini")
# Smallest calories in one base portion, and per 100 g, for a dish to stand as that meal. Keeps
# soups but drops plain lettuce lunches.
MIN_KCAL = {B: 80, L: 100, D: 100, S: 50}
MIN_DENSITY = {B: 30, L: 30, D: 30, S: 20}

# Recipes often list interchangeable options at once (four cheeses, three chicken cuts). When a dish
# has two or more members of a family they're merged into the family, which any member satisfies.
FAMILIES = {
    "cheese": {"cheddar cheese", "American cheese", "swiss cheese", "provolone cheese", "mozzarella cheese",
               "monterey jack cheese", "queso fresco cheese", "oaxaca cheese", "cotija cheese", "queso seco",
               "parmesan cheese", "cheese", "colby cheese", "muenster cheese", "pepper jack cheese",
               "gouda cheese", "feta cheese", "blue cheese", "romano cheese", "asiago cheese"},
    "chicken": {"chicken", "chicken breast", "chicken thighs", "chicken drumsticks", "chicken wings"},
    "beef": {"beef", "ground beef", "roast beef"},
    "sausage": {"pork sausage", "turkey sausage", "chorizo", "Italian sausage"},
    "white fish": {"cod", "haddock", "pollock", "tilapia", "flounder", "catfish", "whiting", "perch",
                   "croaker", "fish"},
    "beans": {"kidney beans", "black beans", "pinto beans", "navy beans", "white beans", "beans"},
    "bread": {"bread", "French bread", "rolls"},
    "squash": {"zucchini", "yellow squash"},
}
# Variant clauses folded into one dish. The first variant seen in this order wins.
VARIANT = re.compile(
    r",\s*(made with [^,]+|no added fat|fat added in cooking|ns as to [^,]+|nfs|from fast food|"
    r"from restaurant|restaurant|from school|from frozen|home recipe|commercial|canned|ready-to-eat|ready-to-heat|"
    r"skin / coating (not )?eaten|skin (not )?eaten|coating (not )?eaten|lean only eaten|lean and fat eaten)",
    re.IGNORECASE,
)
PREFERRED = ("made with oil", "no added fat", "made with cooking spray", "home recipe")

# Ingredients assumed in every kitchen. They're still counted in nutrients but never block a dish
# or go on the shopping list.
BASIC_HEADS = {
    "salt",
    "spices",
    "oil",
    "margarine",
    "margarine-like",
    "butter",
    "shortening",
    "sugars",
    "sugar",
    "flour",
    "cornstarch",
    "leavening agents",
    "vinegar",
    "water",
    "babyfood",
    "vegetable oil",
    "cooking spray",
    "pepper",
    "vitamin d as ingredient",
    "calcium as ingredient",
    "vitamin a as ingredient",
    "iron as ingredient",
    "folic acid as ingredient",
    "thiamin as ingredient",
    "riboflavin as ingredient",
    "niacin as ingredient",
    "vitamin c as ingredient",
    "vitamin b-6 as ingredient",
    "vitamin b-12 as ingredient",
    "zinc as ingredient",
    "vitamin e as ingredient",
    "seasoning mix",
    "salt substitute",
}
HIDDEN = re.compile(r"^(beverages, water|water|babyfood, water|.* as ingredient$)", re.IGNORECASE)

MEAT = re.compile(
    r"\b(chicken|beef|pork|turkey|ham|bacon|sausage|frankfurter|bologna|salami|pepperoni|lamb|veal|"
    r"duck|goose|game|venison|bison|fish|salmon|tuna|cod|tilapia|shrimp|crab|lobster|clam|oyster|"
    r"scallop|mollusks|crustaceans|anchovy|sardine|lard|gelatin|broth|bouillon|gravy|liver|meat)\b",
    re.IGNORECASE,
)
ANIMAL = re.compile(
    r"\b(cheese|milk|cream|butter|yogurt|egg|eggs|whey|ice cream|honey|buttermilk|ghee|mayonnaise)\b",
    re.IGNORECASE,
)
PLANT_EXCEPTIONS = re.compile(r"\b(peanut butter|soymilk|soy milk|almond milk|coconut milk|cream of tartar|"
                              r"oat milk|rice milk|cocoa butter|eggplant|nut butter|cream substitute)\b", re.IGNORECASE)

# First words of a USDA description → grocery name. Checked longest first.
GROCERY = {
    "oil": "oil",
    "salt": "salt",
    "sugars": "sugar",
    "margarine": "butter",
    "margarine-like": "butter",
    "butter": "butter",
    "shortening": "shortening",
    "flour": "flour",
    "cornstarch": "cornstarch",
    "leavening agents": "baking powder",
    "eggs": "eggs",
    "egg": "eggs",
    "milk": "milk",
    "milk, buttermilk": "buttermilk",
    "milk, canned, evaporated": "evaporated milk",
    "milk, canned, condensed": "condensed milk",
    "milk, chocolate": "chocolate milk",
    "cream, heavy": "heavy cream",
    "cream, sour": "sour cream",
    "cream, fluid, half and half": "half and half",
    "cream, fluid, light whipping": "whipping cream",
    "cream, fluid, heavy whipping": "heavy cream",
    "cream": "cream",
    "cheese product": "American cheese",
    "cheese food": "American cheese",
    "cheese, pasteurized process": "American cheese",
    "cheese, american": "American cheese",
    "cheese spread": "cheese spread",
    "cheese, cream": "cream cheese",
    "cheese, cottage": "cottage cheese",
    "cheese, dry white": "queso seco",
    "chicken": "chicken",
    "chicken, broilers or fryers, breast": "chicken breast",
    "chicken, broiler or fryers, breast": "chicken breast",
    "chicken, broiler, rotisserie, bbq, breast": "chicken breast",
    "chicken, broilers or fryers, thigh": "chicken thighs",
    "chicken, broiler, rotisserie, bbq, thigh": "chicken thighs",
    "chicken, broiler, rotisserie, bbq, drumstick": "chicken drumsticks",
    "chicken, broilers or fryers, drumstick": "chicken drumsticks",
    "chicken, broilers or fryers, wing": "chicken wings",
    "beef, ground": "ground beef",
    "beef": "beef",
    "pork, cured, bacon": "bacon",
    "pork, cured, ham": "ham",
    "pork, fresh, ground": "ground pork",
    "pork sausage": "pork sausage",
    "sausage, pork, chorizo": "chorizo",
    "sausage, turkey": "turkey sausage",
    "sausage, italian": "Italian sausage",
    "pork": "pork",
    "turkey, ground": "ground turkey",
    "turkey": "turkey",
    "lamb": "lamb",
    "frankfurter": "hot dogs",
    "crustaceans, shrimp": "shrimp",
    "crustaceans, crab": "crab",
    "crustaceans, lobster": "lobster",
    "mollusks, clam": "clams",
    "mollusks, oyster": "oysters",
    "mollusks, scallop": "scallops",
    "mollusks, squid": "squid",
    "onions, spring or scallions": "green onions",
    "onions, young green": "green onions",
    "onions": "onions",
    "peppers, bell": "bell pepper",
    "peppers, sweet": "bell pepper",
    "peppers, jalapeno": "jalapeño",
    "peppers, hot chili": "chili peppers",
    "peppers, serrano": "chili peppers",
    "peppers, hungarian": "chili peppers",
    "peppers, banana": "banana peppers",
    "tomato products, canned, sauce": "tomato sauce",
    "tomato products, canned, puree": "tomato puree",
    "tomato products, canned, paste": "tomato paste",
    "tomatoes, sun-dried": "sun-dried tomatoes",
    "tomatoes, crushed": "canned tomatoes",
    "tomatoes, red, ripe, canned": "canned tomatoes",
    "tomatoes": "tomatoes",
    "tomato": "tomatoes",
    "catsup": "ketchup",
    "bread, crumbs": "breadcrumbs",
    "bread, pita": "pita",
    "bread, french or vienna": "French bread",
    "bread": "bread",
    "rolls, hamburger or hotdog": "buns",
    "rolls": "rolls",
    "english muffins": "English muffins",
    "bagels": "bagels",
    "tortillas, ready-to-bake or -fry, flour": "flour tortillas",
    "tortillas, ready-to-bake or -fry, corn": "corn tortillas",
    "tortillas": "tortillas",
    "taco shells": "taco shells",
    "rice, white": "white rice",
    "rice, brown": "brown rice",
    "rice": "rice",
    "wild rice": "wild rice",
    "pasta": "pasta",
    "spaghetti": "pasta",
    "macaroni": "pasta",
    "noodles, egg": "egg noodles",
    "noodles, chinese, cellophane": "rice noodles",
    "rice noodles": "rice noodles",
    "noodles, japanese, soba": "soba noodles",
    "noodles": "noodles",
    "couscous": "couscous",
    "quinoa": "quinoa",
    "beans, snap": "green beans",
    "beans, kidney": "kidney beans",
    "beans, black": "black beans",
    "beans, pinto": "pinto beans",
    "beans, navy": "navy beans",
    "beans, great northern": "white beans",
    "beans, white": "white beans",
    "beans, baked": "baked beans",
    "beans, small white": "white beans",
    "beans, lima": "lima beans",
    "lima beans": "lima beans",
    "refried beans": "refried beans",
    "chickpeas": "chickpeas",
    "lentils": "lentils",
    "peas, green": "peas",
    "peas, split": "split peas",
    "peas, edible-podded": "snow peas",
    "cowpeas": "black-eyed peas",
    "squash, summer, zucchini": "zucchini",
    "squash, summer": "yellow squash",
    "squash, winter, butternut": "butternut squash",
    "squash, winter": "winter squash",
    "potatoes": "potatoes",
    "sweet potato": "sweet potatoes",
    "sweet potatoes": "sweet potatoes",
    "corn, sweet": "corn",
    "corn": "corn",
    "cornmeal": "cornmeal",
    "broccoli": "broccoli",
    "cauliflower": "cauliflower",
    "carrots": "carrots",
    "celery": "celery",
    "garlic": "garlic",
    "ginger root": "ginger",
    "mushrooms": "mushrooms",
    "mushroom": "mushrooms",
    "spinach": "spinach",
    "lettuce": "lettuce",
    "cabbage, chinese": "bok choy",
    "cabbage": "cabbage",
    "kale": "kale",
    "collards": "collard greens",
    "eggplant": "eggplant",
    "asparagus": "asparagus",
    "cucumber": "cucumber",
    "avocados": "avocado",
    "olives": "olives",
    "sauce, pasta": "pasta sauce",
    "sauce, salsa": "salsa",
    "salsa": "salsa",
    "sauce, teriyaki": "teriyaki sauce",
    "sauce, barbecue": "barbecue sauce",
    "sauce, hot chile": "hot sauce",
    "sauce, ready-to-serve, pepper or hot": "hot sauce",
    "sauce, pesto": "pesto",
    "sauce, alfredo": "Alfredo sauce",
    "sauce, enchilada": "enchilada sauce",
    "sauce, cheese": "cheese sauce",
    "sauce, fish": "fish sauce",
    "sauce, oyster": "oyster sauce",
    "sauce, hoisin": "hoisin sauce",
    "sauce, worcestershire": "Worcestershire sauce",
    "worcestershire sauce": "Worcestershire sauce",
    "soy sauce": "soy sauce",
    "salad dressing, mayonnaise": "mayonnaise",
    "mayonnaise": "mayonnaise",
    "salad dressing, ranch": "ranch dressing",
    "salad dressing, italian": "Italian dressing",
    "salad dressing": "salad dressing",
    "mustard": "mustard",
    "pickle relish": "relish",
    "pickles": "pickles",
    "gravy": "gravy",
    "soup, chicken broth": "chicken broth",
    "soup, beef broth": "beef broth",
    "soup, cream of mushroom": "cream of mushroom soup",
    "soup, cream of chicken": "cream of chicken soup",
    "soup, vegetable broth": "vegetable broth",
    "cereals, oats": "oats",
    "cereals ready-to-eat": "cereal",
    "cereals": "cereal",
    "yogurt, greek": "Greek yogurt",
    "yogurt": "yogurt",
    "nuts, almonds": "almonds",
    "nuts, walnuts": "walnuts",
    "nuts, pecans": "pecans",
    "nuts, cashew": "cashews",
    "nuts, pine nuts": "pine nuts",
    "nuts, coconut": "coconut",
    "nuts, mixed": "mixed nuts",
    "peanut butter": "peanut butter",
    "peanuts": "peanuts",
    "seeds, sesame": "sesame seeds",
    "seeds, sunflower": "sunflower seeds",
    "seeds, pumpkin": "pumpkin seeds",
    "seeds, chia": "chia seeds",
    "seeds, flaxseed": "flaxseed",
    "honey": "honey",
    "syrups, maple": "maple syrup",
    "syrups": "syrup",
    "jams and preserves": "jam",
    "jellies": "jelly",
    "tofu": "tofu",
    "tempeh": "tempeh",
    "hummus": "hummus",
    "apples": "apples",
    "bananas": "bananas",
    "oranges": "oranges",
    "lemon juice": "lemons",
    "lemons": "lemons",
    "lime juice": "limes",
    "limes": "limes",
    "strawberries": "strawberries",
    "blueberries": "blueberries",
    "raspberries": "raspberries",
    "blackberries": "blackberries",
    "grapes": "grapes",
    "raisins": "raisins",
    "pineapple": "pineapple",
    "peaches": "peaches",
    "pears": "pears",
    "mangos": "mango",
    "cherries": "cherries",
    "cranberries": "cranberries",
    "melons, cantaloupe": "cantaloupe",
    "watermelon": "watermelon",
    "cocoa": "cocoa",
    "chocolate": "chocolate",
    "baking chocolate": "chocolate",
    "crackers": "crackers",
    "pie crust": "pie crust",
    "puff pastry": "puff pastry",
    "wonton wrappers": "wonton wrappers",
    "egg rolls": "egg roll wrappers",
    "gelatin desserts": "gelatin",
    "alcoholic beverage, wine": "wine",
    "alcoholic beverage, beer": "beer",
    "alcoholic beverage": "liquor",
    "coffee": "coffee",
    "tea": "tea",
    "fish, salmon": "salmon",
    "fish, tuna": "tuna",
    "fish, cod": "cod",
    "fish, tilapia": "tilapia",
    "fish, catfish": "catfish",
    "fish, haddock": "haddock",
    "fish, pollock": "pollock",
    "fish, flatfish": "flounder",
    "fish, sardine": "sardines",
    "fish, anchovy": "anchovies",
    "fish, trout": "trout",
    "fish, halibut": "halibut",
    "fish, mackerel": "mackerel",
    "fish, perch": "perch",
    "fish, swordfish": "swordfish",
    "vegetable oil": "oil",
    "beverages, almond milk": "almond milk",
    "beverages, coconut milk": "coconut milk",
    "soymilk": "soy milk",
    "nuts, coconut milk": "coconut milk",
    "veggie burgers or soyburgers": "veggie burgers",
    "candies": "chocolate",
    "snacks, popcorn": "popcorn",
    "snacks, trail mix": "trail mix",
    "snacks, granola bar": "granola bars",
    "snacks, tortilla chips": "tortilla chips",
    "snacks, potato chips": "potato chips",
    "pizza": "pizza dough",
    "table fat": "butter",
}
# Prepared foods rather than ingredients. Dishes made mostly of these aren't home recipes.
PREPARED = ("fast foods", "fast food", "restaurant", "school lunch")
# Generic heads whose second segment names the actual item ("Fish, croaker" → croaker).
SECOND = ("cheese", "spices", "fish", "beverages", "snacks", "game meat", "vegetables", "soup", "sauce")
GROCERY_KEYS = sorted(GROCERY, key=len, reverse=True)


def download() -> list[dict]:
    with urllib.request.urlopen(URL, timeout=180) as response:
        payload = response.read()
    with zipfile.ZipFile(BytesIO(payload)) as archive:
        return json.loads(archive.read(archive.namelist()[0]))["SurveyFoods"]


def grocery(description: str) -> str:
    parts = [
        p.strip()
        for p in description.lower().split(",")
        if p.strip() and p.strip() != "nfs" and not p.strip().startswith("ns as to")
    ]
    low = ", ".join(parts)
    for key in GROCERY_KEYS:
        if low == key or low.startswith(key + ",") or low.startswith(key + " "):
            return GROCERY[key]
    head = re.sub(r"\(.*?\)", "", parts[0]).strip()
    if head in SECOND and len(parts) > 1:
        item = re.sub(r"\(.*?\)", "", parts[1]).strip()
        if head in ("cheese", "soup", "sauce"):
            return f"{item} {head}"
        if head == "vegetables":
            return f"{item} vegetables"
        return item
    return head


def is_basic(description: str, name: str) -> bool:
    low = description.lower()
    head = low.split(",")[0].strip()
    if head in BASIC_HEADS or low.startswith(("spices", "salt", "oil,", "vegetable oil")):
        return True
    return name in {"oil", "butter", "salt", "sugar", "flour", "cornstarch", "baking powder", "shortening",
                    "black pepper", "pepper", "vinegar"}


def nutrients(food: dict) -> list[float]:
    found = {}
    for entry in food.get("foodNutrients") or []:
        nutrient = (entry.get("nutrient") or {}).get("id")
        if nutrient is not None and entry.get("amount") is not None:
            found[nutrient] = float(entry["amount"])
    values = [round(found.get(nid, 0), places) if places else round(found.get(nid, 0)) for nid, places in NUTRIENTS]
    values.append(round(sum(found.get(nid, 0) for nid in OMEGA3), 3))
    return values


def flatten(food: dict, by_code: dict, weight: float = 1.0, depth: int = 0) -> dict[str, float]:
    """Base ingredient description → share of the dish's raw ingredient weight."""
    out: dict[str, float] = defaultdict(float)
    items = food.get("inputFoods") or []
    total = sum(i.get("ingredientWeight") or 0 for i in items)
    if total <= 0:
        return out
    for item in items:
        share = (item.get("ingredientWeight") or 0) / total * weight
        code = item.get("ingredientCode") or 0
        sub = by_code.get(code)
        generic = sub is not None and "nfs" in sub["description"].lower()
        if code >= 10_000_000 and sub is not None and sub is not food and depth < 6 and sub.get("inputFoods") and not generic:
            for name, part in flatten(sub, by_code, share, depth + 1).items():
                out[name] += part
        else:
            out[(sub["description"] if generic else None) or item.get("ingredientDescription") or item.get("foodDescription") or ""] += share
    return out


MEASURES = ("cup", "oz", "ounce", "tablespoon", "teaspoon", "fl oz", "serving")
TARGET = {S: 100, B: 250}


def portion(food: dict, kinds: int) -> tuple[float, str]:
    target = TARGET.get(kinds, 300)
    low, high = target / 8, target * 2
    best = None
    fallback = None
    for p in food.get("foodPortions") or []:
        grams = p.get("gramWeight") or 0
        text = (p.get("portionDescription") or "").strip()
        if text.lower().startswith("quantity not specified"):
            fallback = (grams, "serving")
            continue
        match = re.match(r"^1\s+(.+)$", text)
        if not match or not low <= grams <= high:
            continue
        unit = re.sub(r"\(.*?\)", "", match.group(1)).split(",")[0].strip()
        if not unit or len(unit) > 20 or re.search(
            r"miniature|mini|kid|child|snack size|bite|whole|head|loaf|pizza|package|container|can\b|bag|box|jar|submarine|sub\b|hero|hoagie|foot|inch|french bread|microwave|full circle|^thick$",
            unit,
            re.I,
        ):
            continue
        cost = 0.5 * abs(math.log(grams / target)) + (0.6 if unit.lower().startswith(MEASURES) else 0)
        if best is None or cost < best[0]:
            best = (cost, grams, unit)
    if best:
        return best[1], best[2]
    if fallback and fallback[0] > 0:
        return fallback
    return target, "serving"


def diet(ingredients: dict[str, float], name: str) -> int:
    text = " ".join([name, *ingredients])
    cleaned = PLANT_EXCEPTIONS.sub(" ", text)
    if MEAT.search(cleaned):
        return 2
    if ANIMAL.search(cleaned):
        return 1
    return 0


def tidy(name: str) -> str:
    name = VARIANT.sub("", name)
    name = re.sub(r"\s*\b(including|excluding) carrots, broccoli,? and(/or)? dark[- ]green leafy( vegetables)?", "", name, flags=re.I)
    name = re.sub(r"\bChicken or turkey\b", "Chicken", name)
    name = re.sub(r"\bchicken or turkey\b", "chicken", name)
    name = re.sub(r";\s*([^,;]+?)(,[^;]*)?$", lambda m: f" with {m.group(1).strip()}", name)
    name = re.sub(r",\s*and\b", " and", name)
    name = re.sub(r"flavors other than fruit", "flavored", name)
    name = re.sub(r"\s+", " ", name).strip(" ,")
    return name[:1].upper() + name[1:]


UNITS = {"C": ("cup", "cups"), "CP": ("cup", "cups"), "TB": ("tbsp", "tbsp"), "TS": ("tsp", "tsp"),
         "LB": ("lb", "lb"), "OZ": ("oz", "oz"), "FO": ("fl oz", "fl oz"), "PT": ("pint", "pints"), "QT": ("quart", "quarts")}
FRACTIONS = {0.25: "¼", 0.33: "⅓", 0.5: "½", 0.67: "⅔", 0.75: "¾"}


def amount_text(amount: float) -> str:
    whole = int(amount)
    rest = round(amount - whole, 2)
    frac = FRACTIONS.get(rest, "")
    if rest and not frac:
        return f"{amount:g}"
    return f"{whole or ''}{frac}" or "0"


def measure(item: dict) -> str:
    """The recipe's own household measure ("1½ lb", "2 cloves"), or "" when it was given in grams."""
    amount = item.get("amount") or 0
    unit = (item.get("unit") or "").upper()
    if amount <= 0 or unit in ("GM", "WO"):
        return ""
    if unit in UNITS:
        one, many = UNITS[unit]
        return f"{amount_text(amount)} {one if amount <= 1 else many}"
    text = re.sub(r"\s*\(.*?\)", "", item.get("portionDescription") or "").strip()
    if not text or text.upper() == "NONE":
        return ""
    match = re.match(r"^1\s+(.*)$", text)
    if match:
        return f"{amount_text(amount)} {match.group(1)}"
    return f"{amount_text(amount)} × {text}"


def details(food: dict, by_code: dict) -> list:
    """[moisture change % while cooking, [[name, USDA description, grams, measure, basic]]] for the detail page."""
    attributes = food.get("foodAttributes") or []
    moisture = 0.0
    for a in attributes:
        found = re.match(r"Moisture change:\s*(-?[\d.]+)%", a.get("value") or "")
        if found:
            moisture = float(found.group(1))
    rows = []
    for item in food.get("inputFoods") or []:
        weight = item.get("ingredientWeight") or 0
        if weight <= 0:
            continue
        code = item.get("ingredientCode") or 0
        sub = by_code.get(code) if code >= 10_000_000 else None
        description = (sub or {}).get("description") or item.get("ingredientDescription") or item.get("foodDescription") or ""
        plain = re.sub(r"\s+as ingredient in .*$", "", description, flags=re.I)
        plain = re.sub(r",\s*(cooked,\s*)?as ingredient\b.*$|,\s*for use on a sandwich\b.*$|,\s*100%$", "", plain, flags=re.I)
        name = grocery(plain)
        if sub is not None and name == plain.lower().split(",")[0].strip() and "," in plain:
            name = tidy(plain)
        basic = is_basic(plain, name) or bool(HIDDEN.match(description))
        rows.append([name, description, round(weight, 1), measure(item), 1 if basic else 0])
    return [moisture, rows]


def main() -> None:
    foods = download()
    by_code = {int(f["foodCode"]): f for f in foods}
    groups: dict[str, list[tuple[int, dict, int]]] = defaultdict(list)
    for food in foods:
        category = (food.get("wweiaFoodCategory") or {}).get("wweiaFoodCategoryDescription", "")
        kinds = KINDS.get(category)
        if not kinds:
            continue
        description = food["description"]
        low = description.lower()
        spread = low.startswith(SKIP_STARTS) or low in ("peanut butter", "almond butter")
        if any(word in low for word in SKIP_WORDS) or (spread and "sandwich" not in low):
            continue
        low = description.lower()
        rank = next((i for i, p in enumerate(PREFERRED) if p in low), len(PREFERRED))
        groups[tidy(description)].append((rank, food, kinds))

    grocery_index: dict[str, int] = {}
    groceries: list[list] = []
    dishes = []
    recipe_details: dict[str, list] = {}
    for name, variants in sorted(groups.items()):
        variants.sort(key=lambda v: v[0])
        _, food, kinds = variants[0]
        values = nutrients(food)
        if values[0] <= 0:
            continue
        parts = flatten(food, by_code) or {food["description"]: 1.0}
        prepared = sum(share for d, share in parts.items() if d.lower().startswith(PREPARED))
        if prepared > 0.3:
            continue
        merged: dict[str, float] = defaultdict(float)
        basics: dict[str, bool] = {}
        for description, share in parts.items():
            if HIDDEN.match(description):
                continue
            g = grocery(description)
            merged[g] += share
            basics[g] = basics.get(g, True) and is_basic(description, g)
        for family, members in FAMILIES.items():
            present = [g for g in merged if g in members]
            if len(present) >= 2:
                total = sum(merged.pop(g) for g in present)
                merged[family] = total
                basics[family] = False
        items = []
        for g, share in sorted(merged.items(), key=lambda kv: -kv[1]):
            if share < 0.004:
                continue
            if g not in grocery_index:
                grocery_index[g] = len(groceries)
                groceries.append([g, 1 if basics[g] else 0])
            elif not basics[g]:
                groceries[grocery_index[g]][1] = 0
            items.append([grocery_index[g], round(share * 1000)])
        if not items:
            continue
        grams, unit = portion(food, kinds)
        kinds = sum(
            bit
            for bit in (B, L, D, S)
            if kinds & bit and values[0] * grams / 100 >= MIN_KCAL[bit] and values[0] >= MIN_DENSITY[bit]
        )
        if not kinds:
            continue
        dishes.append([int(food["foodCode"]), name, kinds, diet(parts, name), round(grams), unit, *values, items])
        recipe_details[str(food["foodCode"])] = details(food, by_code)

    families = {f: sorted(m) for f, m in FAMILIES.items() if f in grocery_index}
    OUT.write_text(
        json.dumps(
            {"citation": CITATION, "groceries": groceries, "families": families, "dishes": dishes},
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )
    DETAILS_OUT.write_text(json.dumps(recipe_details, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"{len(dishes)} dishes, {len(groceries)} groceries → {OUT.relative_to(HERE.parent.parent.parent)}")


if __name__ == "__main__":
    main()
