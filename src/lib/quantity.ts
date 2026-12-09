/**
 * Reads amounts out of what people type: "2 eggs", "150g chicken", "1/2 cup of rice",
 * "a spoonful of peanut butter", "1½ slices Dave's Killer Bread".
 * The amount is split from the food; the food (brand included) is kept together.
 */

export type UnitKind = "mass" | "volume" | "count";

export type Unit = {
  id: string; // canonical id, e.g. "g", "cup", "slice"
  kind: UnitKind;
  /** grams for mass units, millilitres for volume units, 1 for counted units */
  base: number;
  label: (n: number) => string;
};

const plural = (one: string, many: string) => (n: number) => (n <= 1 ? one : many);

const UNITS: Record<string, Unit> = {
  g: { id: "g", kind: "mass", base: 1, label: () => "g" },
  kg: { id: "kg", kind: "mass", base: 1000, label: () => "kg" },
  oz: { id: "oz", kind: "mass", base: 28.35, label: () => "oz" },
  lb: { id: "lb", kind: "mass", base: 453.6, label: plural("lb", "lb") },
  ml: { id: "ml", kind: "volume", base: 1, label: () => "ml" },
  l: { id: "l", kind: "volume", base: 1000, label: () => "L" },
  floz: { id: "floz", kind: "volume", base: 29.57, label: () => "fl oz" },
  cup: { id: "cup", kind: "volume", base: 240, label: plural("cup", "cups") },
  tbsp: { id: "tbsp", kind: "volume", base: 15, label: () => "tbsp" },
  tsp: { id: "tsp", kind: "volume", base: 5, label: () => "tsp" },
  slice: { id: "slice", kind: "count", base: 1, label: plural("slice", "slices") },
  piece: { id: "piece", kind: "count", base: 1, label: plural("piece", "pieces") },
  serving: { id: "serving", kind: "count", base: 1, label: plural("serving", "servings") },
  scoop: { id: "scoop", kind: "count", base: 1, label: plural("scoop", "scoops") },
  handful: { id: "handful", kind: "count", base: 1, label: plural("handful", "handfuls") },
  can: { id: "can", kind: "count", base: 1, label: plural("can", "cans") },
  bar: { id: "bar", kind: "count", base: 1, label: plural("bar", "bars") },
  container: { id: "container", kind: "count", base: 1, label: plural("container", "containers") },
};

// Words people type, mapped to a canonical unit.
const UNIT_WORDS: Record<string, string> = {
  g: "g", gr: "g", gram: "g", grams: "g", gm: "g",
  kg: "kg", kilo: "kg", kilos: "kg", kilogram: "kg", kilograms: "kg",
  oz: "oz", ounce: "oz", ounces: "oz",
  lb: "lb", lbs: "lb", pound: "lb", pounds: "lb",
  ml: "ml", milliliter: "ml", milliliters: "ml", millilitre: "ml", millilitres: "ml",
  l: "l", liter: "l", liters: "l", litre: "l", litres: "l",
  cup: "cup", cups: "cup", c: "cup",
  tbsp: "tbsp", tbs: "tbsp", tbl: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp",
  spoon: "tbsp", spoons: "tbsp", spoonful: "tbsp", spoonfuls: "tbsp",
  tsp: "tsp", teaspoon: "tsp", teaspoons: "tsp",
  slice: "slice", slices: "slice",
  piece: "piece", pieces: "piece", pc: "piece", pcs: "piece",
  serving: "serving", servings: "serving",
  scoop: "scoop", scoops: "scoop",
  handful: "handful", handfuls: "handful",
  can: "can", cans: "can",
  bar: "bar", bars: "bar",
  container: "container", containers: "container", tub: "container", tubs: "container", cup_container: "container",
};

const WORD_NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  half: 0.5, quarter: 0.25, dozen: 12,
};

const UNICODE_FRACTIONS: Record<string, number> = {
  "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75, "⅕": 0.2, "⅛": 0.125,
};

export type Amount = {
  qty: number;
  /** null means a plain count ("2 eggs") */
  unit: Unit | null;
  /** the food, with brand, without the amount: "siggis vanilla" */
  food: string;
  /** true when the text had an explicit amount */
  explicit: boolean;
};

function parseNumberToken(tok: string): number | undefined {
  if (tok in UNICODE_FRACTIONS) return UNICODE_FRACTIONS[tok];
  const mixedUnicode = tok.match(/^(\d+)([½⅓⅔¼¾⅕⅛])$/);
  if (mixedUnicode) return Number(mixedUnicode[1]) + UNICODE_FRACTIONS[mixedUnicode[2]];
  const frac = tok.match(/^(\d+)\/(\d+)$/);
  if (frac && Number(frac[2]) !== 0) return Number(frac[1]) / Number(frac[2]);
  if (/^\d+(\.\d+)?$/.test(tok)) return Number(tok);
  const w = WORD_NUMBERS[tok.toLowerCase()];
  return w;
}

const FILLER_LEAD = /^(about|around|approx(?:imately)?|roughly|like|maybe|~)\s+/i;

/** Split "2 cups of brown rice" into { qty: 2, unit: cup, food: "brown rice" }. */
export function parseAmount(input: string): Amount {
  let text = input.trim().replace(FILLER_LEAD, "");
  // "150g" / "2x" / "1.5cups" -> separate number and word
  text = text.replace(/^(\d+(?:\.\d+)?|\d+\/\d+)(?=[a-zA-Z])/, "$1 ").replace(/^(\d+(?:\.\d+)?)\s*[x×]\s+/i, "$1 ");
  const tokens = text.split(/\s+/).filter(Boolean);

  let qty: number | undefined;
  let i = 0;
  const first = tokens[0] ? parseNumberToken(tokens[0]) : undefined;
  if (first !== undefined) {
    qty = first;
    i = 1;
    // "1 1/2", "half a", "a half"
    const second = tokens[1] ? parseNumberToken(tokens[1]) : undefined;
    if (second !== undefined && second < 1 && qty >= 1 && /\/|[½⅓⅔¼¾⅕⅛]/.test(tokens[1])) {
      qty += second;
      i = 2;
    } else if (tokens[0].toLowerCase() === "half" && /^(a|an)$/i.test(tokens[1] ?? "")) {
      i = 2;
    } else if (/^(a|an)$/i.test(tokens[0]) && tokens[1]?.toLowerCase() === "half") {
      qty = 0.5;
      i = 2;
    } else if (/^(a|an)$/i.test(tokens[0]) && tokens[1]?.toLowerCase() === "dozen") {
      qty = 12;
      i = 2;
    }
  }

  let unit: Unit | null = null;
  const unitWord = tokens[i]?.toLowerCase().replace(/\.$/, "");
  // A bare "c" or "l" only counts as a unit right after a number.
  if (unitWord && UNIT_WORDS[unitWord] && (qty !== undefined || unitWord.length > 1)) {
    const fl = unitWord === "fl" && tokens[i + 1]?.toLowerCase().startsWith("oz");
    unit = fl ? UNITS.floz : UNITS[UNIT_WORDS[unitWord]];
    i += fl ? 2 : 1;
  } else if (unitWord === "fl" && tokens[i + 1]?.toLowerCase().startsWith("oz")) {
    unit = UNITS.floz;
    i += 2;
  }
  if (tokens[i]?.toLowerCase() === "of") i++;

  const food = tokens.slice(i).join(" ").trim();
  return { qty: qty ?? 1, unit, food: food || (unit ? "" : input.trim()), explicit: qty !== undefined || unit !== null };
}

/** Read a saved portion like "about 1/2 cup", "2 × 1 large", "1½ of about 1 cup (150 g)". */
export function parsePortion(portion: string): { qty: number; unit: Unit | null; descriptor: string } {
  let text = portion.trim();
  let mult = 1;
  // "2 × rest" and "1½ of rest" multipliers (from earlier adjustments)
  for (;;) {
    const times = text.match(/^(\S+)\s*[×x]\s+(.+)$/i);
    const of = text.match(/^([\d½⅓⅔¼¾⅕⅛./]+)\s+of\s+(.+)$/i);
    const m = times ?? of;
    const n = m ? parseNumberToken(m[1].replace(/×$/, "")) : undefined;
    if (!m || n === undefined) break;
    mult *= n;
    text = m[2];
  }
  text = text.replace(/\(.*?\)/g, "").trim();
  const a = parseAmount(text);
  return { qty: a.qty * mult, unit: a.unit, descriptor: a.unit ? "" : a.food };
}

/** Grams in a saved portion, if it states them: "1 cup (150 g)" -> 150. */
export function gramsInPortion(portion: string): number | undefined {
  const m = portion.match(/(\d+(?:\.\d+)?)\s*g\b/);
  return m ? Number(m[1]) : undefined;
}

/**
 * How many times the saved portion the requested amount is, or null when it can't be
 * worked out safely (e.g. cups of a food saved only by the piece).
 */
export function amountFactor(
  requested: Pick<Amount, "qty" | "unit" | "explicit">,
  saved: { portion: string; grams?: number },
): number | null {
  if (!requested.explicit) return 1;
  const s = parsePortion(saved.portion);
  const r = requested;
  if (s.qty <= 0) return null;

  if (!r.unit) {
    // "2 eggs": two of whatever one saved unit is
    if (!s.unit || s.unit.kind === "count") return r.qty / s.qty;
    return r.qty; // "2 rice": two of the saved portion
  }
  if (r.unit.kind === "count") {
    if (!s.unit || s.unit.id === r.unit.id) return r.qty / s.qty;
    if (s.unit.kind === "count") return null;
    return r.qty;
  }
  if (r.unit.kind === "mass") {
    const reqGrams = r.qty * r.unit.base;
    if (s.unit?.kind === "mass") return reqGrams / (s.qty * s.unit.base);
    const g = saved.grams ?? gramsInPortion(saved.portion);
    return g ? reqGrams / g : null;
  }
  // volume
  if (s.unit?.kind === "volume") return (r.qty * r.unit.base) / (s.qty * s.unit.base);
  return null;
}

export function formatQty(n: number): string {
  const whole = Math.floor(n);
  const frac = n - whole;
  const fracs: [number, string][] = [[0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"]];
  const hit = fracs.find(([v]) => Math.abs(frac - v) < 0.02);
  if (frac < 0.02) return String(whole);
  if (hit) return `${whole || ""}${hit[1]}`;
  return String(Math.round(n * 10) / 10);
}

/** How to describe the amount eaten: "2 large", "150 g", "½ cup". */
export function describeAmount(requested: Pick<Amount, "qty" | "unit">, savedPortion: string): string {
  if (requested.unit) return `${formatQty(requested.qty)} ${requested.unit.label(requested.qty)}`;
  const s = parsePortion(savedPortion);
  if (!s.unit || s.unit.kind === "count") {
    const what = s.unit ? s.unit.label(requested.qty) : s.descriptor;
    return `${formatQty(requested.qty)}${what ? ` ${what}` : ""}`;
  }
  return `${formatQty(requested.qty)} × ${savedPortion}`;
}

/** Drop a trailing plural so "eggs" searches as "egg" (databases list foods in singular). */
export function singularFood(food: string): string {
  if (/(us|ss|is)$/i.test(food)) return food;
  return food.replace(/\b(\w{3,}?)(ies|es|s)$/i, (m, stem: string, suf: string) => {
    if (suf.toLowerCase() === "ies") return `${stem}y`;
    if (suf.toLowerCase() === "es" && /(ch|sh|x|o|s)$/i.test(stem)) return stem;
    if (/ss$/i.test(m)) return m;
    return suf.toLowerCase() === "es" ? `${stem}e` : stem;
  });
}
