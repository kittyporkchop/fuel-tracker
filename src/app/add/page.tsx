"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CameraIcon, ChevronLeft, SearchIcon } from "@/components/Icons";
import ReviewList, { applyFactor, type ReviewItem, toReviewItem } from "@/components/ReviewList";
import ScanPanel from "@/components/ScanPanel";
import SearchPanel from "@/components/SearchPanel";
import { foodKey } from "@/lib/library";
import { getStore, guessMeal, todayISO } from "@/lib/store";
import { type LoggedItem, type MealAnalysis, type MealSlot, MEAL_SLOTS } from "@/lib/types";

type Mode = "scan" | "search";

/** Next keeps this page's state alive after you leave it, so key it to start fresh on each visit. */
export default function AddPage() {
  const { bfcacheId } = useRouter();
  return (
    <Suspense>
      <AddFood key={bfcacheId} />
    </Suspense>
  );
}

function AddFood() {
  const router = useRouter();
  // Not window.location: it still holds the previous page's URL during a navigation.
  const params = useSearchParams();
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
  const back = date === todayISO() ? "/" : `/?date=${date}`;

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
      // Going back in the browser restores this page, so don't leave the saved meal in it.
      setItems([]);
      setTitle("");
      setFeedback(null);
      setSaving(false);
      router.push(back);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
      setSaving(false);
    }
  }

  return (
    <main className={items.length ? "pb-24" : ""}>
      <header className="flex items-center justify-between pt-2">
        <Link href={back} className="-ml-2 flex items-center gap-1 rounded-full py-2 pl-1 pr-3 text-muted" aria-label="Back">
          <ChevronLeft /> Back
        </Link>
        <h1 className="text-lg font-semibold">Add food</h1>
        <span className="w-16" />
      </header>

      <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1">
        {MEAL_SLOTS.map((s) => (
          <button
            key={s}
            onClick={() => setMeal(s)}
            className={`chip capitalize ${meal === s ? "chip-on font-semibold" : ""}`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 rounded-2xl border border-line bg-surface p-1">
        {([
          { m: "scan" as const, label: "Scan or type", Icon: CameraIcon },
          { m: "search" as const, label: "Search", Icon: SearchIcon },
        ]).map(({ m, label, Icon }) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition ${
              mode === m ? "bg-surface-2 text-text shadow-sm" : "text-muted"
            }`}
          >
            <Icon size={17} className={mode === m ? "text-pink" : ""} /> {label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {mode === "scan" ? (
          <ScanPanel onResult={onAnalysis} onAdd={onAdd} addedKeys={addedKeys} />
        ) : (
          <SearchPanel onAdd={onAdd} addedKeys={addedKeys} />
        )}
      </div>

      {items.length > 0 && (
        <section className="mt-9">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-semibold tracking-tight">Review</h2>
            <p className="text-sm text-muted">Adjust, then save</p>
          </div>

          {feedback?.portionCheck && (
            <p className="mt-3 rounded-2xl border border-butter/25 bg-butter/[0.08] px-4 py-3 text-sm">
              <span className="font-semibold text-butter">Portion check · </span>
              {feedback.portionCheck}
            </p>
          )}
          {feedback?.notes && <p className="mt-2 px-1 text-xs text-muted">{feedback.notes}</p>}

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Name this meal (optional)"
            className="field mt-3"
          />
          <div className="mt-3">
            <ReviewList items={items} onChange={setItems} />
          </div>
          {error && <p className="mt-3 rounded-2xl border border-pink/30 bg-pink/10 p-3 text-sm text-pink">{error}</p>}

          <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <div className="rounded-[1.6rem] border border-line bg-surface/80 p-2 backdrop-blur-xl">
              <button onClick={save} disabled={saving} className="btn-primary w-full py-3.5">
                {saving ? "Saving…" : `Save to ${meal}`}
              </button>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
