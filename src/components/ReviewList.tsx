"use client";

import { useState } from "react";
import { type LoggedItem, type Macros, roundMacros, scaleMacros, totalOf } from "@/lib/types";

/** An item being reviewed before saving. `base` is the estimate at factor 1. */
export type ReviewItem = { item: LoggedItem; base: Macros; baseGrams?: number; factor: number };

export function toReviewItem(item: LoggedItem): ReviewItem {
  return { item, base: item.macros, baseGrams: item.grams, factor: 1 };
}

export function applyFactor(r: ReviewItem): LoggedItem {
  if (r.factor === 1) return r.item;
  const pretty = FACTORS.find((f) => f.value === r.factor)?.label ?? `${r.factor}×`;
  return {
    ...r.item,
    macros: roundMacros(scaleMacros(r.base, r.factor)),
    grams: r.baseGrams ? Math.round(r.baseGrams * r.factor) : undefined,
    portion: `${pretty} of ${r.item.portion}`,
  };
}

const FACTORS = [
  { value: 0.5, label: "½" },
  { value: 0.75, label: "¾" },
  { value: 1, label: "1×" },
  { value: 1.25, label: "1¼" },
  { value: 1.5, label: "1½" },
  { value: 2, label: "2×" },
];

const CONFIDENCE_DOT = {
  high: "bg-green-500",
  medium: "bg-amber-400",
  low: "bg-red-500",
} as const;

const SOURCE_LABEL: Record<LoggedItem["source"], string> = {
  label: "from label",
  usda: "USDA",
  openfoodfacts: "Open Food Facts",
  web: "web",
  estimate: "estimate",
  manual: "manual",
};

export default function ReviewList({
  items,
  onChange,
}: {
  items: ReviewItem[];
  onChange: (items: ReviewItem[]) => void;
}) {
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
    <div className="space-y-3">
      {items.map((r, i) => {
        const m = scaleMacros(r.base, r.factor);
        const grams = r.baseGrams ? Math.round(r.baseGrams * r.factor) : undefined;
        return (
          <div key={r.item.id} className="rounded-2xl bg-card p-4 ring-1 ring-line">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">
                  {r.item.confidence && (
                    <span
                      className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${CONFIDENCE_DOT[r.item.confidence]}`}
                      title={`${r.item.confidence} confidence`}
                    />
                  )}
                  {r.item.name}
                  {r.item.brand && <span className="font-normal text-muted"> · {r.item.brand}</span>}
                </p>
                <p className="text-sm text-muted">
                  {r.factor !== 1 && <span>{FACTORS.find((f) => f.value === r.factor)?.label} of </span>}
                  {r.item.portion}
                  {grams ? ` · ${grams} g` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  onClick={() => toggle(r.item.id)}
                  className={`h-7 w-7 rounded-full text-sm ${open.has(r.item.id) ? "bg-ink text-white" : "text-muted"}`}
                  aria-label="Details"
                >
                  ⓘ
                </button>
                <button
                  onClick={() => onChange(items.filter((_, j) => j !== i))}
                  className="h-7 w-7 text-sm text-muted"
                  aria-label={`Remove ${r.item.name}`}
                >
                  ✕
                </button>
              </div>
            </div>
            <p className="mt-2 text-sm tabular-nums">
              <span className="font-semibold">{Math.round(m.calories)} kcal</span>
              <span className="text-muted"> · P {Math.round(m.protein)} · C {Math.round(m.carbs)} · F {Math.round(m.fat)} · Fiber {Math.round(m.fiber)}</span>
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {FACTORS.map((f) => (
                <button
                  key={f.value}
                  onClick={() => update(i, { factor: f.value })}
                  className={`rounded-full px-3 py-1 text-sm ring-1 ${
                    r.factor === f.value ? "bg-ink text-white ring-ink" : "ring-line"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {open.has(r.item.id) && (
              <div className="mt-3 space-y-1 border-t border-line pt-2 text-xs text-muted">
                {r.item.confidence && <p>{r.item.confidence[0].toUpperCase() + r.item.confidence.slice(1)} confidence</p>}
                <p>
                  Source:{" "}
                  {r.item.sourceUrl ? (
                    <a href={r.item.sourceUrl} target="_blank" rel="noreferrer" className="underline">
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
        <div className="flex justify-between rounded-2xl bg-ink/5 px-4 py-3 text-sm tabular-nums">
          <span className="font-semibold">Total</span>
          <span>
            <span className="font-semibold">{Math.round(total.calories)} kcal</span> · P {Math.round(total.protein)} · C{" "}
            {Math.round(total.carbs)} · F {Math.round(total.fat)} · Fiber {Math.round(total.fiber)}
          </span>
        </div>
      )}
    </div>
  );
}
