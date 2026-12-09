"use client";

import { useEffect, useRef, useState } from "react";
import FoodChips from "@/components/FoodChips";
import { BoltIcon, PlateIcon, SparkleIcon, TagIcon, XIcon } from "@/components/Icons";
import UnlockPrompt from "@/components/UnlockPrompt";
import { analyzeMeal, NEEDS_ACCESS_CODE, type PhotoInput, prepareImage } from "@/lib/client";
import { itemFromSaved, matchMealNote, type SavedFood } from "@/lib/library";
import { getStore } from "@/lib/store";
import type { LoggedItem, MealAnalysis } from "@/lib/types";

const STAGES = ["Reading your food…", "Looking up nutrition…", "Sizing up portions…", "Adding it all up…"];

function Working() {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 4500);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="card relative overflow-hidden p-5">
      <div className="shimmer absolute inset-0" />
      <div className="relative flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-pink/15 text-pink">
          <SparkleIcon className="animate-pulse" />
        </span>
        <div>
          <p className="font-medium">{STAGES[stage]}</p>
          <p className="text-sm text-muted">Usually 10 to 30 seconds</p>
        </div>
      </div>
    </div>
  );
}

export default function ScanPanel({
  onResult,
  onAdd,
  addedKeys,
}: {
  onResult: (a: MealAnalysis) => void;
  onAdd: (item: LoggedItem) => void;
  addedKeys?: Set<string>;
}) {
  const [photos, setPhotos] = useState<PhotoInput[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [library, setLibrary] = useState<SavedFood[]>([]);
  const labelInput = useRef<HTMLInputElement>(null);
  const plateInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getStore().foodLibrary().then(setLibrary, () => {});
  }, []);

  // Foods from the note you've logged before: added instantly, amounts worked out, no AI call.
  const { matches, unmatched } = photos.length === 0 ? matchMealNote(library, note) : { matches: [], unmatched: [] };
  const allKnown = matches.length > 0 && unmatched.length === 0;

  async function addFiles(files: FileList | null, kind: "label" | "plate") {
    if (!files) return;
    setError("");
    try {
      const prepared = await Promise.all(Array.from(files).map((f) => prepareImage(f, kind)));
      setPhotos((p) => [...p, ...prepared].slice(0, 6));
    } catch {
      setError("Couldn't read that photo. Try another one.");
    }
  }

  async function analyze() {
    setBusy(true);
    setError("");
    try {
      onResult(await analyzeMeal(photos, note));
      setPhotos([]);
      setNote("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function addAllKnown() {
    for (const m of matches) {
      if (!addedKeys?.has(m.food.key)) onAdd(itemFromSaved(m.food, m.amount));
    }
    setNote("");
  }

  const canAnalyze = photos.length > 0 || note.trim().length > 2;

  if (error === NEEDS_ACCESS_CODE) return <UnlockPrompt onUnlocked={() => { setError(""); analyze(); }} />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {[
          { kind: "label" as const, ref: labelInput, Icon: TagIcon, color: "var(--color-peach)", title: "Label or list", sub: "Nutrition panel, tub, or cafeteria card" },
          { kind: "plate" as const, ref: plateInput, Icon: PlateIcon, color: "var(--color-mint)", title: "Your plate", sub: "So portions can be sized up" },
        ].map(({ kind, ref, Icon, color, title, sub }) => (
          <button key={kind} onClick={() => ref.current?.click()} className="card p-4 text-left transition active:scale-[0.98]">
            <span
              className="grid h-11 w-11 place-items-center rounded-2xl"
              style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
            >
              <Icon size={22} />
            </span>
            <p className="mt-3 font-semibold">{title}</p>
            <p className="mt-0.5 text-xs leading-snug text-muted">{sub}</p>
          </button>
        ))}
      </div>
      <input ref={labelInput} type="file" accept="image/*" capture="environment" multiple hidden
        onChange={(e) => { addFiles(e.target.files, "label"); e.target.value = ""; }} />
      <input ref={plateInput} type="file" accept="image/*" capture="environment" multiple hidden
        onChange={(e) => { addFiles(e.target.files, "plate"); e.target.value = ""; }} />

      {photos.length > 0 && (
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {photos.map((p, i) => (
            <div key={i} className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.preview} alt="" className="h-24 w-24 rounded-2xl border border-line object-cover" />
              <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium backdrop-blur">
                {p.kind === "label" ? "Label" : "Plate"}
              </span>
              <button
                onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))}
                className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/60 backdrop-blur"
                aria-label="Remove photo"
              >
                <XIcon size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div>
        <label htmlFor="note" className="label">Or just type it</label>
        <textarea
          id="note"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="2 eggs, 1 slice wheat toast and ½ cup Siggi's vanilla"
          className="field mt-2 resize-none"
        />
      </div>

      {matches.length > 0 && (
        <div className="card rise p-4">
          <p className="mb-3 flex items-center gap-2 text-sm font-medium">
            <BoltIcon size={16} className="text-butter" />
            {allKnown ? "You've had all of this before" : "Already in your foods"}
          </p>
          <FoodChips foods={matches.map((m) => ({ food: m.food, amount: m.amount }))} onAdd={onAdd} added={addedKeys} />
          {!allKnown && unmatched.length > 0 && (
            <p className="mt-3 text-xs text-muted">Still to look up: {unmatched.join(", ")}</p>
          )}
        </div>
      )}

      {busy ? (
        <Working />
      ) : allKnown ? (
        <div className="space-y-1">
          <button onClick={addAllKnown} className="btn-primary w-full">
            <BoltIcon size={18} /> Add {matches.length === 1 ? "it" : `all ${matches.length}`} instantly
          </button>
          <button onClick={analyze} className="w-full py-2.5 text-sm text-muted">
            Look it up fresh instead
          </button>
        </div>
      ) : (
        <button disabled={!canAnalyze} onClick={analyze} className="btn-primary w-full">
          <SparkleIcon size={18} /> {photos.length ? "Estimate my meal" : "Estimate it"}
        </button>
      )}
      {error && <p className="rounded-2xl border border-pink/30 bg-pink/10 p-3 text-sm text-pink">{error}</p>}
    </div>
  );
}
