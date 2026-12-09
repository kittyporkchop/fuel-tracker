import { describe, expect, it } from "vitest";
import { applyActions, applyRemember, daysBetween, exerciseSummary, setLabel, toBlocks, upsertWorkout } from "@/lib/coach-logic";
import type { ProfileFact, Workout } from "@/lib/coach-types";

const fact = (id: string, text: string): ProfileFact => ({ id, category: "goal", text, updatedAt: "" });
const workout = (id: string, date: string, title = "W"): Workout => ({
  id, date, title, kind: "strength", status: "done", exercises: [], source: "chat", updatedAt: date,
});

describe("coach logic", () => {
  it("replaces an outdated fact and skips duplicates", () => {
    const profile = [fact("a", "Wants to go from 150 lb to 145 lb"), fact("b", "Loves climbing")];
    const next = applyRemember(profile, [fact("c", "Wants to reach 143 lb"), fact("d", "loves climbing")], ["a"]);
    expect(next.map((f) => f.id)).toEqual(["c", "b"]);
  });

  it("updates a workout in place and keeps newest first", () => {
    let list = [workout("1", "2026-12-01"), workout("2", "2026-12-05")];
    list = upsertWorkout(list, workout("1", "2026-12-01", "Edited"));
    list = upsertWorkout(list, workout("3", "2026-12-08"));
    expect(list.map((w) => w.id)).toEqual(["3", "2", "1"]);
    expect(list.find((w) => w.id === "1")?.title).toBe("Edited");
  });

  it("applies profile and workout actions but not goal suggestions", () => {
    const out = applyActions({ profile: [], workouts: [] }, [
      { type: "remember", added: [fact("x", "Hourglass shape")], removedIds: [] },
      { type: "save_workout", workout: workout("w", "2026-12-09") },
      { type: "suggest_goals", goals: { calories: 1700, protein: 130, carbs: 170, fat: 55, fiber: 28 }, reason: "" },
    ]);
    expect(out.profile).toHaveLength(1);
    expect(out.workouts).toHaveLength(1);
  });

  it("labels sets and exercises", () => {
    expect(setLabel({ weight: 55, reps: 12, done: false })).toBe("55 lb × 12");
    expect(setLabel({ weight: null, reps: 10, done: false })).toBe("× 10");
    const sets = [1, 2, 3].map(() => ({ weight: 60, reps: 12, done: false }));
    expect(exerciseSummary(sets)).toBe("3 × 12 · 60 lb");
  });

  it("counts days across months", () => {
    expect(daysBetween("2026-11-28", "2026-12-02")).toBe(4);
  });

  it("splits replies into paragraphs and lists", () => {
    expect(toBlocks("Nice work!\n\n- Lat pulldown 60 lb\n- Rows 50 lb\nYou got this")).toEqual([
      { kind: "p", text: "Nice work!" },
      { kind: "list", items: ["Lat pulldown 60 lb", "Rows 50 lb"] },
      { kind: "p", text: "You got this" },
    ]);
  });
});
