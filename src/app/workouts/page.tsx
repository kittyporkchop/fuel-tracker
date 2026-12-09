"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ChatIcon,
  CheckIcon,
  ClockIcon,
  DumbbellIcon,
  FlameIcon,
  HeartIcon,
  ImageIcon,
  MinusIcon,
  PlusIcon,
  SparkleIcon,
  TrashIcon,
} from "@/components/Icons";
import { daysBetween, exerciseSummary, setLabel, workoutProgress } from "@/lib/coach-logic";
import { deleteWorkout, listWorkouts, saveWorkout } from "@/lib/coach-store";
import type { Workout, WorkoutKind } from "@/lib/coach-types";
import { shiftDate, todayISO } from "@/lib/store";

const KIND_COLOR: Record<WorkoutKind, string> = {
  strength: "var(--color-pink)",
  cardio: "var(--color-sky)",
  climbing: "var(--color-peach)",
  mobility: "var(--color-mint)",
  other: "var(--color-lavender)",
};

const PLAN_ASK = "What should I do for my workout today?";

function dayLabel(iso: string) {
  const today = todayISO();
  const diff = daysBetween(iso, today);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff === -1) return "Tomorrow";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function Stats({ w }: { w: Workout }) {
  const items = [
    w.durationMin && { icon: ClockIcon, text: `${Math.round(w.durationMin)} min` },
    w.calories && { icon: FlameIcon, text: `${Math.round(w.calories)} kcal` },
    w.avgHr && { icon: HeartIcon, text: `${Math.round(w.avgHr)} avg bpm` },
    w.distanceMi && { icon: null, text: `${w.distanceMi} mi` },
  ].filter(Boolean) as { icon: typeof ClockIcon | null; text: string }[];
  if (!items.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
      {items.map(({ icon: Icon, text }) => (
        <span key={text} className="flex items-center gap-1 tabular-nums">
          {Icon && <Icon size={13} />} {text}
        </span>
      ))}
    </div>
  );
}

function WeekStrip({ workouts }: { workouts: Workout[] }) {
  const today = todayISO();
  const [y, m, d] = today.split("-").map(Number);
  const offset = (new Date(y, m - 1, d).getDay() + 6) % 7; // Monday first
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(today, i - offset));
  return (
    <div className="card mt-5 grid grid-cols-7 gap-1 p-3">
      {days.map((iso) => {
        const done = workouts.filter((w) => w.date === iso && w.status !== "planned");
        const [yy, mm, dd] = iso.split("-").map(Number);
        const isToday = iso === today;
        return (
          <div key={iso} className="flex flex-col items-center gap-1.5">
            <span className={`text-[11px] ${isToday ? "font-semibold text-pink" : "text-faint"}`}>
              {new Date(yy, mm - 1, dd).toLocaleDateString(undefined, { weekday: "narrow" })}
            </span>
            <span
              className={`grid h-9 w-9 place-items-center rounded-full text-sm tabular-nums ${
                isToday ? "ring-2 ring-pink/60" : ""
              }`}
              style={
                done.length
                  ? { background: KIND_COLOR[done[0].kind], color: "var(--color-pink-ink)", fontWeight: 600 }
                  : { background: "var(--color-surface-2)", color: "var(--color-muted)" }
              }
            >
              {dd}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Stepper({ label, value, step, onChange }: { label: string; value: number | null; step: number; onChange: (n: number | null) => void }) {
  return (
    <div className="flex-1">
      <p className="label mb-1.5 text-center">{label}</p>
      <div className="flex items-center justify-between rounded-2xl border border-line bg-surface-2 p-1">
        <button
          onClick={() => onChange(Math.max(0, (value ?? 0) - step) || null)}
          className="grid h-10 w-10 place-items-center rounded-xl text-muted active:bg-surface"
          aria-label={`Less ${label}`}
        >
          <MinusIcon size={18} />
        </button>
        <span className="text-lg font-semibold tabular-nums">{value ?? "–"}</span>
        <button
          onClick={() => onChange((value ?? 0) + step)}
          className="grid h-10 w-10 place-items-center rounded-xl text-muted active:bg-surface"
          aria-label={`More ${label}`}
        >
          <PlusIcon size={18} />
        </button>
      </div>
    </div>
  );
}

/** Today's workout: every set is pre-filled; tap a set to adjust it or check it off. */
function ActiveWorkout({ workout, onChange }: { workout: Workout; onChange: (w: Workout) => void }) {
  const [selected, setSelected] = useState<{ ex: number; set: number } | null>(null);
  const { done, total } = workoutProgress(workout);
  const color = KIND_COLOR[workout.kind];

  function patchSet(ex: number, set: number, patch: Partial<Workout["exercises"][number]["sets"][number]>) {
    const exercises = workout.exercises.map((e, i) =>
      i !== ex ? e : { ...e, sets: e.sets.map((s, j) => (j === set ? { ...s, ...patch } : s)) },
    );
    const anyDone = exercises.some((e) => e.sets.some((s) => s.done));
    onChange({ ...workout, exercises, status: workout.status === "planned" && anyDone ? "in_progress" : workout.status });
  }

  function toggle(ex: number, set: number) {
    const s = workout.exercises[ex].sets[set];
    patchSet(ex, set, { done: !s.done });
    // Jump to the next open set so the next tap is one tap.
    if (!s.done) {
      const flat = workout.exercises.flatMap((e, i) => e.sets.map((_, j) => ({ ex: i, set: j })));
      const at = flat.findIndex((p) => p.ex === ex && p.set === set);
      const next = flat.slice(at + 1).find((p) => !workout.exercises[p.ex].sets[p.set].done);
      setSelected(next ?? null);
    }
  }

  return (
    <div className="card overflow-hidden rise">
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em]" style={{ color }}>
              {workout.status === "planned" ? "Today's plan" : "In progress"}
            </p>
            <h2 className="mt-1 text-lg font-semibold leading-snug">{workout.title}</h2>
          </div>
          <span className="shrink-0 rounded-full bg-surface-2 px-2.5 py-1 text-xs tabular-nums text-muted">
            {done}/{total} sets
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${total ? (done / total) * 100 : 0}%`, background: `linear-gradient(90deg, ${color}, var(--color-lavender))` }}
          />
        </div>
        {workout.notes && <p className="mt-3 text-sm text-muted">{workout.notes}</p>}
      </div>

      <ul className="divide-y divide-line border-t border-line">
        {workout.exercises.map((e, ei) => (
          <li key={ei} className="px-4 py-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-medium">{e.name}</p>
              <p className="shrink-0 text-xs text-muted">{exerciseSummary(e.sets)}</p>
            </div>
            {e.note && <p className="mt-0.5 text-xs text-muted">{e.note}</p>}
            <div className="mt-2.5 flex flex-wrap gap-2">
              {e.sets.map((s, si) => {
                const isSel = selected?.ex === ei && selected.set === si;
                return (
                  <button
                    key={si}
                    onClick={() => setSelected(isSel ? null : { ex: ei, set: si })}
                    className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-sm tabular-nums transition active:scale-[0.97] ${
                      s.done
                        ? "border-mint/40 bg-mint/15 text-mint"
                        : isSel
                          ? "border-pink bg-pink/10 text-text"
                          : "border-line bg-surface-2 text-text"
                    }`}
                  >
                    {s.done && <CheckIcon size={14} />}
                    {setLabel(s)}
                  </button>
                );
              })}
            </div>
            {selected?.ex === ei && e.sets[selected.set] && (
              <div className="mt-3 rounded-2xl border border-line bg-bg/40 p-3 rise">
                <p className="mb-2.5 text-xs text-muted">Set {selected.set + 1}: change it if it was different</p>
                <div className="flex gap-2">
                  <Stepper
                    label="lb"
                    value={e.sets[selected.set].weight}
                    step={5}
                    onChange={(n) => patchSet(ei, selected.set, { weight: n })}
                  />
                  <Stepper
                    label="reps"
                    value={e.sets[selected.set].reps}
                    step={1}
                    onChange={(n) => patchSet(ei, selected.set, { reps: n })}
                  />
                </div>
                <button
                  onClick={() => toggle(ei, selected.set)}
                  className={`${e.sets[selected.set].done ? "btn-secondary" : "btn-primary"} mt-3 w-full py-3`}
                >
                  {e.sets[selected.set].done ? "Mark not done" : (<><CheckIcon size={18} /> Set done</>)}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="flex gap-2 border-t border-line p-3">
        <Link href="/coach" className="btn-secondary flex-1 py-3 text-sm">
          <ChatIcon size={18} /> Tell coach
        </Link>
        <button
          onClick={() => onChange({ ...workout, status: "done" })}
          className="btn-primary flex-1 py-3 text-sm"
        >
          <CheckIcon size={18} /> Finish
        </button>
      </div>
    </div>
  );
}

function PastWorkout({ w, onDelete }: { w: Workout; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const color = KIND_COLOR[w.kind];
  const skipped = w.status !== "done" && w.date < todayISO();
  return (
    <div className="card p-4">
      <div className="flex items-start gap-3">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
          style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
        >
          <DumbbellIcon size={18} />
        </span>
        <button onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-left">
          <p className="text-xs text-muted">
            {dayLabel(w.date)}
            {w.source === "garmin" && " · from Garmin"}
            {skipped && " · not finished"}
            {w.status === "planned" && !skipped && " · planned"}
          </p>
          <p className="font-medium leading-snug">{w.title}</p>
          <Stats w={w} />
          {!open && w.exercises.length > 0 && (
            <p className="mt-1.5 truncate text-xs text-faint">{w.exercises.map((e) => e.name).join(" · ")}</p>
          )}
        </button>
        <button
          onClick={onDelete}
          className="-mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-faint active:bg-surface-2"
          aria-label="Delete workout"
        >
          <TrashIcon size={16} />
        </button>
      </div>
      {open && (
        <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
          {w.notes && <p className="text-muted">{w.notes}</p>}
          {w.exercises.map((e, i) => (
            <div key={i} className="flex justify-between gap-3">
              <span className="text-text/90">{e.name}</span>
              <span className="shrink-0 text-right tabular-nums text-muted">
                {e.sets.map((s) => setLabel(s)).join(", ")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function WorkoutsPage() {
  const [workouts, setWorkouts] = useState<Workout[]>(listWorkouts);
  const today = todayISO();

  function change(w: Workout) {
    saveWorkout(w);
    setWorkouts(listWorkouts());
  }
  function remove(id: string) {
    if (!confirm("Delete this workout?")) return;
    deleteWorkout(id);
    setWorkouts(listWorkouts());
  }

  const active = workouts.find((w) => w.date === today && w.status !== "done");
  const upcoming = workouts.filter((w) => w.date > today && w.status === "planned").reverse();
  const past = workouts.filter((w) => w !== active && !upcoming.includes(w));
  const weekCount = workouts.filter((w) => w.status !== "planned" && daysBetween(w.date, today) < 7 && w.date <= today).length;

  return (
    <main>
      <header className="pt-2">
        <p className="text-sm text-muted">
          {weekCount ? `${weekCount} workout${weekCount === 1 ? "" : "s"} in the last 7 days 💪` : "Let's get moving"}
        </p>
        <h1 className="mt-0.5 text-[1.75rem] font-semibold tracking-tight">Workouts</h1>
      </header>

      <WeekStrip workouts={workouts} />

      <section className="mt-6">
        {active ? (
          <ActiveWorkout key={active.id} workout={active} onChange={change} />
        ) : (
          <div className="card relative overflow-hidden p-5 rise">
            <div
              className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-40 blur-3xl"
              style={{ background: "radial-gradient(circle, var(--color-pink), transparent 70%)" }}
            />
            <p className="label">Today</p>
            <h2 className="mt-1.5 text-xl font-semibold">Ready when you are</h2>
            <p className="mt-1 text-sm text-muted">
              Your coach picks what to train based on what you did lately, with every weight and rep filled in.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <Link href={`/coach?ask=${encodeURIComponent(PLAN_ASK)}`} className="btn-primary py-3.5">
                <SparkleIcon size={18} /> Plan today&apos;s workout
              </Link>
              <Link href="/coach?garmin=1" className="btn-secondary py-3.5">
                <ImageIcon size={18} /> Log a Garmin screenshot
              </Link>
            </div>
          </div>
        )}
      </section>

      {upcoming.length > 0 && (
        <section className="mt-7">
          <h2 className="label mb-2.5">Coming up</h2>
          <div className="space-y-2">
            {upcoming.map((w) => (
              <PastWorkout key={w.id} w={w} onDelete={() => remove(w.id)} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-7">
        <h2 className="label mb-2.5">History</h2>
        {past.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">
            Finished workouts show up here. Tip: after a workout, send your coach the Garmin screenshot and anything
            you want to add, like &ldquo;12% incline for the first 5 minutes&rdquo;.
          </p>
        ) : (
          <div className="space-y-2">
            {past.map((w) => (
              <PastWorkout key={w.id} w={w} onDelete={() => remove(w.id)} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
