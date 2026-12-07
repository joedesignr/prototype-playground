#!/usr/bin/env python3
"""Download USDA Foundation Foods + SR Legacy and write catalog.json.

Keeps only the nutrients this prototype tracks, plus one household portion.
Foundation Foods (October 2026) wins when the same food is also in SR Legacy.
The raw archives are not committed. Re-run from the repo root:

    python3 app/prototypes/meal-planner/build-catalog.py
"""

import json
import re
import urllib.request
import zipfile
from io import BytesIO
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "catalog.json"

SOURCES = [
    (
        "foundation",
        "2026-10-29",
        "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_json_2026-10-29.zip",
        "FoundationFoods",
    ),
    (
        "sr-legacy",
        "2018-04",
        "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_json_2018-04.zip",
        "SRLegacyFoods",
    ),
]

# USDA nutrient ids. https://fdc.nal.usda.gov
ENERGY = 1008
ENERGY_GENERAL = 2047
ENERGY_SPECIFIC = 2048
ENERGY_KJ = 1062
PROTEIN, CARBS, FAT, FIBER = 1003, 1005, 1004, 1079
VIT_C, VIT_D_MCG, VIT_D_IU = 1162, 1114, 1110
CALCIUM, IRON, POTASSIUM, MAGNESIUM, B12 = 1087, 1089, 1092, 1090, 1178
ALA, EPA, DHA, DPA = 1404, 1278, 1272, 1280

SKIP_PREFIXES = (
    "imported",
    "fresh",
    "frozen",
    "domestic",
    "australian",
    "new zealand",
    "canada",
    "separable",
    "trimmed",
    "meat only",
    "meat and skin",
    "skin only",
    "with salt",
    "without salt",
    "with added",
    "without added",
    "all grades",
    "grade ",
    "nfs",
    "not further specified",
    "not specified",
    "boneless",
    "bone-in",
    "from concentrate",
    "ready-to-heat",
    "ready-to-eat",
    "as purchased",
    "enhanced",
    "unheated",
    "heated",
)
PREP = (
    "cooked",
    "roasted",
    "broiled",
    "baked",
    "boiled",
    "grilled",
    "fried",
    "steamed",
    "raw",
    "poached",
    "braised",
    "stewed",
    "smoked",
    "dried",
)
UNIT_LABEL = {
    "tablespoon": "tbsp",
    "teaspoon": "tsp",
    "cup": "cup",
    "ounce": "oz",
    "fluid ounce": "fl oz",
    "slice": "slice",
    "piece": "piece",
    "fruit": "piece",
    "item": "piece",
    "serving": "serving",
    "medium": "medium",
    "large": "large",
    "small": "small",
    "breast": "breast",
    "chop": "chop",
    "steak": "steak",
    "fillet": "fillet",
    "link": "link",
    "cookie": "cookie",
    "roll": "roll",
    "leaf": "leaf",
}


def download(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=180) as response:
        payload = response.read()
    with zipfile.ZipFile(BytesIO(payload)) as archive:
        name = archive.namelist()[0]
        return json.loads(archive.read(name))


def amounts(food: dict) -> dict[int, float]:
    found: dict[int, float] = {}
    for entry in food.get("foodNutrients") or []:
        nutrient = entry.get("nutrient") or {}
        nutrient_id = nutrient.get("id")
        amount = entry.get("amount")
        if nutrient_id is None or amount is None:
            continue
        found[nutrient_id] = float(amount)
    return found


def num(found: dict[int, float], nutrient_id: int, places: int) -> float:
    value = found.get(nutrient_id)
    if value is None:
        return 0
    return round(value, places)


def energy(found: dict[int, float]) -> float:
    for nutrient_id in (ENERGY, ENERGY_GENERAL, ENERGY_SPECIFIC):
        if nutrient_id in found:
            return round(found[nutrient_id], 1)
    if ENERGY_KJ in found:
        return round(found[ENERGY_KJ] / 4.184, 1)
    return 0


def vitamin_d(found: dict[int, float]) -> float:
    if VIT_D_MCG in found:
        return round(found[VIT_D_MCG], 2)
    if VIT_D_IU in found:
        return round(found[VIT_D_IU] / 40, 2)
    return 0


def omega3(found: dict[int, float]) -> float:
    total = sum(found.get(nutrient_id, 0) for nutrient_id in (ALA, EPA, DHA, DPA))
    return round(total, 3)


def short_name(description: str) -> str:
    parts = [part.strip() for part in description.split(",") if part.strip()]
    kept: list[str] = []
    prep = None
    for index, part in enumerate(parts):
        low = part.lower()
        if prep is None and index > 0 and any(word in low for word in PREP):
            prep = part
        if index > 0 and (
            low.startswith(SKIP_PREFIXES) or "trimmed to" in low or "includes" in low
        ):
            continue
        kept.append(part)
    if prep and prep not in kept:
        kept.append(prep)
    name = ", ".join(kept[:5])
    if len(name) > 72:
        name = name[:69].rstrip(", ") + "…"
    return name


def portion_label(amount: float, unit: str, modifier: str) -> str:
    name = UNIT_LABEL.get(unit, unit) if unit not in ("", "undetermined") else modifier
    name = re.sub(r"\([^)]*\)", "", name)
    name = name.split(",")[0].strip()
    name = UNIT_LABEL.get(name, name)
    if name in ("racc", "nlea", "undetermined", "") or name.startswith("nlea") or name.startswith("racc"):
        name = "serving"
    qty = ""
    if abs(amount - 1) > 0.05:
        if abs(amount - 0.5) < 0.05:
            qty = "½ "
        elif abs(amount - 0.25) < 0.05:
            qty = "¼ "
        elif abs(amount - round(amount)) < 0.05:
            qty = f"{int(round(amount))} "
        else:
            qty = f"{amount:g} "
    return re.sub(r"\s+", " ", f"{qty}{name}").strip()[:24]


def portion(food: dict, kcal: float) -> tuple[int, str]:
    """One household portion. Gram weight is the whole listed portion, so '3 oz' stays 85 g."""
    candidates: list[tuple[float, int, str]] = []
    for entry in food.get("foodPortions") or []:
        grams = entry.get("gramWeight")
        amount = float(entry.get("amount") or entry.get("value") or 1)
        if not grams or amount <= 0 or grams < 8 or grams > 450:
            continue
        unit = ((entry.get("measureUnit") or {}).get("name") or "").lower()
        modifier = (entry.get("modifier") or "").strip().lower()
        label = portion_label(amount, unit, modifier)
        if not label:
            continue
        score = -abs(grams - 100)
        if "medium" in label:
            score += 18
        if "cup" in label:
            score += 24
        if "mini" in label or "cubic" in label:
            score -= 40
        if kcal >= 400 and "tbsp" in label:
            score += 80
        candidates.append((score, max(5, round(grams)), label))
    if not candidates:
        return 100, "serving"
    candidates.sort(reverse=True)
    _, grams, label = candidates[0]
    return grams, label


def norm_key(description: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", description.lower()).strip()


def main() -> None:
    chosen: dict[str, list] = {}
    counts = {"foundation": 0, "sr-legacy": 0, "skipped": 0}
    for source, _release, url, key in SOURCES:
        payload = download(url)
        for food in payload[key]:
            description = (food.get("description") or "").strip()
            found = amounts(food)
            kcal = energy(found)
            if not description or (kcal == 0 and PROTEIN not in found and CARBS not in found):
                counts["skipped"] += 1
                continue
            grams, unit = portion(food, kcal)
            row = [
                food["fdcId"],
                short_name(description),
                description,
                grams,
                unit,
                kcal,
                num(found, PROTEIN, 2),
                num(found, CARBS, 2),
                num(found, FAT, 2),
                num(found, FIBER, 2),
                num(found, VIT_C, 2),
                vitamin_d(found),
                num(found, CALCIUM, 1),
                num(found, IRON, 2),
                num(found, POTASSIUM, 1),
                num(found, MAGNESIUM, 1),
                num(found, B12, 2),
                omega3(found),
            ]
            name_key = norm_key(description)
            # Foundation is loaded first and is the newer analysis.
            if source == "foundation" or name_key not in chosen:
                if name_key not in chosen or source == "foundation":
                    chosen[name_key] = row
            counts[source] += 1

    rows = sorted(chosen.values(), key=lambda row: row[0])
    document = {
        "citation": "U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. Foundation Foods, October 2026, and SR Legacy, April 2018. fdc.nal.usda.gov.",
        "rows": rows,
    }
    OUT.write_text(json.dumps(document, separators=(",", ":"), ensure_ascii=False))
    print(f"wrote {len(rows)} foods ({OUT.stat().st_size // 1024} KB) from {counts}")


if __name__ == "__main__":
    main()
