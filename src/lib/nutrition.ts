import "server-only";
import { type FoodMatch, type Macros, roundMacros, scaleMacros } from "./types";

const USER_AGENT = "FuelTracker/0.1 (personal nutrition app)";

// Nutrition data barely changes, so identical lookups are served from the server's cache for a week.
const CACHE = { next: { revalidate: 60 * 60 * 24 * 7 } } as const;

function num(v: unknown): number | undefined {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : undefined;
}

// ---------- Open Food Facts (packaged and branded foods) ----------

type OffProduct = {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
};

export function normalizeOffProduct(p: OffProduct): FoodMatch | null {
  const n = p.nutriments ?? {};
  let kcal100 = num(n["energy-kcal_100g"]);
  if (kcal100 === undefined) {
    const kj = num(n["energy_100g"]);
    if (kj !== undefined) kcal100 = kj / 4.184;
  }
  if (!p.product_name || kcal100 === undefined) return null;
  const per100g: Macros = {
    calories: kcal100,
    protein: num(n["proteins_100g"]) ?? 0,
    carbs: num(n["carbohydrates_100g"]) ?? 0,
    fat: num(n["fat_100g"]) ?? 0,
    fiber: num(n["fiber_100g"]) ?? 0,
  };
  const servingGrams = num(p.serving_quantity);
  const hasServing = servingGrams !== undefined && servingGrams > 0;
  return {
    id: `off:${p.code ?? p.product_name}`,
    name: p.product_name.trim(),
    brand: p.brands?.split(",")[0]?.trim() || undefined,
    source: "openfoodfacts",
    sourceUrl: p.code ? `https://world.openfoodfacts.org/product/${p.code}` : undefined,
    serving: hasServing ? `${p.serving_size ?? `${servingGrams} g`}` : "100 g",
    servingGrams: hasServing ? servingGrams : 100,
    per100g: roundMacros(per100g),
    perServing: roundMacros(hasServing ? scaleMacros(per100g, servingGrams / 100) : per100g),
  };
}

export async function searchOpenFoodFacts(query: string, limit = 8): Promise<FoodMatch[]> {
  const url = new URL("https://world.openfoodfacts.org/cgi/search.pl");
  url.searchParams.set("search_terms", query.toLowerCase().trim());
  url.searchParams.set("search_simple", "1");
  url.searchParams.set("action", "process");
  url.searchParams.set("json", "1");
  url.searchParams.set("page_size", String(limit * 2));
  url.searchParams.set(
    "fields",
    "code,product_name,brands,serving_size,serving_quantity,nutriments",
  );
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(8000),
    ...CACHE,
  });
  if (!res.ok) throw new Error(`Open Food Facts ${res.status}`);
  const data = (await res.json()) as { products?: OffProduct[] };
  return (data.products ?? [])
    .map(normalizeOffProduct)
    .filter((m): m is FoodMatch => m !== null)
    .slice(0, limit);
}

export async function lookupBarcode(code: string): Promise<FoodMatch | null> {
  const res = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`,
    { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(8000), ...CACHE },
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { status?: number; product?: OffProduct };
  return data.product ? normalizeOffProduct({ code, ...data.product }) : null;
}

// ---------- USDA FoodData Central (plain foods: egg, chicken breast, rice) ----------

type UsdaNutrient = {
  nutrientId?: number;
  nutrientNumber?: string;
  nutrientName?: string;
  unitName?: string;
  value?: number;
};

type UsdaFood = {
  fdcId: number;
  description: string;
  dataType?: string;
  brandOwner?: string;
  brandName?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  foodNutrients?: UsdaNutrient[];
};

// FDC nutrient numbers. Energy can appear as 208 (kcal) or the Atwater variants 957/958.
const USDA_NUMBERS = {
  calories: ["208", "958", "957"],
  protein: ["203"],
  fat: ["204"],
  carbs: ["205"],
  fiber: ["291"],
} as const;

function usdaValue(nutrients: UsdaNutrient[], numbers: readonly string[]): number | undefined {
  for (const n of numbers) {
    const hit = nutrients.find(
      (x) => x.nutrientNumber === n && (n !== "208" || (x.unitName ?? "").toUpperCase() === "KCAL"),
    );
    if (hit?.value !== undefined) return hit.value;
  }
  return undefined;
}

export function normalizeUsdaFood(f: UsdaFood): FoodMatch | null {
  const nutrients = f.foodNutrients ?? [];
  const kcal = usdaValue(nutrients, USDA_NUMBERS.calories);
  if (kcal === undefined) return null;
  // Search results report nutrients per 100 g (or 100 ml) for every data type.
  const per100g: Macros = {
    calories: kcal,
    protein: usdaValue(nutrients, USDA_NUMBERS.protein) ?? 0,
    carbs: usdaValue(nutrients, USDA_NUMBERS.carbs) ?? 0,
    fat: usdaValue(nutrients, USDA_NUMBERS.fat) ?? 0,
    fiber: usdaValue(nutrients, USDA_NUMBERS.fiber) ?? 0,
  };
  const unit = (f.servingSizeUnit ?? "").toLowerCase();
  const servingGrams =
    f.servingSize && (unit === "g" || unit === "grm" || unit === "ml" || unit === "mlt")
      ? f.servingSize
      : undefined;
  const serving = servingGrams
    ? `${f.householdServingFullText ? `${f.householdServingFullText} ` : ""}(${Math.round(servingGrams)} g)`
    : "100 g";
  const name = f.description.charAt(0) + f.description.slice(1).toLowerCase();
  return {
    id: `usda:${f.fdcId}`,
    name: f.dataType === "Branded" ? name : f.description,
    brand: f.brandName || f.brandOwner || undefined,
    source: "usda",
    sourceUrl: `https://fdc.nal.usda.gov/food-details/${f.fdcId}/nutrients`,
    serving,
    servingGrams: servingGrams ?? 100,
    per100g: roundMacros(per100g),
    perServing: roundMacros(servingGrams ? scaleMacros(per100g, servingGrams / 100) : per100g),
  };
}

export async function searchUsda(query: string, limit = 8): Promise<FoodMatch[]> {
  const key = process.env.USDA_API_KEY || "DEMO_KEY";
  const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
  url.searchParams.set("api_key", key);
  url.searchParams.set("query", query.toLowerCase().trim());
  url.searchParams.set("pageSize", String(limit));
  url.searchParams.set("dataType", "Foundation,SR Legacy,Survey (FNDDS),Branded");
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), ...CACHE });
  if (!res.ok) throw new Error(`USDA ${res.status}`);
  const data = (await res.json()) as { foods?: UsdaFood[] };
  return (data.foods ?? [])
    .map(normalizeUsdaFood)
    .filter((m): m is FoodMatch => m !== null)
    .slice(0, limit);
}

/** Search both databases. Generic foods (USDA) and brands (Open Food Facts) are interleaved. */
export async function searchFoods(query: string, limit = 12): Promise<FoodMatch[]> {
  const [usda, off] = await Promise.allSettled([
    searchUsda(query, limit),
    searchOpenFoodFacts(query, limit),
  ]);
  const a = usda.status === "fulfilled" ? usda.value : [];
  const b = off.status === "fulfilled" ? off.value : [];
  if (usda.status === "rejected" && off.status === "rejected") {
    throw new Error("Both food databases failed to respond");
  }
  const merged: FoodMatch[] = [];
  for (let i = 0; merged.length < limit && (i < a.length || i < b.length); i++) {
    if (b[i]) merged.push(b[i]);
    if (a[i]) merged.push(a[i]);
  }
  return merged.slice(0, limit);
}
