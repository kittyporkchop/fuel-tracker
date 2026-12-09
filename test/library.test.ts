import { describe, expect, it } from "vitest";
import { buildLibrary, itemFromSaved, matchMealNote, searchLibrary } from "@/lib/library";
import type { LogEntry, LoggedItem } from "@/lib/types";

const item = (name: string, brand: string | undefined, kcal: number, portion = "1 serving"): LoggedItem => ({
  id: name, name, brand, source: "usda", portion, grams: 50,
  macros: { calories: kcal, protein: 6, carbs: 1, fat: 5, fiber: 0 },
});
const entry = (id: string, at: string, items: LoggedItem[]): LogEntry => ({ id, date: at.slice(0, 10), meal: "breakfast", items, createdAt: at });

const entries = [
  entry("1", "2026-12-01T08:00:00Z", [item("Egg, whole, cooked", undefined, 70, "1 large"), item("Vanilla skyr", "Siggi's", 110)]),
  entry("2", "2026-12-05T08:00:00Z", [item("Egg, whole, cooked", undefined, 78, "1 large")]),
  entry("3", "2026-12-06T12:00:00Z", [item("Brown rice", undefined, 160)]),
];

describe("food library", () => {
  const lib = buildLibrary(entries);

  it("keeps one entry per food with the newest version and a use count", () => {
    expect(lib).toHaveLength(3);
    const egg = lib.find((f) => f.item.name.startsWith("Egg"))!;
    expect(egg.uses).toBe(2);
    expect(egg.item.macros.calories).toBe(78);
    expect(lib[0].item.name).toBe("Brown rice"); // most recent first
  });

  it("matches brand and plural spellings", () => {
    expect(searchLibrary(lib, "siggis vanilla")[0].item.brand).toBe("Siggi's");
    expect(searchLibrary(lib, "Siggi's")[0].item.name).toBe("Vanilla skyr");
    expect(searchLibrary(lib, "eggs")[0].item.name).toBe("Egg, whole, cooked");
    expect(searchLibrary(lib, "pizza")).toHaveLength(0);
  });

  it("splits a typed meal and reads counts", () => {
    const { matches, unmatched } = matchMealNote(lib, "2 eggs, siggis vanilla and a croissant");
    expect(matches.map((m) => [m.food.item.name, m.amount.qty])).toEqual([
      ["Egg, whole, cooked", 2],
      ["Vanilla skyr", 1],
    ]);
    expect(unmatched).toEqual(["a croissant"]);
  });

  it("scales a saved food by its count", () => {
    const egg = lib.find((f) => f.item.name.startsWith("Egg"))!;
    const two = itemFromSaved(egg, { qty: 2, unit: null, explicit: true });
    expect(two.macros.calories).toBe(156);
    expect(two.portion).toBe("2 large");
    expect(two.grams).toBe(100);
    expect(two.id).not.toBe(egg.item.id);
  });
});
