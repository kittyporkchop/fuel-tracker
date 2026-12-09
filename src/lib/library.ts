import { type Amount, amountFactor, describeAmount, parseAmount, parsePortion } from "./quantity";
import { type LogEntry, type LoggedItem, roundMacros, scaleMacros } from "./types";

/** A food you've logged before, ready to re-add instantly without a lookup or AI call. */
export type SavedFood = {
  key: string;
  /** The most recent version you logged (its portion and macros). */
  item: LoggedItem;
  uses: number;
  lastUsed: string; // ISO
};

/** Lowercase, drop apostrophes and punctuation: "Siggi's Vanilla" -> "siggis vanilla". */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Simple English plural folding so "eggs" finds "egg" and "berries" finds "berry".
function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith("es") && /(ch|sh|x|s|o)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function words(s: string): string[] {
  return normalize(s).split(" ").filter(Boolean).map(stem);
}

export function foodKey(item: Pick<LoggedItem, "name" | "brand">): string {
  return `${normalize(item.name)}|${normalize(item.brand ?? "")}`;
}

/** Build the library from logged meals: one entry per distinct food, newest version kept. */
export function buildLibrary(entries: LogEntry[]): SavedFood[] {
  const byKey = new Map<string, SavedFood>();
  const sorted = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const e of sorted) {
    for (const item of e.items) {
      const key = foodKey(item);
      const prev = byKey.get(key);
      byKey.set(key, { key, item, uses: (prev?.uses ?? 0) + 1, lastUsed: e.createdAt });
    }
  }
  return [...byKey.values()].sort((a, b) => b.lastUsed.localeCompare(a.lastUsed));
}

// Filler words people type that shouldn't have to match a food name.
const FILLER = new Set(["a", "an", "the", "of", "with", "some", "about", "and", "my", "cup", "cups", "half", "bowl", "plate", "slice", "piece"]);

/**
 * Library foods matching a query. Every meaningful word in the query must start some word
 * of the food's name or brand. Ranked by how often and how recently you've had it.
 */
export function searchLibrary(library: SavedFood[], query: string, limit = 6): SavedFood[] {
  const q = words(query).filter((w) => !FILLER.has(w) && !/^\d+$/.test(w));
  if (q.length === 0) return [];
  const now = Date.now();
  const scored: { f: SavedFood; score: number }[] = [];
  for (const f of library) {
    const hay = [...words(f.item.name), ...words(f.item.brand ?? "")];
    if (!q.every((w) => hay.some((h) => h.startsWith(w)))) continue;
    const exactName = normalize(f.item.name) === normalize(query) ? 5 : 0;
    const days = (now - Date.parse(f.lastUsed)) / 86_400_000;
    scored.push({ f, score: exactName + Math.log2(1 + f.uses) * 2 - Math.min(days, 60) / 30 });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.f);
}

/** A saved food as a new log item for an amount ("2 eggs", "150 g"). Unknown conversions keep the saved portion. */
export function itemFromSaved(food: SavedFood, amount?: Pick<Amount, "qty" | "unit" | "explicit">): LoggedItem {
  const base = { ...food.item, id: crypto.randomUUID() };
  if (!amount?.explicit) return base;
  const factor = amountFactor(amount, food.item);
  if (factor === null || Math.abs(factor - 1) < 0.001) {
    return factor === null ? base : { ...base, portion: describeAmount(amount, food.item.portion) };
  }
  return {
    ...base,
    portion: describeAmount(amount, food.item.portion),
    grams: food.item.grams ? Math.round(food.item.grams * factor) : undefined,
    macros: roundMacros(scaleMacros(food.item.macros, factor)),
  };
}

/** The saved food shown as one unit ("1 large" rather than "2 × 1 large"). */
export function perUnit(food: SavedFood): LoggedItem {
  const p = parsePortion(food.item.portion);
  if (p.qty === 1 || (p.unit && p.unit.kind !== "count")) return food.item;
  return itemFromSaved(food, { qty: 1, unit: p.unit, explicit: true });
}

export type NoteMatch = { part: string; food: SavedFood; amount: Amount };

/**
 * Split a typed meal into parts ("2 eggs, toast and 1/2 cup siggis vanilla"), read each
 * part's amount, and find a saved food for the rest. Parts with no match, or whose amount
 * can't be converted (cups of something saved by the piece), are returned as unmatched so
 * the UI can offer a lookup.
 */
export function matchMealNote(library: SavedFood[], note: string): { matches: NoteMatch[]; unmatched: string[] } {
  const parts = note
    .split(/,|\+|\band\b|\bwith\b|\n|;/i)
    .map((p) => p.trim())
    .filter((p) => normalize(p).length > 1);
  const matches: NoteMatch[] = [];
  const unmatched: string[] = [];
  for (const part of parts) {
    const amount = parseAmount(part);
    const [best] = amount.food ? searchLibrary(library, amount.food, 1) : [];
    if (!best || amountFactor(amount, best.item) === null) {
      unmatched.push(part);
      continue;
    }
    if (!matches.some((m) => m.food.key === best.key)) matches.push({ part, food: best, amount });
  }
  return { matches, unmatched };
}
