import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { authorize } from "@/lib/auth-server";
import { CoachError, coachReply } from "@/lib/coach";
import { FACT_CATEGORIES } from "@/lib/coach-types";
import type { CoachContext } from "@/lib/coach-types";

export const maxDuration = 300;

const Macros = z.object({
  calories: z.number(),
  protein: z.number(),
  carbs: z.number(),
  fat: z.number(),
  fiber: z.number(),
});

const Set = z.object({ weight: z.number().nullable(), reps: z.number().nullable(), done: z.boolean() });

const Body = z.object({
  history: z.array(z.object({ role: z.enum(["user", "coach"]), text: z.string().max(8000) })).max(60),
  message: z.string().max(4000),
  images: z
    .array(z.object({ data: z.string().min(100).max(8_000_000), mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]) }))
    .max(4),
  context: z.object({
    now: z.string().max(100),
    today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    profile: z
      .array(
        z.object({
          id: z.string().max(40),
          category: z.enum(FACT_CATEGORIES as [string, ...string[]]),
          text: z.string().max(400),
          updatedAt: z.string().max(40),
        }),
      )
      .max(200),
    workouts: z
      .array(
        z.object({
          id: z.string().max(40),
          date: z.string().max(10),
          kind: z.enum(["strength", "cardio", "climbing", "mobility", "other"]),
          status: z.enum(["planned", "in_progress", "done"]),
          title: z.string().max(120),
          focus: z.string().max(40).optional(),
          durationMin: z.number().optional(),
          calories: z.number().optional(),
          avgHr: z.number().optional(),
          maxHr: z.number().optional(),
          distanceMi: z.number().optional(),
          notes: z.string().max(1000).optional(),
          exercises: z
            .array(z.object({ name: z.string().max(80), note: z.string().max(300).optional(), sets: z.array(Set).max(20) }))
            .max(20),
          source: z.enum(["garmin", "chat", "coach"]),
          updatedAt: z.string().max(40),
        }),
      )
      .max(60),
    goals: Macros,
    foodToday: Macros,
    foodDays: z.array(z.object({ date: z.string().max(10), totals: Macros, meals: z.number() })).max(14),
  }),
});

export async function POST(req: Request) {
  const auth = await authorize(req);
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  if (!parsed.data.message.trim() && parsed.data.images.length === 0) {
    return Response.json({ error: "Type a message or add a photo." }, { status: 400 });
  }

  try {
    const result = await coachReply({ ...parsed.data, context: parsed.data.context as CoachContext });
    return Response.json(result);
  } catch (e) {
    if (e instanceof CoachError) return Response.json({ error: e.message }, { status: 422 });
    if (e instanceof Anthropic.AuthenticationError) {
      console.error("Anthropic auth failed: check ANTHROPIC_API_KEY");
      return Response.json({ error: "The coach isn't set up yet (missing API key)." }, { status: 503 });
    }
    if (e instanceof Anthropic.RateLimitError) {
      return Response.json({ error: "Too many messages at once. Wait a minute and try again." }, { status: 429 });
    }
    if (e instanceof Anthropic.APIError) {
      console.error("Anthropic API error", e.status, e.message);
      return Response.json({ error: "Your coach couldn't reply just now. Please try again." }, { status: 502 });
    }
    console.error("coach failed", e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
