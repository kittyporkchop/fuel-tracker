"use client";

import { useState } from "react";
import { InfoIcon, XIcon } from "@/components/Icons";
import { type LoggedItem, type Macros, roundMacros, scaleMacros, totalOf } from "@/lib/types";

/** An item being reviewed before saving. `base` is the estimate at factor 1. */
export type ReviewItem = { item: LoggedItem; base: Macros; baseGrams?: number; factor: number };

export function toReviewItem(item: LoggedItem): ReviewItem {
  return { item, base: item.macros, baseGrams: item.grams, factor: 1 };
}

const FACTORS = [
  { value: 0.5, label: "½×" },
  { value: 0.75, label: "¾×" },
  { value: 1, label: "1×" },
  { value: 1.25, label: "1¼×" },
  { value: 1.5, label: "1½×" },
  { value: 2, label: "2×" },
];

export function applyFactor(r: ReviewItem): LoggedItem {
  if (r.factor === 1) return r.item;
  const pretty = FACTORS.find((f) => f.value === r.factor)?.label.replace("×", "") ?? String(r.factor);
  return {
    ...r.item,
    macros: roundMacros(scaleMacros(r.base, r.factor)),
    grams: r.baseGrams ? Math.round(r.baseGrams * r.factor) : undefined,
    portion: `${pretty} × ${r.item.portion}`,
  };
}

const CONFIDENCE = {
  high: { color: "var(--color-mint)", label: "High confidence" },
  medium: { color: "var(--color-butter)", label: "Medium confidence" },
  low: { color: "var(--color-peach)", label: "Low confidence: worth a check" },
} as const;

const SOURCE_LABEL: Record<LoggedItem["source"], string> = {
  label: "Read from the label",
  usda: "USDA FoodData Central",
  openfoodfacts: "Open Food Facts",
  web: "Found on the web",
  estimate: "Estimated",
  manual: "Entered by you",
};

export default function ReviewList({ items, onChange }: { items: ReviewItem[]; onChange: (items: ReviewItem[]) => void }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const total = totalOf(items.map((r) => ({ macros: scaleMacros(r.base, r.factor) })));

  function update(i: number, patch: Partial<ReviewItem>) {
    onChange(items.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  return (
    <div className="space-y-2.5">
      {items.map((r, i) => {
        const m = scaleMacros(r.base, r.factor);
        const grams = r.baseGrams ? Math.round(r.baseGrams * r.factor) : undefined;
        const conf = r.item.confidence ? CONFIDENCE[r.item.confidence] : null;
        const isOpen = open.has(r.item.id);
        return (
          <div key={r.item.id} className="card rise p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium leading-snug">
                  {conf && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: conf.color, boxShadow: `0 0 8px ${conf.color}` }}
                      title={conf.label}
                    />
                  )}
                  <span className="truncate">
                    {r.item.brand && <span className="text-muted">{r.item.brand} </span>}
                    {r.item.name}
                  </span>
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  {r.factor !== 1 && <span className="text-pink">{FACTORS.find((f) => f.value === r.factor)?.label} </span>}
                  {r.item.portion}
                  {grams ? ` · ${grams} g` : ""}
                </p>
              </div>
              <div className="-mr-1 flex shrink-0 items-center">
                <button
                  onClick={() => toggle(r.item.id)}
                  className={`grid h-8 w-8 place-items-center rounded-full ${isOpen ? "bg-pink/15 text-pink" : "text-faint"}`}
                  aria-label="Details"
                >
                  <InfoIcon size={17} />
                </button>
                <button
                  onClick={() => onChange(items.filter((_, j) => j !== i))}
                  className="grid h-8 w-8 place-items-center rounded-full text-faint"
                  aria-label={`Remove ${r.item.name}`}
                >
                  <XIcon size={16} />
                </button>
              </div>
            </div>

            <div className="mt-3 flex items-baseline justify-between">
              <p className="text-lg font-semibold tabular-nums">
                {Math.round(m.calories)} <span className="text-sm font-normal text-muted">kcal</span>
              </p>
              <p className="text-xs tabular-nums">
                <span className="text-protein">P {Math.round(m.protein)}</span>
                <span className="text-carbs"> · C {Math.round(m.carbs)}</span>
                <span className="text-fat"> · F {Math.round(m.fat)}</span>
                <span className="text-fiber"> · Fb {Math.round(m.fiber)}</span>
              </p>
            </div>

            <div className="mt-3 flex gap-1 overflow-x-auto">
              {FACTORS.map((f) => (
                <button
                  key={f.value}
                  onClick={() => update(i, { factor: f.value })}
                  className={`flex-1 rounded-xl px-2 py-1.5 text-sm transition ${
                    r.factor === f.value ? "bg-pink font-semibold text-pink-ink" : "bg-surface-2 text-muted"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {isOpen && (
              <div className="mt-3 space-y-1 rounded-2xl bg-surface-2 p-3 text-xs text-muted">
                {conf && <p style={{ color: conf.color }}>{conf.label}</p>}
                <p>
                  {r.item.sourceUrl ? (
                    <a href={r.item.sourceUrl} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-2">
                      {SOURCE_LABEL[r.item.source]}
                    </a>
                  ) : (
                    SOURCE_LABEL[r.item.source]
                  )}
                </p>
                {r.item.note && <p>{r.item.note}</p>}
              </div>
            )}
          </div>
        );
      })}

      {items.length > 0 && (
        <div className="flex items-center justify-between rounded-2xl border border-pink/25 bg-pink/[0.07] px-4 py-3">
          <span className="font-semibold">Total</span>
          <span className="text-right text-sm tabular-nums">
            <span className="font-semibold">{Math.round(total.calories)} kcal</span>
            <span className="text-muted">
              {" "}· P {Math.round(total.protein)} · C {Math.round(total.carbs)} · F {Math.round(total.fat)}
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
