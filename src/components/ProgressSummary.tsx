import { type Goals, type Macros } from "@/lib/types";

const MACROS = [
  { key: "protein", label: "Protein", color: "var(--color-protein)" },
  { key: "carbs", label: "Carbs", color: "var(--color-carbs)" },
  { key: "fat", label: "Fat", color: "var(--color-fat)" },
  { key: "fiber", label: "Fiber", color: "var(--color-fiber)" },
] as const;

function Ring({
  pct,
  size,
  stroke,
  color,
  gradient,
}: {
  pct: number;
  size: number;
  stroke: number;
  color?: string;
  gradient?: boolean;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      {gradient && (
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffb4d4" />
            <stop offset="55%" stopColor="#ff8fbf" />
            <stop offset="100%" stopColor="#c8b5ff" />
          </linearGradient>
        </defs>
      )}
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={gradient ? "url(#ring-grad)" : color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.min(Math.max(pct, 0), 1))}
        style={{ transition: "stroke-dashoffset 0.7s cubic-bezier(.2,.8,.2,1)" }}
      />
    </svg>
  );
}

export default function ProgressSummary({ eaten, goals }: { eaten: Macros; goals: Goals }) {
  const left = Math.round(goals.calories - eaten.calories);
  const over = left < 0;
  const pct = goals.calories > 0 ? eaten.calories / goals.calories : 0;

  return (
    <section className="card relative overflow-hidden p-5">
      <div
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full blur-3xl"
        style={{ background: "rgb(255 158 199 / 0.18)" }}
      />
      <div className="relative flex items-center gap-5">
        <div className="relative shrink-0" style={{ filter: "drop-shadow(0 0 18px rgb(255 143 191 / 0.35))" }}>
          <Ring pct={pct} size={148} stroke={13} gradient />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[2.1rem] font-semibold leading-none tracking-tight tabular-nums">
              {Math.abs(left).toLocaleString()}
            </span>
            <span className="mt-1 text-xs text-muted">{over ? "kcal over" : "kcal left"}</span>
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <p className="label">Eaten</p>
            <p className="text-xl font-semibold tabular-nums">
              {Math.round(eaten.calories).toLocaleString()}
              <span className="text-sm font-normal text-muted"> / {goals.calories.toLocaleString()}</span>
            </p>
          </div>
          <div className="h-px bg-line" />
          <div>
            <p className="label">Protein to go</p>
            <p className="text-xl font-semibold tabular-nums text-protein">
              {Math.max(0, Math.round(goals.protein - eaten.protein))}
              <span className="text-sm font-normal text-muted"> g</span>
            </p>
          </div>
        </div>
      </div>

      <div className="relative mt-5 grid grid-cols-4 gap-2">
        {MACROS.map((m) => {
          const value = eaten[m.key];
          const goal = goals[m.key];
          return (
            <div key={m.key} className="flex flex-col items-center rounded-2xl bg-surface-2/70 px-1 py-3">
              <div className="relative">
                <Ring pct={goal ? value / goal : 0} size={46} stroke={5} color={m.color} />
                <span
                  className="absolute inset-0 grid place-items-center text-[11px] font-semibold tabular-nums"
                  style={{ color: m.color }}
                >
                  {goal ? Math.min(999, Math.round((value / goal) * 100)) : 0}%
                </span>
              </div>
              <p className="mt-2 text-xs font-medium">{m.label}</p>
              <p className="text-[11px] tabular-nums text-muted">
                {Math.round(value)}/{goal}g
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
