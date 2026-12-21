"use client";

import Link from "next/link";
import { useState } from "react";
import { ChatIcon, ChevronRight, SlidersIcon, SparkleIcon, XIcon } from "@/components/Icons";
import { clearMessages, getMessages, getProfile, setProfile } from "@/lib/coach-store";
import { FACT_CATEGORIES, FACT_LABELS, type FactCategory, type ProfileFact } from "@/lib/coach-types";

const CATEGORY_COLOR: Record<FactCategory, string> = {
  goal: "var(--color-pink)",
  body: "var(--color-lavender)",
  activity: "var(--color-peach)",
  food: "var(--color-mint)",
  health: "var(--color-sky)",
  schedule: "var(--color-butter)",
  preference: "var(--color-lavender)",
};

export default function ProfilePage() {
  const [facts, setFacts] = useState<ProfileFact[]>(getProfile);
  const [chatCount, setChatCount] = useState(() => getMessages().length);

  function forget(id: string) {
    const next = facts.filter((f) => f.id !== id);
    setProfile(next);
    setFacts(next);
  }

  function clearChat() {
    if (!confirm("Clear the chat history? Your coach keeps what it knows about you (listed above).")) return;
    clearMessages();
    setChatCount(0);
  }

  return (
    <main>
      <header className="pt-2">
        <p className="text-sm text-muted">Built from your chats, never a form</p>
        <h1 className="mt-0.5 text-[1.75rem] font-semibold tracking-tight">What your coach knows</h1>
      </header>

      {facts.length === 0 ? (
        <div className="card mt-6 p-5 rise">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-lavender/15 text-lavender">
            <SparkleIcon />
          </span>
          <p className="mt-3 font-medium">Nothing yet</p>
          <p className="mt-1 text-sm text-muted">
            Chat with your coach about what you want, like a weight goal, a sport you love or a look you&apos;re going
            for. It saves the important bits here automatically.
          </p>
          <Link href="/coach" className="btn-primary mt-4 w-full py-3.5">
            <ChatIcon size={18} /> Talk to your coach
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {FACT_CATEGORIES.map((cat) => {
            const list = facts.filter((f) => f.category === cat);
            if (!list.length) return null;
            const color = CATEGORY_COLOR[cat];
            return (
              <section key={cat}>
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                  <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                  {FACT_LABELS[cat]}
                </h2>
                <ul className="card divide-y divide-line overflow-hidden">
                  {list.map((f) => (
                    <li key={f.id} className="flex items-center gap-3 py-1 pl-4 pr-1.5">
                      <span className="flex-1 py-2 text-[15px] leading-snug">{f.text}</span>
                      <button
                        onClick={() => forget(f.id)}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-faint active:bg-surface-2"
                        aria-label={`Forget: ${f.text}`}
                      >
                        <XIcon size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          <p className="text-xs text-faint">
            Something wrong? Tap × to forget it, or just tell your coach (&ldquo;actually my goal is 143 lb&rdquo;).
          </p>
        </div>
      )}

      <section className="mt-8 space-y-2">
        <Link href="/goals" className="card flex items-center gap-3 p-4">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-pink/15 text-pink">
            <SlidersIcon size={18} />
          </span>
          <span className="flex-1">
            <span className="block font-medium">Food goals and app password</span>
            <span className="block text-xs text-muted">Daily calories and macros</span>
          </span>
          <ChevronRight className="text-faint" />
        </Link>
        {chatCount > 0 && (
          <button onClick={clearChat} className="w-full rounded-2xl px-4 py-3 text-sm text-muted active:bg-surface">
            Clear chat history ({chatCount} messages)
          </button>
        )}
      </section>
    </main>
  );
}
