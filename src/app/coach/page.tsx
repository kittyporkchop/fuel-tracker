"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpIcon, CheckIcon, DumbbellIcon, ImageIcon, SparkleIcon, XIcon } from "@/components/Icons";
import UnlockPrompt from "@/components/UnlockPrompt";
import { boldParts, toBlocks } from "@/lib/coach-logic";
import { applyCoachActions, buildContext, getMessages, saveMessages, thumbnail } from "@/lib/coach-store";
import type { ChatMessage, CoachAction } from "@/lib/coach-types";
import { askCoach, NEEDS_ACCESS_CODE, type PhotoInput, prepareImage } from "@/lib/client";
import { getStore } from "@/lib/store";
import { MACRO_KEYS, MACRO_LABELS } from "@/lib/types";

const STARTERS = [
  "What should I do for my workout today?",
  "Here's my Garmin workout",
  "Let me tell you about my goals",
  "How are my macros looking this week?",
];

function Rich({ text }: { text: string }) {
  const inline = (s: string) =>
    boldParts(s).map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-text">{part}</strong> : part));
  return (
    <div className="space-y-2">
      {toBlocks(text).map((b, i) =>
        b.kind === "p" ? (
          <p key={i}>{inline(b.text)}</p>
        ) : (
          <ul key={i} className="space-y-1">
            {b.items.map((item, j) => (
              <li key={j} className="flex gap-2">
                <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-pink/70" />
                <span>{inline(item)}</span>
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

function ActionCards({
  actions,
  onApplyGoals,
}: {
  actions: CoachAction[];
  onApplyGoals: (index: number) => void;
}) {
  return (
    <div className="mt-2 space-y-2">
      {actions.map((a, i) => {
        if (a.type === "remember" && a.added.length > 0) {
          return (
            <Link
              key={i}
              href="/profile"
              className="flex items-start gap-2 rounded-2xl border border-lavender/25 bg-lavender/10 px-3 py-2 text-xs text-lavender"
            >
              <SparkleIcon size={14} className="mt-0.5 shrink-0" />
              <span>
                <span className="font-semibold">Noted about you: </span>
                {a.added.map((f) => f.text).join(" · ")}
              </span>
            </Link>
          );
        }
        if (a.type === "save_workout") {
          const w = a.workout;
          const verb = w.status === "planned" ? "Plan ready" : w.status === "done" ? "Workout logged" : "Workout updated";
          return (
            <Link
              key={i}
              href="/workouts"
              className="flex items-center gap-3 rounded-2xl border border-mint/25 bg-mint/10 px-3 py-2.5 text-sm"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-mint/15 text-mint">
                <DumbbellIcon size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-mint">{verb}</span>
                <span className="block truncate text-text">{w.title}</span>
              </span>
              <span className="text-xs text-mint">Open</span>
            </Link>
          );
        }
        if (a.type === "suggest_goals") {
          return (
            <div key={i} className="rounded-2xl border border-pink/25 bg-pink/10 p-3">
              <p className="text-xs font-semibold text-pink">Suggested daily food goals</p>
              <p className="mt-1 text-xs text-muted">{a.reason}</p>
              <div className="mt-2.5 grid grid-cols-5 gap-1 text-center">
                {MACRO_KEYS.map((k) => (
                  <div key={k} className="rounded-xl bg-bg/40 py-1.5">
                    <p className="text-sm font-semibold tabular-nums">{a.goals[k]}</p>
                    <p className="text-[10px] text-muted">{k === "calories" ? "kcal" : MACRO_LABELS[k].label}</p>
                  </div>
                ))}
              </div>
              {a.applied ? (
                <p className="mt-2.5 flex items-center justify-center gap-1.5 text-sm font-medium text-mint">
                  <CheckIcon size={16} /> Applied to your goals
                </p>
              ) : (
                <button onClick={() => onApplyGoals(i)} className="btn-primary mt-2.5 w-full py-2.5 text-sm">
                  Use these goals
                </button>
              )}
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}

export default function CoachPage() {
  const [messages, setMessages] = useState<ChatMessage[]>(getMessages);
  const [text, setText] = useState(() => (new URLSearchParams(window.location.search).get("garmin") ? "Here's my Garmin workout. " : ""));
  const [photos, setPhotos] = useState<PhotoInput[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const autoAsked = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: messages.length > 1 ? "smooth" : "auto", block: "end" });
  }, [messages.length, busy]);

  function update(next: ChatMessage[]) {
    setMessages(next);
    saveMessages(next);
  }

  async function send(messageText = text, attached = photos) {
    const clean = messageText.trim();
    if ((!clean && attached.length === 0) || busy) return;
    setError("");
    setBusy(true);
    setText("");
    setPhotos([]);

    const before = getMessages();
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: clean,
      images: attached.length ? await Promise.all(attached.map((p) => thumbnail(p.preview))) : undefined,
      createdAt: new Date().toISOString(),
    };
    update([...before, userMsg]);

    try {
      const { reply, actions } = await askCoach({
        history: before.slice(-30).map((m) => ({ role: m.role, text: m.text })),
        message: clean,
        images: attached.map(({ data, mediaType }) => ({ data, mediaType })),
        context: await buildContext(),
      });
      applyCoachActions(actions);
      const coachMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "coach",
        text: reply,
        actions: actions.length ? actions : undefined,
        createdAt: new Date().toISOString(),
      };
      update([...before, userMsg, coachMsg]);
    } catch (e) {
      // Put the message back in the box so nothing is lost.
      update(before);
      setText(clean);
      setPhotos(attached);
      setError(e instanceof Error ? e.message : "Couldn't reach your coach.");
    } finally {
      setBusy(false);
    }
  }

  // "Plan today" and similar buttons elsewhere open the coach with a question ready to send.
  useEffect(() => {
    const ask = new URLSearchParams(window.location.search).get("ask");
    if (!ask || autoAsked.current) return;
    autoAsked.current = true;
    window.history.replaceState(null, "", "/coach");
    Promise.resolve().then(() => send(ask, []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    const added = await Promise.all(Array.from(files).slice(0, 4).map((f) => prepareImage(f, "plate")));
    setPhotos((p) => [...p, ...added].slice(0, 4));
  }

  async function applyGoals(messageId: string, index: number) {
    const msg = messages.find((m) => m.id === messageId);
    const action = msg?.actions?.[index];
    if (!msg || action?.type !== "suggest_goals") return;
    await getStore().setGoals(action.goals);
    update(
      messages.map((m) =>
        m.id === messageId
          ? { ...m, actions: m.actions!.map((a, i) => (i === index ? { ...action, applied: true } : a)) }
          : m,
      ),
    );
  }

  return (
    <main className="pb-36">
      <header className="flex items-center justify-between pt-2">
        <div>
          <h1 className="text-[1.75rem] font-semibold tracking-tight">Coach</h1>
          <p className="text-sm text-muted">Gets to know you as you chat</p>
        </div>
        <Link href="/profile" className="chip text-xs">
          <SparkleIcon size={14} className="text-lavender" /> What I know
        </Link>
      </header>

      <div className="mt-6 space-y-4">
        {messages.length === 0 && (
          <div className="rise">
            <div className="card max-w-[88%] rounded-bl-lg p-4 text-[15px] leading-relaxed">
              <p>
                Hi! I&apos;m your coach. 💗 Tell me what you&apos;re working toward, ask me anything about training or
                food, or drop in a Garmin screenshot and I&apos;ll log it.
              </p>
              <p className="mt-2 text-muted">
                I&apos;ll remember what matters to you as we go, so you never have to fill anything in.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  onClick={() => (s.startsWith("Here's my Garmin") ? (setText(`${s}. `), fileRef.current?.click()) : s.startsWith("Let me tell") ? setText("My goals are ") : send(s, []))}
                  className="chip text-left"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex flex-col items-end gap-1.5">
              {m.images && (
                <div className="flex gap-1.5">
                  {m.images.map((src, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={src} alt="" className="h-24 w-24 rounded-2xl border border-line object-cover" />
                  ))}
                </div>
              )}
              {m.text && (
                <div className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-lg bg-gradient-to-br from-[#ffb4d4] to-[#f7a6e0] px-4 py-2.5 text-[15px] leading-relaxed text-pink-ink">
                  {m.text}
                </div>
              )}
            </div>
          ) : (
            <div key={m.id} className="max-w-[92%]">
              <div className="card rounded-bl-lg px-4 py-3 text-[15px] leading-relaxed text-text/95">
                <Rich text={m.text} />
              </div>
              {m.actions && <ActionCards actions={m.actions} onApplyGoals={(i) => applyGoals(m.id, i)} />}
            </div>
          ),
        )}

        {busy && (
          <div className="card flex w-fit items-center gap-1.5 rounded-bl-lg px-4 py-3.5" aria-label="Coach is typing">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="h-2 w-2 animate-bounce rounded-full bg-pink/80"
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </div>
        )}

        {error === NEEDS_ACCESS_CODE ? (
          <UnlockPrompt onUnlocked={() => { setError(""); send(); }} />
        ) : (
          error && (
            <p className="rounded-2xl border border-pink/30 bg-pink/10 p-3 text-sm text-pink">
              {error} Your message is still in the box below, so just tap send again.
            </p>
          )
        )}
        <div ref={endRef} />
      </div>

      <div className="fixed inset-x-0 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.6rem)] z-20 mx-auto max-w-xl px-3">
        <div className="rounded-[1.6rem] border border-line bg-surface/90 p-2 backdrop-blur-xl">
          {photos.length > 0 && (
            <div className="flex gap-2 px-1 pb-2 pt-1">
              {photos.map((p, i) => (
                <div key={i} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.preview} alt="" className="h-16 w-16 rounded-xl object-cover" />
                  <button
                    onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
                    className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border border-line bg-surface-2 text-muted"
                    aria-label="Remove photo"
                  >
                    <XIcon size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-end gap-1.5">
            <button
              onClick={() => fileRef.current?.click()}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-muted active:bg-surface-2"
              aria-label="Add a photo or screenshot"
            >
              <ImageIcon size={22} />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                addPhotos(e.target.files);
                e.target.value = "";
              }}
            />
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={1}
              placeholder="Message your coach"
              className="max-h-32 min-h-11 flex-1 resize-none bg-transparent px-1 py-2.5 leading-snug outline-none [field-sizing:content]"
            />
            <button
              onClick={() => send()}
              disabled={busy || (!text.trim() && photos.length === 0)}
              className="btn-primary h-11 w-11 shrink-0 rounded-2xl p-0"
              aria-label="Send"
            >
              <ArrowUpIcon size={20} />
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
