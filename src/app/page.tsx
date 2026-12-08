"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ProgressSummary from "@/components/ProgressSummary";
import { getStore, shiftDate, todayISO } from "@/lib/store";
import { DEFAULT_GOALS, type Goals, type LogEntry, MEAL_SLOTS, totalOf } from "@/lib/types";

function dateLabel(iso: string) {
  const today = todayISO();
  if (iso === today) return "Today";
  if (iso === shiftDate(today, -1)) return "Yesterday";
  if (iso === shiftDate(today, 1)) return "Tomorrow";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export default function TodayPage() {
  const [date, setDate] = useState<string>(
    () => new URLSearchParams(window.location.search).get("date") ?? todayISO(),
  );
  const [goals, setGoals] = useState<Goals>(DEFAULT_GOALS);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const store = getStore();
    Promise.all([store.getGoals(), store.listEntries(date)]).then(
      ([g, e]) => {
        if (cancelled) return;
        setGoals(g);
        setEntries(e);
        setError("");
      },
      (err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Couldn't load your log.");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [date, version]);

  async function remove(id: string) {
    if (!confirm("Remove this meal?")) return;
    await getStore().deleteEntry(id);
    setVersion((v) => v + 1);
  }

  const eaten = totalOf(entries.flatMap((e) => e.items));

  return (
    <main>
      <header className="flex items-center justify-between">
        <button onClick={() => setDate(shiftDate(date, -1))} className="rounded-full p-2 text-xl text-muted" aria-label="Previous day">‹</button>
        <h1 className="text-lg font-semibold">{dateLabel(date)}</h1>
        <div className="flex items-center">
          <button onClick={() => setDate(shiftDate(date, 1))} className="rounded-full p-2 text-xl text-muted" aria-label="Next day">›</button>
          <Link href="/goals" className="ml-1 rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-line">Goals</Link>
        </div>
      </header>

      <div className="mt-4">
        <ProgressSummary eaten={eaten} goals={goals} />
      </div>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="mt-6 space-y-5">
        {MEAL_SLOTS.map((slot) => {
          const meals = entries.filter((e) => e.meal === slot);
          const kcal = Math.round(totalOf(meals.flatMap((m) => m.items)).calories);
          return (
            <section key={slot}>
              <div className="flex items-baseline justify-between">
                <h2 className="font-semibold capitalize">{slot}</h2>
                <span className="text-sm text-muted tabular-nums">{kcal > 0 ? `${kcal} kcal` : ""}</span>
              </div>
              <div className="mt-2 space-y-2">
                {meals.map((m) => {
                  const t = totalOf(m.items);
                  return (
                    <div key={m.id} className="rounded-2xl bg-card p-4 ring-1 ring-line">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium">{m.title || m.items.map((i) => i.name).join(", ")}</p>
                          <p className="mt-0.5 text-xs text-muted tabular-nums">
                            {Math.round(t.calories)} kcal · P {Math.round(t.protein)} · C {Math.round(t.carbs)} · F {Math.round(t.fat)} · Fiber {Math.round(t.fiber)}
                          </p>
                        </div>
                        <button onClick={() => remove(m.id)} className="shrink-0 px-1 text-sm text-muted" aria-label="Remove meal">✕</button>
                      </div>
                      {m.items.length > 1 && (
                        <ul className="mt-2 space-y-0.5 text-sm text-muted">
                          {m.items.map((i) => (
                            <li key={i.id} className="flex justify-between gap-2">
                              <span className="truncate">{i.name} <span className="text-xs">({i.portion})</span></span>
                              <span className="shrink-0 tabular-nums">{Math.round(i.macros.calories)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
                <Link
                  href={`/add?meal=${slot}&date=${date}`}
                  className="block rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-muted"
                >
                  + Add {slot}
                </Link>
              </div>
            </section>
          );
        })}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 mx-auto flex max-w-xl gap-3 bg-gradient-to-t from-paper via-paper to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6">
        <Link href={`/add?date=${date}&mode=scan`} className="flex-1 rounded-2xl bg-accent py-4 text-center font-semibold text-white shadow-lg">
          📷 Scan food
        </Link>
        <Link href={`/add?date=${date}&mode=search`} className="flex-1 rounded-2xl bg-ink py-4 text-center font-semibold text-white shadow-lg">
          🔍 Search
        </Link>
      </div>
    </main>
  );
}
