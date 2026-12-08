"use client";

import { useEffect, useState } from "react";
import { searchFood } from "@/lib/client";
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

function MatchRow({ m, onAdd }: { m: FoodMatch; onAdd: (item: LoggedItem) => void }) {
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState<"serving" | "g">("serving");
  const [amount, setAmount] = useState(1);
  const preview = itemFromMatch(m, amount || 0, unit);

  return (
    <div className="rounded-2xl bg-card ring-1 ring-line">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-start justify-between gap-3 p-4 text-left">
        <div className="min-w-0">
          <p className="font-medium">{m.name}</p>
          <p className="text-xs text-muted">
            {m.brand ? `${m.brand} · ` : ""}
            {m.serving} · {m.source === "usda" ? "USDA" : "Open Food Facts"}
          </p>
        </div>
        <div className="shrink-0 text-right text-sm tabular-nums">
          <p className="font-semibold">{Math.round(m.perServing.calories)}</p>
          <p className="text-xs text-muted">P {Math.round(m.perServing.protein)}</p>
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
              value={amount}
              onChange={(e) => setAmount(parseFloat(e.target.value))}
              className="w-24 rounded-xl border border-line px-3 py-2"
            />
            <div className="flex rounded-xl ring-1 ring-line">
              <button
                onClick={() => { setUnit("serving"); setAmount(1); }}
                className={`rounded-l-xl px-3 py-2 text-sm ${unit === "serving" ? "bg-ink text-white" : ""}`}
              >
                servings
              </button>
              {m.per100g && (
                <button
                  onClick={() => { setUnit("g"); setAmount(m.servingGrams ?? 100); }}
                  className={`rounded-r-xl px-3 py-2 text-sm ${unit === "g" ? "bg-ink text-white" : ""}`}
                >
                  grams
                </button>
              )}
            </div>
          </div>
          <p className="mt-2 text-sm tabular-nums text-muted">
            {Math.round(preview.macros.calories)} kcal · P {Math.round(preview.macros.protein)} · C {Math.round(preview.macros.carbs)} · F {Math.round(preview.macros.fat)} · Fiber {Math.round(preview.macros.fiber)}
          </p>
          <button
            disabled={!amount || amount <= 0}
            onClick={() => { onAdd(preview); setOpen(false); setAmount(1); setUnit("serving"); }}
            className="mt-3 w-full rounded-xl bg-accent py-2.5 font-semibold text-white disabled:opacity-50"
          >
            Add
          </button>
        </div>
      )}
    </div>
  );
}

export default function SearchPanel({ onAdd }: { onAdd: (item: LoggedItem) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<FoodMatch[]>([]);
  const [recent, setRecent] = useState<LoggedItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getStore().recentItems(15).then(setRecent).catch(() => {});
  }, []);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        setResults(await searchFood(query, ctrl.signal));
        setError("");
      } catch (e) {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : "Search failed.");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 400);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  const active = q.trim().length >= 2;
  const shown = active ? results : [];

  return (
    <div className="space-y-3">
      <input
        autoFocus
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search foods: egg, Siggi's vanilla, banana…"
        className="w-full rounded-2xl border border-line bg-card px-4 py-3"
      />
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {active && loading && <p className="text-sm text-muted">Searching…</p>}

      {q.trim().length < 2 && recent.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-medium text-muted">Recent: tap to add again</h3>
          <div className="flex flex-wrap gap-2">
            {recent.map((r) => (
              <button
                key={r.id}
                onClick={() => onAdd({ ...r, id: crypto.randomUUID() })}
                className="rounded-full bg-card px-3 py-1.5 text-sm ring-1 ring-line"
              >
                {r.name} <span className="text-muted">· {Math.round(r.macros.calories)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        {shown.map((m) => (
          <MatchRow key={m.id} m={m} onAdd={onAdd} />
        ))}
      </div>
      {!loading && active && results.length === 0 && !error && (
        <p className="text-sm text-muted">No matches. Try the Scan tab and just describe it in words.</p>
      )}
    </div>
  );
}
