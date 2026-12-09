"use client";

import { CheckIcon, PlusIcon } from "@/components/Icons";
import { itemFromSaved, perUnit, type SavedFood } from "@/lib/library";
import type { Amount } from "@/lib/quantity";
import type { LoggedItem } from "@/lib/types";

export type ChipFood = { food: SavedFood; amount?: Amount };

/** Tap-to-add rows for foods you've logged before. No lookup, no AI call. */
export default function FoodChips({
  foods,
  onAdd,
  added,
}: {
  foods: ChipFood[];
  onAdd: (item: LoggedItem) => void;
  added?: Set<string>;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {foods.map(({ food, amount }) => {
        const done = added?.has(food.key);
        const shown = amount?.explicit ? itemFromSaved(food, amount) : perUnit(food);
        return (
          <button
            key={food.key}
            onClick={() => onAdd({ ...shown, id: crypto.randomUUID() })}
            className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition active:scale-[0.99] ${
              done ? "border-pink/50 bg-pink/10" : "border-line bg-surface-2"
            }`}
          >
            <span
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${
                done ? "bg-pink text-pink-ink" : "bg-surface text-pink"
              }`}
            >
              {done ? <CheckIcon size={15} /> : <PlusIcon size={15} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {food.item.brand ? <span className="text-muted">{food.item.brand} </span> : null}
                {food.item.name}
              </span>
              <span className="block truncate text-xs text-muted">{shown.portion}</span>
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums">
              {Math.round(shown.macros.calories)}
              <span className="text-xs font-normal text-muted"> kcal</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
