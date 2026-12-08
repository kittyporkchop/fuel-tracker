"use client";

import { itemFromSaved, type SavedFood } from "@/lib/library";
import type { LoggedItem } from "@/lib/types";

/** Tap-to-add chips for foods you've logged before. No lookup, no AI call. */
export default function FoodChips({
  foods,
  onAdd,
  added,
  qty,
}: {
  foods: SavedFood[];
  /** Optional count per food key, e.g. 2 for "2 eggs". */
  qty?: Record<string, number>;
  onAdd: (item: LoggedItem) => void;
  /** Keys already added, shown with a check. */
  added?: Set<string>;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {foods.map((f) => {
        const done = added?.has(f.key);
        const n = qty?.[f.key] ?? 1;
        const shown = itemFromSaved(f, n);
        return (
          <button
            key={f.key}
            onClick={() => onAdd(itemFromSaved(f, n))}
            className={`rounded-full px-3 py-1.5 text-left text-sm ring-1 ${
              done ? "bg-ink text-white ring-ink" : "bg-card ring-line"
            }`}
          >
            {done ? "✓ " : "+ "}
            {f.item.brand ? `${f.item.brand} ` : ""}
            {f.item.name}
            <span className={done ? "text-white/70" : "text-muted"}>
              {" "}· {shown.portion} · {Math.round(shown.macros.calories)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
