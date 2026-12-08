import { type Goals, type Macros, MACRO_LABELS } from "@/lib/types";

const COLORS = {
  calories: "var(--color-cal)",
  protein: "var(--color-protein)",
  carbs: "var(--color-carbs)",
  fat: "var(--color-fat)",
  fiber: "var(--color-fiber)",
} as const;

function CalorieRing({ eaten, goal }: { eaten: number; goal: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const pct = goal > 0 ? Math.min(eaten / goal, 1) : 0;
  const left = Math.round(goal - eaten);
  const over = left < 0;
  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--color-line)" strokeWidth="10" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={over ? "#c0392b" : COLORS.calories}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{ transition: "stroke-dashoffset 0.5s ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold tabular-nums">{Math.abs(left)}</span>
        <span className="text-xs text-muted">{over ? "kcal over" : "kcal left"}</span>
      </div>
    </div>
  );
}

function MacroBar({ k, eaten, goal }: { k: "protein" | "carbs" | "fat" | "fiber"; eaten: number; goal: number }) {
  const pct = goal > 0 ? Math.min(eaten / goal, 1) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{MACRO_LABELS[k].label}</span>
        <span className="tabular-nums text-muted">
          <span className="font-semibold text-ink">{Math.round(eaten)}</span> / {goal} g
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full"
          style={{ width: `${pct * 100}%`, background: COLORS[k], transition: "width 0.5s ease" }}
        />
      </div>
    </div>
  );
}

export default function ProgressSummary({ eaten, goals }: { eaten: Macros; goals: Goals }) {
  return (
    <section className="rounded-3xl bg-card p-5 shadow-sm ring-1 ring-line">
      <div className="flex items-center gap-5">
        <CalorieRing eaten={eaten.calories} goal={goals.calories} />
        <div className="flex-1 space-y-3">
          <MacroBar k="protein" eaten={eaten.protein} goal={goals.protein} />
          <MacroBar k="carbs" eaten={eaten.carbs} goal={goals.carbs} />
          <MacroBar k="fat" eaten={eaten.fat} goal={goals.fat} />
          <MacroBar k="fiber" eaten={eaten.fiber} goal={goals.fiber} />
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-muted tabular-nums">
        {Math.round(eaten.calories)} of {goals.calories} kcal eaten
      </p>
    </section>
  );
}
