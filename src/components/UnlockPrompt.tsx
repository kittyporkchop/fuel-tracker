"use client";

import { useState } from "react";
import { LockIcon } from "@/components/Icons";
import { checkAccessCode, setAccessCode } from "@/lib/client";

/** Shown in place of an error when the app needs its password. Checks the code before saving it. */
export default function UnlockPrompt({ onUnlocked }: { onUnlocked: () => void }) {
  const [code, setCode] = useState("");
  const [state, setState] = useState<"idle" | "checking" | "wrong">("idle");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("checking");
    const status = await checkAccessCode(code).catch(() => "wrong" as const);
    if (status === "wrong") {
      setState("wrong");
      return;
    }
    setAccessCode(code);
    setState("idle");
    onUnlocked();
  }

  return (
    <form onSubmit={submit} className="card rise p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-pink/15 text-pink">
          <LockIcon />
        </span>
        <div>
          <p className="font-semibold">Enter your app password</p>
          <p className="text-sm text-muted">The one you saved in Vercel as APP_ACCESS_CODE.</p>
        </div>
      </div>
      <input
        type="text"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={code}
        onChange={(e) => { setCode(e.target.value); setState("idle"); }}
        placeholder="Password"
        className="field mt-4"
      />
      {state === "wrong" && (
        <p className="mt-2 text-sm text-pink">That doesn&apos;t match. Check the spelling and try again.</p>
      )}
      <button disabled={!code.trim() || state === "checking"} className="btn-primary mt-3 w-full">
        {state === "checking" ? "Checking…" : "Unlock"}
      </button>
    </form>
  );
}
