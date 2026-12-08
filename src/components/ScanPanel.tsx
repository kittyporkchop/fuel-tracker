"use client";

import { useEffect, useRef, useState } from "react";
import FoodChips from "@/components/FoodChips";
import { analyzeMeal, type PhotoInput, prepareImage } from "@/lib/client";
import { itemFromSaved, matchMealNote, type SavedFood } from "@/lib/library";
import { getStore } from "@/lib/store";
import type { LoggedItem, MealAnalysis } from "@/lib/types";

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
  const labelInput = useRef<HTMLInputElement>(null);
  const plateInput = useRef<HTMLInputElement>(null);
  const [library, setLibrary] = useState<SavedFood[]>([]);

  useEffect(() => {
    getStore().foodLibrary().then(setLibrary, () => {});
  }, []);

  // Foods from the note that you've logged before: these can be added instantly, no AI call.
  const { matches, unmatched } = photos.length === 0 ? matchMealNote(library, note) : { matches: [], unmatched: [] };
  const allKnown = matches.length > 0 && unmatched.length === 0;

  function addAllKnown() {
    for (const m of matches) {
      if (!addedKeys?.has(m.food.key)) onAdd(itemFromSaved(m.food, m.qty));
    }
    setNote("");
  }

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
      setError(e instanceof Error ? e.message : "Analysis failed.");
    } finally {
      setBusy(false);
    }
  }

  const canAnalyze = photos.length > 0 || note.trim().length > 2;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => labelInput.current?.click()}
          className="rounded-2xl bg-card p-4 text-left ring-1 ring-line"
        >
          <span className="text-2xl">🏷️</span>
          <p className="mt-1 font-medium">Label or ingredients</p>
          <p className="text-xs text-muted">Nutrition panel, tub, or the cafeteria&apos;s list</p>
        </button>
        <button
          onClick={() => plateInput.current?.click()}
          className="rounded-2xl bg-card p-4 text-left ring-1 ring-line"
        >
          <span className="text-2xl">🍽️</span>
          <p className="mt-1 font-medium">Plate</p>
          <p className="text-xs text-muted">What you&apos;re eating, so we can size portions</p>
        </button>
      </div>
      <input ref={labelInput} type="file" accept="image/*" capture="environment" multiple hidden
        onChange={(e) => { addFiles(e.target.files, "label"); e.target.value = ""; }} />
      <input ref={plateInput} type="file" accept="image/*" capture="environment" multiple hidden
        onChange={(e) => { addFiles(e.target.files, "plate"); e.target.value = ""; }} />

      {photos.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {photos.map((p, i) => (
            <div key={i} className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.preview} alt="" className="h-24 w-24 rounded-xl object-cover ring-1 ring-line" />
              <span className="absolute bottom-1 left-1 rounded-full bg-black/60 px-2 text-[10px] text-white">
                {p.kind === "label" ? "label" : "plate"}
              </span>
              <button
                onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 h-6 w-6 rounded-full bg-black/60 text-xs text-white"
                aria-label="Remove photo"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <div>
        <label htmlFor="note" className="text-sm font-medium">Anything to add? <span className="font-normal text-muted">(optional)</span></label>
        <textarea
          id="note"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Siggi's vanilla, about half a cup. Or just type what you ate: 2 eggs and wheat toast"
          className="mt-1 w-full rounded-xl border border-line bg-card px-4 py-3"
        />
      </div>

      {matches.length > 0 && (
        <div className="rounded-2xl bg-card p-4 ring-1 ring-line">
          <p className="mb-2 text-sm font-medium">
            {allKnown ? "You've had all of this before: add instantly" : "Already in your foods: tap to add instantly"}
          </p>
          <FoodChips
            foods={matches.map((m) => m.food)}
            qty={Object.fromEntries(matches.map((m) => [m.food.key, m.qty]))}
            onAdd={onAdd}
            added={addedKeys}
          />
          {!allKnown && unmatched.length > 0 && (
            <p className="mt-2 text-xs text-muted">Not found yet: {unmatched.join(", ")}</p>
          )}
        </div>
      )}

      {allKnown && !busy ? (
        <div className="space-y-2">
          <button onClick={addAllKnown} className="w-full rounded-2xl bg-accent py-4 font-semibold text-white">
            Add {matches.length === 1 ? "it" : `all ${matches.length}`} instantly
          </button>
          <button onClick={analyze} className="w-full py-2 text-sm text-muted">
            Look it up fresh with AI instead
          </button>
        </div>
      ) : (
        <button
          disabled={!canAnalyze || busy}
          onClick={analyze}
          className="w-full rounded-2xl bg-accent py-4 font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Looking it up…" : photos.length ? "Estimate my meal" : "Estimate from my note"}
        </button>
      )}
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </div>
  );
}
