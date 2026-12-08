export type Macros = {
  calories: number;
  protein: number; // grams
  carbs: number; // grams
  fat: number; // grams
  fiber: number; // grams
};

export const MACRO_KEYS = ["calories", "protein", "carbs", "fat", "fiber"] as const;
export type MacroKey = (typeof MACRO_KEYS)[number];

export const MACRO_LABELS: Record<MacroKey, { label: string; unit: string }> = {
  calories: { label: "Calories", unit: "kcal" },
  protein: { label: "Protein", unit: "g" },
  carbs: { label: "Carbs", unit: "g" },
  fat: { label: "Fat", unit: "g" },
  fiber: { label: "Fiber", unit: "g" },
};

/** A food as found in a database, with nutrition for one reference serving. */
export type FoodMatch = {
  id: string;
  name: string;
  brand?: string;
  source: "openfoodfacts" | "usda" | "web" | "label" | "estimate" | "manual";
  sourceUrl?: string;
  /** Description of the reference serving, e.g. "1 cup (150 g)". */
  serving: string;
  /** Grams in the reference serving, when known. */
  servingGrams?: number;
  /** Nutrition per 100 g, when known (lets us scale by grams). */
  per100g?: Macros;
  /** Nutrition for the reference serving. */
  perServing: Macros;
};

/** One line of a logged meal. */
export type LoggedItem = {
  id: string;
  name: string;
  brand?: string;
  source: FoodMatch["source"];
  sourceUrl?: string;
  /** What the person ate, in words: "about 1/2 cup", "1 large egg". */
  portion: string;
  /** Estimated grams eaten, when known. */
  grams?: number;
  /** Nutrition for the portion eaten. */
  macros: Macros;
  /** How sure the estimate is (from photo analysis). */
  confidence?: "high" | "medium" | "low";
  note?: string;
};

export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";
export const MEAL_SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

export type LogEntry = {
  id: string;
  date: string; // YYYY-MM-DD, local
  meal: MealSlot;
  title?: string;
  items: LoggedItem[];
  createdAt: string; // ISO
};

export type Goals = Macros;

export const DEFAULT_GOALS: Goals = {
  calories: 1800,
  protein: 120,
  carbs: 180,
  fat: 60,
  fiber: 28,
};

/** Result of analyzing photos of a meal. */
export type MealAnalysis = {
  title: string;
  items: LoggedItem[];
  /** Feedback on a portion the person stated, e.g. "half a cup looks right". */
  portionCheck?: string;
  notes?: string;
};

export const ZERO: Macros = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };

export function addMacros(a: Macros, b: Macros): Macros {
  return {
    calories: a.calories + b.calories,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
    fiber: a.fiber + b.fiber,
  };
}

export function scaleMacros(m: Macros, factor: number): Macros {
  return {
    calories: m.calories * factor,
    protein: m.protein * factor,
    carbs: m.carbs * factor,
    fat: m.fat * factor,
    fiber: m.fiber * factor,
  };
}

export function roundMacros(m: Macros): Macros {
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return {
    calories: Math.round(m.calories),
    protein: r1(m.protein),
    carbs: r1(m.carbs),
    fat: r1(m.fat),
    fiber: r1(m.fiber),
  };
}

export function totalOf(items: { macros: Macros }[]): Macros {
  return items.reduce((acc, i) => addMacros(acc, i.macros), ZERO);
}
