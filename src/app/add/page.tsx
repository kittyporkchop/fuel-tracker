"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import ReviewList, { applyFactor, type ReviewItem, toReviewItem } from "@/components/ReviewList";
import ScanPanel from "@/components/ScanPanel";
import SearchPanel from "@/components/SearchPanel";
import { foodKey } from "@/lib/library";
import { getStore, guessMeal, todayISO } from "@/lib/store";
import { type LoggedItem, type MealAnalysis, type MealSlot, MEAL_SLOTS } from "@/lib/types";

type Mode = "scan" | "search";

export default function AddPage() {
  const router = useRouter();
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const [mode, setMode] = useState<Mode>(params.get("mode") === "search" ? "search" : "scan");
  const date = params.get("date") ?? todayISO();
  const [meal, setMeal] = useState<MealSlot>(() => {
    const m = params.get("meal") as MealSlot | null;
    return m && MEAL_SLOTS.includes(m) ? m : guessMeal();
  });
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [title, setTitle] = useState("");
  const [feedback, setFeedback] = useState<{ portionCheck?: string; notes?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const addedKeys = new Set(items.map((r) => foodKey(r.item)));

  function onAnalysis(a: MealAnalysis) {
    setItems((cur) => [...cur, ...a.items.map(toReviewItem)]);
    if (!title) setTitle(a.title);
    setFeedback(a.portionCheck || a.notes ? { portionCheck: a.portionCheck, notes: a.notes } : null);
  }

  function onAdd(item: LoggedItem) {
    setItems((cur) => [...cur, toReviewItem(item)]);
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      await getStore().saveEntry({
        id: crypto.randomUUID(),
        date,
        meal,
        title: title.trim() || undefined,
        items: items.map(applyFactor),
        createdAt: new Date().toISOString(),
      });
      router.push(date === todayISO() ? "/" : `/?date=${date}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
      setSaving(false);
    }
  }

  return (
    <main>
      <header className="flex items-center justify-between">
        <Link href={date === todayISO() ? "/" : `/?date=${date}`} className="rounded-full p-2 text-muted" aria-label="Back">
          ← Back
        </Link>
        <select
          value={meal}
          onChange={(e) => setMeal(e.target.value as MealSlot)}
          className="rounded-full bg-card px-3 py-1.5 text-sm font-medium capitalize ring-1 ring-line"
        >
          {MEAL_SLOTS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </header>

      <div className="mt-4 grid grid-cols-2 rounded-2xl bg-ink/5 p-1">
        {(["scan", "search"] as Mode[]).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`rounded-xl py-2 text-sm font-semibold ${mode === m ? "bg-card shadow-sm" : "text-muted"}`}
          >
            {m === "scan" ? "📷 Scan or describe" : "🔍 Search"}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {mode === "scan" ? (
          <ScanPanel onResult={onAnalysis} onAdd={onAdd} addedKeys={addedKeys} />
        ) : (
          <SearchPanel onAdd={onAdd} addedKeys={addedKeys} />
        )}
      </div>

      {items.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Review</h2>
          <p className="text-sm text-muted">Adjust any portion, then save.</p>

          {feedback?.portionCheck && (
            <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <span className="font-semibold">Portion check:</span> {feedback.portionCheck}
            </p>
          )}
          {feedback?.notes && <p className="mt-2 px-1 text-xs text-muted">{feedback.notes}</p>}

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Meal name (optional)"
            className="mt-3 w-full rounded-xl border border-line bg-card px-4 py-2.5"
          />
          <div className="mt-3">
            <ReviewList items={items} onChange={setItems} />
          </div>
          {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <div className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-xl bg-gradient-to-t from-paper via-paper to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6">
            <button
              onClick={save}
              disabled={saving}
              className="w-full rounded-2xl bg-ink py-4 font-semibold text-white shadow-lg disabled:opacity-60"
            >
              {saving ? "Saving…" : `Save to ${meal}`}
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
