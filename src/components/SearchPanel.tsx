"use client";

import { useEffect, useState } from "react";
import FoodChips from "@/components/FoodChips";
import { SearchIcon } from "@/components/Icons";
import UnlockPrompt from "@/components/UnlockPrompt";
import { NEEDS_ACCESS_CODE, searchFood } from "@/lib/client";
import { type SavedFood, searchLibrary } from "@/lib/library";
import { type Amount, parseAmount, singularFood } from "@/lib/quantity";
import { getStore } from "@/lib/store";
import { type FoodMatch, type LoggedItem, roundMacros, scaleMacros } from "@/lib/types";

function itemFromMatch(m: FoodMatch, amount: number, unit: "serving" | "g"): LoggedItem {
  const useGrams = unit === "g" && m.per100g;
  const macros = useGrams ? scaleMacros(m.per100g!, amount / 100) : scaleMacros(m.perServing, amount);
  const portion = useGrams ? `${amount} g` : `${amount === 1 ? "" : `${amount} × `}${m.serving}`;
  return {
    id: crypto.randomUUID(),
    name: m.name,
    brand: m.brand,
    source: m.source,
    sourceUrl: m.sourceUrl,
    portion,
    grams: useGrams ? amount : m.servingGrams ? Math.round(m.servingGrams * amount) : undefined,
    macros: roundMacros(macros),
  };
}

/** Starting amount for a database result from what was typed: "2 eggs" -> 2 servings, "150 g" -> 150 g. */
function startingAmount(m: FoodMatch, typed: Amount): { amount: number; unit: "serving" | "g" } {
  if (typed.explicit && typed.unit?.kind === "mass" && m.per100g) {
    return { amount: Math.round(typed.qty * typed.unit.base), unit: "g" };
  }
  if (typed.explicit && (!typed.unit || typed.unit.kind === "count")) return { amount: typed.qty, unit: "serving" };
  return { amount: 1, unit: "serving" };
}

function MatchRow({ m, typed, onAdd }: { m: FoodMatch; typed: Amount; onAdd: (item: LoggedItem) => void }) {
  const start = startingAmount(m, typed);
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState<"serving" | "g">(start.unit);
  const [amount, setAmount] = useState(start.amount);
  const preview = itemFromMatch(m, amount || 0, unit);

  return (
    <div className={`card overflow-hidden transition ${open ? "border-pink/40" : ""}`}>
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 p-4 text-left">
        <div className="min-w-0">
          <p className="truncate font-medium">{m.name}</p>
          <p className="truncate text-xs text-muted">
            {m.brand ? `${m.brand} · ` : ""}
            {m.serving}
          </p>
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <p className="font-semibold">{Math.round(m.perServing.calories)}</p>
          <p className="text-[11px] text-protein">P {Math.round(m.perServing.protein)}</p>
        </div>
      </button>
      {open && (
        <div className="border-t border-line p-4">
          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step={unit === "g" ? 10 : 0.5}
              value={Number.isNaN(amount) ? "" : amount}
              onChange={(e) => setAmount(parseFloat(e.target.value))}
              className="field w-24 py-2.5"
            />
            <div className="flex rounded-2xl bg-surface-2 p-1">
              <button
                onClick={() => { setUnit("serving"); setAmount(1); }}
                className={`rounded-xl px-3 py-1.5 text-sm ${unit === "serving" ? "bg-pink font-semibold text-pink-ink" : "text-muted"}`}
              >
                servings
              </button>
              {m.per100g && (
                <button
                  onClick={() => { setUnit("g"); setAmount(m.servingGrams ?? 100); }}
                  className={`rounded-xl px-3 py-1.5 text-sm ${unit === "g" ? "bg-pink font-semibold text-pink-ink" : "text-muted"}`}
                >
                  grams
                </button>
              )}
            </div>
          </div>
          <p className="mt-3 text-sm tabular-nums">
            <span className="font-semibold">{Math.round(preview.macros.calories)} kcal</span>
            <span className="text-protein"> · P {Math.round(preview.macros.protein)}</span>
            <span className="text-carbs"> · C {Math.round(preview.macros.carbs)}</span>
            <span className="text-fat"> · F {Math.round(preview.macros.fat)}</span>
          </p>
          <button
            disabled={!amount || amount <= 0}
            onClick={() => { onAdd(preview); setOpen(false); }}
            className="btn-primary mt-3 w-full py-3"
          >
            Add
          </button>
        </div>
      )}
    </div>
  );
}

export default function SearchPanel({ onAdd, addedKeys }: { onAdd: (item: LoggedItem) => void; addedKeys?: Set<string> }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<FoodMatch[]>([]);
  const [library, setLibrary] = useState<SavedFood[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    getStore().foodLibrary().then(setLibrary, () => {});
  }, []);

  // "2 eggs" searches for "egg"; the 2 becomes the starting amount.
  const typed = parseAmount(q);
  const term = singularFood(typed.food.trim());

  useEffect(() => {
    if (term.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        setResults(await searchFood(term, ctrl.signal));
        setError("");
      } catch (e) {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : "Search failed.");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [term, retry]);

  const active = term.length >= 2;
  const shown = active ? results : [];
  const mine = active
    ? searchLibrary(library, typed.food, 6).map((food) => ({ food, amount: typed }))
    : library.slice(0, 12).map((food) => ({ food }));

  return (
    <div className="space-y-4">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint" />
        <input
          autoFocus
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="2 eggs, 150 g chicken, Siggi's vanilla…"
          className="field pl-11"
        />
      </div>

      {error === NEEDS_ACCESS_CODE ? (
        <UnlockPrompt onUnlocked={() => { setError(""); setRetry((r) => r + 1); }} />
      ) : (
        error && <p className="rounded-2xl border border-pink/30 bg-pink/10 p-3 text-sm text-pink">{error}</p>
      )}

      {mine.length > 0 && (
        <div>
          <p className="label mb-2">{active ? "Your foods · instant" : "Your foods"}</p>
          <FoodChips foods={mine} onAdd={onAdd} added={addedKeys} />
        </div>
      )}

      {active && (shown.length > 0 || loading) && (
        <p className="label pt-1">Food databases{loading ? " · searching…" : ""}</p>
      )}
      <div className="space-y-2">
        {shown.map((m) => (
          <MatchRow key={`${m.id}-${typed.qty}-${typed.unit?.id ?? ""}`} m={m} typed={typed} onAdd={onAdd} />
        ))}
      </div>
      {!loading && active && results.length === 0 && mine.length === 0 && !error && (
        <p className="text-sm text-muted">No matches. Try the Scan tab and type what you ate instead.</p>
      )}
    </div>
  );
}
