"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckIcon, ChevronLeft, LockIcon } from "@/components/Icons";
import { checkAccessCode, getAccessCode, setAccessCode } from "@/lib/client";
import { getStore } from "@/lib/store";
import { cloudEnabled, getSupabase } from "@/lib/supabase";
import { DEFAULT_GOALS, type Goals, MACRO_KEYS, MACRO_LABELS } from "@/lib/types";

const COLORS: Record<string, string> = {
  calories: "var(--color-pink)",
  protein: "var(--color-protein)",
  carbs: "var(--color-carbs)",
  fat: "var(--color-fat)",
  fiber: "var(--color-fiber)",
};

type CodeState = "idle" | "checking" | "ok" | "wrong" | "not-needed";

export default function GoalsPage() {
  const [goals, setGoals] = useState<Goals>(DEFAULT_GOALS);
  const [code, setCode] = useState(getAccessCode);
  const [codeState, setCodeState] = useState<CodeState>("idle");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getStore().getGoals().then(setGoals, (e) => setError(e instanceof Error ? e.message : "Couldn't load goals."));
  }, []);

  // Calories implied by the macro goals (4/4/9), to help keep the numbers consistent.
  const implied = Math.round(goals.protein * 4 + goals.carbs * 4 + goals.fat * 9);

  async function saveGoals(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await getStore().setGoals(goals);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    }
  }

  async function saveCode() {
    setCodeState("checking");
    const status = await checkAccessCode(code).catch(() => "wrong" as const);
    if (status !== "wrong") setAccessCode(code);
    setCodeState(status);
  }

  return (
    <main>
      <header className="flex items-center justify-between pt-2">
        <Link href="/" className="-ml-2 flex items-center gap-1 rounded-full py-2 pl-1 pr-3 text-muted">
          <ChevronLeft /> Back
        </Link>
        <h1 className="text-lg font-semibold">Goals</h1>
        <span className="w-16" />
      </header>

      <form onSubmit={saveGoals} className="mt-6">
        <p className="label mb-2">Daily targets</p>
        <div className="card divide-y divide-line">
          {MACRO_KEYS.map((k) => (
            <label key={k} className="flex items-center justify-between px-4 py-3.5">
              <span className="flex items-center gap-3 font-medium">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[k], boxShadow: `0 0 10px ${COLORS[k]}` }} />
                {MACRO_LABELS[k].label}
              </span>
              <span className="flex items-center gap-2">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={goals[k]}
                  onChange={(e) => setGoals({ ...goals, [k]: Number(e.target.value) })}
                  className="w-24 rounded-xl border border-line bg-surface-2 px-3 py-2 text-right font-semibold tabular-nums outline-none focus:border-pink"
                />
                <span className="w-8 text-sm text-muted">{MACRO_LABELS[k].unit}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="mt-3 px-1 text-sm text-muted">
          Your protein, carbs and fat add up to about <span className="font-semibold text-text">{implied} kcal</span>
          {Math.abs(implied - goals.calories) > 100
            ? `, ${implied > goals.calories ? "more" : "less"} than your calorie goal.`
            : ", which matches your calorie goal."}
        </p>
        <button className="btn-primary mt-5 w-full">
          {saved ? (<><CheckIcon size={18} /> Saved</>) : "Save goals"}
        </button>
        {error && <p className="mt-3 rounded-2xl border border-pink/30 bg-pink/10 p-3 text-sm text-pink">{error}</p>}
      </form>

      {!cloudEnabled && (
        <section className="mt-10">
          <p className="label mb-2">App password</p>
          <div className="card p-4">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-lavender/15 text-lavender">
                <LockIcon />
              </span>
              <p className="text-sm text-muted">The password you saved in Vercel as APP_ACCESS_CODE. Capital letters don&apos;t matter.</p>
            </div>
            <input
              type="text"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={code}
              onChange={(e) => { setCode(e.target.value); setCodeState("idle"); }}
              placeholder="Password"
              className="field mt-4"
            />
            <button
              type="button"
              onClick={saveCode}
              disabled={codeState === "checking"}
              className="btn-secondary mt-3 w-full py-3"
            >
              {codeState === "checking" ? "Checking…" : "Check and save password"}
            </button>
            {codeState === "ok" && <p className="mt-3 flex items-center gap-2 text-sm text-mint"><CheckIcon size={16} /> Password works. You&apos;re all set.</p>}
            {codeState === "wrong" && <p className="mt-3 text-sm text-pink">That password doesn&apos;t match the one in Vercel. Check the spelling and try again.</p>}
            {codeState === "not-needed" && (
              <p className="mt-3 text-sm text-butter">
                This app doesn&apos;t have a password turned on yet. In Vercel, make sure APP_ACCESS_CODE is saved on the fuel-tracker-usto project, then redeploy.
              </p>
            )}
          </div>
        </section>
      )}

      {cloudEnabled && (
        <button onClick={() => getSupabase()!.auth.signOut()} className="mt-10 w-full py-2 text-sm text-muted">
          Sign out
        </button>
      )}
    </main>
  );
}
