"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CameraIcon,
  ChevronLeft,
  ChevronRight,
  CookieIcon,
  MoonIcon,
  PlusIcon,
  SearchIcon,
  SlidersIcon,
  SunIcon,
  SunriseIcon,
  XIcon,
} from "@/components/Icons";
import ProgressSummary from "@/components/ProgressSummary";
import { getStore, shiftDate, todayISO } from "@/lib/store";
import { DEFAULT_GOALS, type Goals, type LogEntry, type MealSlot, MEAL_SLOTS, totalOf } from "@/lib/types";

const MEAL_STYLE: Record<MealSlot, { icon: typeof SunIcon; color: string; label: string }> = {
  breakfast: { icon: SunriseIcon, color: "var(--color-peach)", label: "Breakfast" },
  lunch: { icon: SunIcon, color: "var(--color-butter)", label: "Lunch" },
  dinner: { icon: MoonIcon, color: "var(--color-lavender)", label: "Dinner" },
  snack: { icon: CookieIcon, color: "var(--color-mint)", label: "Snacks" },
};

function dateTitle(iso: string) {
  const today = todayISO();
  if (iso === today) return "Today";
  if (iso === shiftDate(today, -1)) return "Yesterday";
  if (iso === shiftDate(today, 1)) return "Tomorrow";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "long" });
}

function dateSub(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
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
  const isToday = date === todayISO();

  return (
    <main>
      <header className="flex items-start justify-between pt-2">
        <div>
          <p className="text-sm text-muted">{isToday ? greeting() : dateSub(date)}</p>
          <div className="mt-0.5 flex items-center gap-1">
            <button
              onClick={() => setDate(shiftDate(date, -1))}
              className="-ml-2 grid h-9 w-9 place-items-center rounded-full text-muted active:bg-surface-2"
              aria-label="Previous day"
            >
              <ChevronLeft />
            </button>
            <h1 className="text-[1.75rem] font-semibold tracking-tight">{dateTitle(date)}</h1>
            <button
              onClick={() => setDate(shiftDate(date, 1))}
              className="grid h-9 w-9 place-items-center rounded-full text-muted active:bg-surface-2"
              aria-label="Next day"
            >
              <ChevronRight />
            </button>
          </div>
        </div>
        <Link
          href="/goals"
          className="mt-1 grid h-11 w-11 place-items-center rounded-2xl border border-line bg-surface text-pink"
          aria-label="Goals and settings"
        >
          <SlidersIcon />
        </Link>
      </header>

      <div className="mt-5 rise">
        <ProgressSummary eaten={eaten} goals={goals} />
      </div>

      {error && <p className="mt-4 rounded-2xl border border-pink/30 bg-pink/10 p-3 text-sm text-pink">{error}</p>}

      <div className="mt-7 space-y-6">
        {MEAL_SLOTS.map((slot) => {
          const style = MEAL_STYLE[slot];
          const Icon = style.icon;
          const meals = entries.filter((e) => e.meal === slot);
          const kcal = Math.round(totalOf(meals.flatMap((m) => m.items)).calories);
          return (
            <section key={slot}>
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="grid h-8 w-8 place-items-center rounded-xl"
                    style={{ background: `color-mix(in srgb, ${style.color} 16%, transparent)`, color: style.color }}
                  >
                    <Icon size={17} />
                  </span>
                  <h2 className="font-semibold">{style.label}</h2>
                </div>
                <span className="text-sm tabular-nums text-muted">{kcal > 0 ? `${kcal} kcal` : ""}</span>
              </div>

              <div className="space-y-2">
                {meals.map((m) => {
                  const t = totalOf(m.items);
                  return (
                    <div key={m.id} className="card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium leading-snug">{m.title || m.items.map((i) => i.name).join(", ")}</p>
                          <p className="mt-1 text-xs tabular-nums text-muted">
                            <span className="font-semibold text-text">{Math.round(t.calories)} kcal</span>
                            <span className="text-protein"> · P {Math.round(t.protein)}</span>
                            <span className="text-carbs"> · C {Math.round(t.carbs)}</span>
                            <span className="text-fat"> · F {Math.round(t.fat)}</span>
                            <span className="text-fiber"> · Fb {Math.round(t.fiber)}</span>
                          </p>
                        </div>
                        <button
                          onClick={() => remove(m.id)}
                          className="-mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-faint active:bg-surface-2"
                          aria-label="Remove meal"
                        >
                          <XIcon size={16} />
                        </button>
                      </div>
                      {m.items.length > 1 && (
                        <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
                          {m.items.map((i) => (
                            <li key={i.id} className="flex justify-between gap-3">
                              <span className="truncate text-muted">
                                <span className="text-text/90">{i.name}</span> · {i.portion}
                              </span>
                              <span className="shrink-0 tabular-nums text-muted">{Math.round(i.macros.calories)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
                <Link
                  href={`/add?meal=${slot}&date=${date}`}
                  className="flex items-center gap-2 rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-muted active:bg-surface"
                >
                  <PlusIcon size={16} /> Add {slot === "snack" ? "a snack" : slot}
                </Link>
              </div>
            </section>
          );
        })}
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <div className="flex gap-2 rounded-[1.6rem] border border-line bg-surface/80 p-2 backdrop-blur-xl">
          <Link href={`/add?date=${date}&mode=scan`} className="btn-primary flex-[1.4] py-3.5">
            <CameraIcon /> Scan food
          </Link>
          <Link href={`/add?date=${date}&mode=search`} className="btn-secondary flex-1 py-3.5">
            <SearchIcon /> Search
          </Link>
        </div>
      </nav>
    </main>
  );
}
