import type { CoachAction, ProfileFact, Workout, WorkoutSet } from "./coach-types";

/** Apply the coach's "remember" changes: drop removed facts, add new ones (newest first). */
export function applyRemember(profile: ProfileFact[], added: ProfileFact[], removedIds: string[]): ProfileFact[] {
  const removed = new Set(removedIds);
  const kept = profile.filter((f) => !removed.has(f.id));
  const seen = new Set(kept.map((f) => f.text.trim().toLowerCase()));
  const fresh = added.filter((f) => {
    const key = f.text.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...fresh, ...kept];
}

/** Insert or replace a workout by id; newest date first. */
export function upsertWorkout(list: Workout[], w: Workout): Workout[] {
  const rest = list.filter((x) => x.id !== w.id);
  return [w, ...rest].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
}

export type CoachData = { profile: ProfileFact[]; workouts: Workout[] };

/** Apply every action that changes stored data. Goal suggestions wait for a tap. */
export function applyActions(data: CoachData, actions: CoachAction[]): CoachData {
  let { profile, workouts } = data;
  for (const a of actions) {
    if (a.type === "remember") profile = applyRemember(profile, a.added, a.removedIds);
    if (a.type === "save_workout") workouts = upsertWorkout(workouts, a.workout);
  }
  return { profile, workouts };
}

/** "55 lb × 12", "× 10", "60 lb". */
export function setLabel(s: WorkoutSet): string {
  const w = s.weight != null && s.weight > 0 ? `${s.weight} lb` : "";
  const r = s.reps != null && s.reps > 0 ? `× ${s.reps}` : "";
  return [w, r].filter(Boolean).join(" ") || "set";
}

/** Short summary of an exercise: "3 × 12 · 55 lb" or "3 sets". */
export function exerciseSummary(sets: WorkoutSet[]): string {
  if (sets.length === 0) return "";
  const reps = new Set(sets.map((s) => s.reps));
  const weights = new Set(sets.map((s) => s.weight));
  const r = reps.size === 1 && sets[0].reps ? `${sets.length} × ${sets[0].reps}` : `${sets.length} sets`;
  const w = weights.size === 1 && sets[0].weight ? ` · ${sets[0].weight} lb` : "";
  return r + w;
}

export function workoutProgress(w: Workout): { done: number; total: number } {
  const sets = w.exercises.flatMap((e) => e.sets);
  return { done: sets.filter((s) => s.done).length, total: sets.length };
}

/** Whole days between two YYYY-MM-DD dates (b - a). */
export function daysBetween(a: string, b: string): number {
  const toUtc = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

export type Block = { kind: "p"; text: string } | { kind: "list"; items: string[] };

/** Very small Markdown subset for coach replies: paragraphs and bullet or numbered lists. */
export function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: string[] | null = null;
  const flushPara = () => {
    if (para.length) blocks.push({ kind: "p", text: para.join(" ") });
    para = [];
  };
  const flushList = () => {
    if (list?.length) blocks.push({ kind: "list", items: list });
    list = null;
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const item = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (!line) {
      flushPara();
      flushList();
    } else if (item) {
      flushPara();
      (list ??= []).push(item[1]);
    } else {
      flushList();
      para.push(line.replace(/^#+\s*/, ""));
    }
  }
  flushPara();
  flushList();
  return blocks;
}

/** Split text on **bold** markers: odd indexes are bold. */
export function boldParts(text: string): string[] {
  return text.split(/\*\*(.+?)\*\*/g);
}
