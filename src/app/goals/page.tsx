"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getAccessCode, setAccessCode } from "@/lib/client";
import { getStore } from "@/lib/store";
import { cloudEnabled, getSupabase } from "@/lib/supabase";
import { DEFAULT_GOALS, type Goals, MACRO_KEYS, MACRO_LABELS } from "@/lib/types";

export default function GoalsPage() {
  const [goals, setGoals] = useState<Goals>(DEFAULT_GOALS);
  const [code, setCode] = useState(getAccessCode);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getStore().getGoals().then(setGoals, (e) => setError(e instanceof Error ? e.message : "Couldn't load goals."));
  }, []);

  // Calories implied by the macro goals (4/4/9), to help keep the numbers consistent.
  const implied = Math.round(goals.protein * 4 + goals.carbs * 4 + goals.fat * 9);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await getStore().setGoals(goals);
      if (!cloudEnabled) setAccessCode(code.trim());
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    }
  }

  return (
    <main>
      <header className="flex items-center justify-between">
        <Link href="/" className="rounded-full p-2 text-muted">← Back</Link>
        <h1 className="text-lg font-semibold">Daily goals</h1>
        <span className="w-14" />
      </header>

      <form onSubmit={save} className="mt-6 space-y-4">
        {MACRO_KEYS.map((k) => (
          <label key={k} className="flex items-center justify-between rounded-2xl bg-card px-4 py-3 ring-1 ring-line">
            <span className="font-medium">{MACRO_LABELS[k].label}</span>
            <span className="flex items-center gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={goals[k]}
                onChange={(e) => setGoals({ ...goals, [k]: Number(e.target.value) })}
                className="w-24 rounded-xl border border-line px-3 py-2 text-right tabular-nums"
              />
              <span className="w-8 text-sm text-muted">{MACRO_LABELS[k].unit}</span>
            </span>
          </label>
        ))}

        <p className="text-sm text-muted">
          Your protein, carb and fat goals add up to about <span className="font-semibold text-ink">{implied} kcal</span>
          {Math.abs(implied - goals.calories) > 100 ? `, which is ${implied > goals.calories ? "more" : "less"} than your calorie goal.` : "."}
        </p>

        {!cloudEnabled && (
          <label className="block rounded-2xl bg-card px-4 py-3 ring-1 ring-line">
            <span className="text-sm font-medium">Access code</span>
            <span className="block text-xs text-muted">Only needed if this app was set up with one.</span>
            <input
              type="password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="mt-2 w-full rounded-xl border border-line px-3 py-2"
            />
          </label>
        )}

        <button className="w-full rounded-2xl bg-accent py-4 font-semibold text-white">
          {saved ? "Saved ✓" : "Save goals"}
        </button>
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </form>

      {cloudEnabled && (
        <button onClick={() => getSupabase()!.auth.signOut()} className="mt-8 w-full py-2 text-sm text-muted">
          Sign out
        </button>
      )}
    </main>
  );
}
