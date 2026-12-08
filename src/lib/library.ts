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

const WORD_NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 };

/** A saved food as a new log item, multiplied by a count ("2 eggs" -> twice the saved egg). */
export function itemFromSaved(food: SavedFood, qty = 1): LoggedItem {
  const base = { ...food.item, id: crypto.randomUUID() };
  if (qty === 1) return base;
  return {
    ...base,
    portion: `${qty} × ${food.item.portion}`,
    grams: food.item.grams ? Math.round(food.item.grams * qty) : undefined,
    macros: roundMacros(scaleMacros(food.item.macros, qty)),
  };
}

/**
 * Split a typed meal into parts ("2 eggs, toast and siggi's vanilla") and find a library
 * match for each part. Parts with no match are returned so the UI can offer an AI lookup.
 */
export function matchMealNote(
  library: SavedFood[],
  note: string,
): { matches: { part: string; food: SavedFood; qty: number }[]; unmatched: string[] } {
  const parts = note
    .split(/,|\+|\band\b|\bwith\b|\n|;/i)
    .map((p) => p.trim())
    .filter((p) => normalize(p).length > 1);
  const matches: { part: string; food: SavedFood; qty: number }[] = [];
  const unmatched: string[] = [];
  for (const part of parts) {
    const [best] = searchLibrary(library, part, 1);
    const lead = part.match(/^(\d+(?:\.\d+)?|a|an|one|two|three|four)\b/i)?.[1].toLowerCase();
    const qty = lead ? (WORD_NUMBERS[lead] ?? parseFloat(lead)) : 1;
    if (best && !matches.some((m) => m.food.key === best.key)) {
      matches.push({ part, food: best, qty: qty > 0 && qty <= 12 ? qty : 1 });
    }
    else if (!best) unmatched.push(part);
  }
  return { matches, unmatched };
}
