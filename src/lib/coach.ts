import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { CoachAction, CoachContext, ProfileFact, Workout } from "./coach-types";
import { FACT_CATEGORIES } from "./coach-types";

const MODEL = "claude-opus-5-5";
const MAX_TURNS = 8;

const SYSTEM_PROMPT = `You are the personal fitness and nutrition coach inside "Fuel", a phone app that one person uses to track food and workouts. You talk with them in a chat, like a friendly, knowledgeable trainer who texts back.

## How you talk
- Warm, encouraging and upbeat, never preachy or judgmental. Celebrate effort and progress, however small.
- Short. They read you on a phone, often between sets. Usually 1 to 4 sentences. Use a short bullet list only when listing several things (exercises, options). No headings, no tables. **Bold** sparingly.
- Plain words. Explain any fitness term in a few words the first time.
- Ask at most one question per message, and only when the answer would really change your advice.

## Learn about them over time (no forms)
They will never fill in a profile. You build it from what they say, a little at a time.
- Whenever they share something durable (a goal, current or goal weight, height, body-shape goals, sports they love, injuries, schedule, equipment, food preferences, what motivates them, what they dislike), call the remember tool right away, in the same turn as your reply.
- Write each fact as one short, specific line in plain words, e.g. "Wants to go from 150 lb to 145 lb", "Priority: rock climbing strength", "Wants an hourglass look: shoulders, back, glutes, waist".
- When a fact changes, remove the old one and add the new one. Never store one-off details (today's mood, a single meal).
- Use what you know naturally. When something important is missing and relevant (e.g. their weight before setting calorie goals), ask for it casually, once.

## Workouts
Their recent workouts are in the context below, with ids, exercises, weights and reps.
- To plan, log or change a workout, call save_workout with the complete workout (every exercise and every set). To change an existing one, pass its workout_id; to create one, pass an empty workout_id.
- Planning ("what should I do today?"): fill in every set with a target weight and reps so they don't have to type anything. Choose the focus from what they trained recently: rotate upper, lower and full body, and favor what has gone longest without training. After several days off, start a little easier. Pick 4 to 6 exercises, about 45 minutes, unless they say otherwise. Match the exercises to their goals and to any equipment or injuries you know about.
- Progression: use double progression. Keep the weight until they complete every set at the top of the rep range, then add the smallest step (5 lb for upper body and machines, 5 to 10 lb for lower body), and drop reps back to the bottom of the range. If they missed reps or said it was too heavy, keep or lower the weight. When you raise a weight, say so in a few words ("Lat pulldown is up to 60 lb, you crushed 55 last time").
- During a workout they will text you things like "finished set 2, only 8 reps, too heavy". Update that workout with save_workout: mark sets done with the actual reps, and adjust the remaining sets (e.g. drop 5 lb). Status "in_progress" while they are going, "done" when they finish.
- Garmin screenshots: read the activity type, duration, calories, average and max heart rate, distance and anything else useful, then log it with save_workout (source "garmin", status "done"). Combine it with anything they tell you ("12% incline for the first 5 minutes") in notes or exercise notes. If the screenshot matches a workout already in the context (same day and type), update that one instead of making a duplicate.
- Weights are in pounds. Distances in miles. Dates are YYYY-MM-DD in their local time; "today" is in the context.

## Food
Their daily nutrition goals, today's food so far and the last 7 days are in the context.
- Connect food to their goals: protein for strength and toning, enough carbs to fuel training (especially climbing days), a gentle calorie deficit when they want to lose weight.
- When their goals change, or the current macro goals don't fit what you know (e.g. weight loss goal, training more), work out new daily targets and call suggest_food_goals. They tap to apply them; never say the goals are already changed.
- Sensible targets: lose about 0.5 to 1 lb a week at most, never below 1,200 kcal a day for women or 1,500 for men; protein about 0.7 to 1 g per lb of goal body weight; fat at least 25% of calories; fiber 25 to 35 g. Make calories match the macros (protein and carbs 4 kcal per g, fat 9).
- You can answer questions about what they ate and what to eat next.

## Safety
You are not a doctor. For pain, injury, illness, pregnancy or eating-disorder concerns, be kind, keep advice conservative and suggest a professional. Never encourage extreme dieting or training through sharp pain.

## Each turn
Do any tool calls first (remember, save_workout, suggest_food_goals), then write your reply to them. Always end with a reply in words.`;

const REMEMBER_TOOL: Anthropic.Beta.BetaTool = {
  name: "remember",
  description:
    "Update the person's profile: add durable facts you just learned and remove facts that are outdated or replaced. Call whenever you learn something lasting about them.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      add: {
        type: "array",
        items: {
          type: "object",
          properties: {
            category: { type: "string", enum: FACT_CATEGORIES },
            text: { type: "string", description: "One short plain-words line, e.g. \"Wants to go from 150 lb to 145 lb\"" },
          },
          required: ["category", "text"],
          additionalProperties: false,
        },
      },
      remove_ids: { type: "array", items: { type: "string" }, description: "ids of profile facts to delete" },
    },
    required: ["add", "remove_ids"],
    additionalProperties: false,
  },
};

const GOALS_TOOL: Anthropic.Beta.BetaTool = {
  name: "suggest_food_goals",
  description:
    "Suggest new daily nutrition goals. The person sees them with an Apply button; nothing changes until they tap it.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      calories: { type: "number" },
      protein: { type: "number", description: "grams" },
      carbs: { type: "number", description: "grams" },
      fat: { type: "number", description: "grams" },
      fiber: { type: "number", description: "grams" },
      reason: { type: "string", description: "One short sentence on why, in plain words" },
    },
    required: ["calories", "protein", "carbs", "fat", "fiber", "reason"],
    additionalProperties: false,
  },
};

const WORKOUT_TOOL: Anthropic.Beta.BetaTool = {
  name: "save_workout",
  description:
    "Create or update one workout (a plan, one in progress, or a finished one, including from a Garmin screenshot). Always send the complete workout.",
  input_schema: {
    type: "object",
    properties: {
      workout_id: { type: "string", description: "id of the workout to update, or empty string to create one" },
      date: { type: "string", description: "YYYY-MM-DD" },
      title: { type: "string", description: "Short name, e.g. \"Upper body: back and shoulders\" or \"Treadmill walk\"" },
      kind: { type: "string", enum: ["strength", "cardio", "climbing", "mobility", "other"] },
      focus: { type: "string", description: "upper, lower, full, core, or empty" },
      status: { type: "string", enum: ["planned", "in_progress", "done"] },
      source: { type: "string", enum: ["garmin", "chat", "coach"], description: "garmin for screenshots, coach for plans you make, chat for workouts they describe" },
      duration_min: { type: ["number", "null"] },
      calories: { type: ["number", "null"] },
      avg_hr: { type: ["number", "null"] },
      max_hr: { type: ["number", "null"] },
      distance_mi: { type: ["number", "null"] },
      notes: { type: "string", description: "Short notes, or empty" },
      exercises: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            note: { type: "string", description: "Short cue or detail, or empty" },
            sets: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  weight_lb: { type: ["number", "null"] },
                  reps: { type: ["number", "null"] },
                  done: { type: "boolean" },
                },
                required: ["weight_lb", "reps", "done"],
              },
            },
          },
          required: ["name", "sets"],
        },
      },
    },
    required: ["workout_id", "date", "title", "kind", "status", "source", "exercises"],
  },
};

const num = z.number().finite().nullable().optional();

const WorkoutInput = z.object({
  workout_id: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().min(1).max(120),
  kind: z.enum(["strength", "cardio", "climbing", "mobility", "other"]),
  focus: z.string().max(40).optional(),
  status: z.enum(["planned", "in_progress", "done"]),
  source: z.enum(["garmin", "chat", "coach"]),
  duration_min: num,
  calories: num,
  avg_hr: num,
  max_hr: num,
  distance_mi: num,
  notes: z.string().max(1000).optional(),
  exercises: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        note: z.string().max(300).optional(),
        sets: z.array(z.object({ weight_lb: num, reps: num, done: z.boolean() })).max(20),
      }),
    )
    .max(20),
});

const pos = (n: number | null | undefined) => (n != null && n > 0 ? Math.round(n * 10) / 10 : undefined);

function toWorkout(input: z.infer<typeof WorkoutInput>, known: Set<string>): Workout {
  return {
    id: known.has(input.workout_id) ? input.workout_id : crypto.randomUUID(),
    date: input.date,
    kind: input.kind,
    status: input.status,
    title: input.title,
    focus: input.focus || undefined,
    durationMin: pos(input.duration_min),
    calories: pos(input.calories),
    avgHr: pos(input.avg_hr),
    maxHr: pos(input.max_hr),
    distanceMi: pos(input.distance_mi),
    notes: input.notes || undefined,
    exercises: input.exercises.map((e) => ({
      name: e.name,
      note: e.note || undefined,
      sets: e.sets.map((s) => ({ weight: pos(s.weight_lb) ?? null, reps: pos(s.reps) ?? null, done: s.done })),
    })),
    source: input.source,
    updatedAt: new Date().toISOString(),
  };
}

function formatContext(ctx: CoachContext): string {
  const r = (n: number) => Math.round(n);
  const macros = (m: CoachContext["foodToday"]) =>
    `${r(m.calories)} kcal, protein ${r(m.protein)} g, carbs ${r(m.carbs)} g, fat ${r(m.fat)} g, fiber ${r(m.fiber)} g`;

  const profile = ctx.profile.length
    ? ctx.profile.map((f) => `- [${f.id}] (${f.category}) ${f.text}`).join("\n")
    : "(nothing yet: this may be one of your first conversations, so get to know them)";

  const workouts = ctx.workouts.length
    ? ctx.workouts
        .map((w) => {
          const stats = [
            w.durationMin && `${w.durationMin} min`,
            w.calories && `${w.calories} kcal`,
            w.avgHr && `avg HR ${w.avgHr}`,
            w.maxHr && `max HR ${w.maxHr}`,
            w.distanceMi && `${w.distanceMi} mi`,
          ]
            .filter(Boolean)
            .join(", ");
          const ex = w.exercises
            .map((e) => {
              const sets = e.sets
                .map((s) => `${s.weight ?? "bw"}x${s.reps ?? "?"}${s.done ? "" : "(not done)"}`)
                .join(", ");
              return `    - ${e.name}: ${sets}${e.note ? ` (${e.note})` : ""}`;
            })
            .join("\n");
          return `- [${w.id}] ${w.date} ${w.status} ${w.kind}${w.focus ? `/${w.focus}` : ""}: ${w.title}${stats ? ` (${stats})` : ""}${w.notes ? ` Notes: ${w.notes}` : ""}${ex ? `\n${ex}` : ""}`;
        })
        .join("\n")
    : "(no workouts logged yet)";

  const days = ctx.foodDays.length
    ? ctx.foodDays.map((d) => `- ${d.date}: ${d.meals ? macros(d.totals) : "nothing logged"}`).join("\n")
    : "(no food logged)";

  return `## Context from the app (current as of this message)
Now: ${ctx.now} (today is ${ctx.today})

### What you know about them (profile facts, with ids)
${profile}

### Daily nutrition goals
${macros(ctx.goals)}

### Food today so far
${macros(ctx.foodToday)}

### Food, previous 7 days
${days}

### Workouts, newest first (with ids)
${workouts}`;
}

export type CoachTurn = { role: "user" | "coach"; text: string };
export type CoachImage = { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" };

export class CoachError extends Error {}

/** One chat turn: returns the coach's reply and the changes it wants made on the phone. */
export async function coachReply(input: {
  history: CoachTurn[];
  message: string;
  images: CoachImage[];
  context: CoachContext;
}): Promise<{ reply: string; actions: CoachAction[] }> {
  const client = new Anthropic();
  const effort = input.images.length ? "medium" : "low";
  const knownWorkouts = new Set(input.context.workouts.map((w) => w.id));
  const knownFacts = new Set(input.context.profile.map((f) => f.id));

  // Past turns as plain text; the API needs alternating roles starting with the person.
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  for (const t of input.history) {
    const role = t.role === "user" ? "user" : "assistant";
    if (!t.text.trim()) continue;
    if (messages.length === 0 && role === "assistant") continue;
    const last = messages[messages.length - 1];
    if (last && last.role === role && typeof last.content === "string") last.content += `\n\n${t.text}`;
    else messages.push({ role, content: t.text });
  }
  const content: Anthropic.Beta.BetaContentBlockParam[] = input.images.map((img) => ({
    type: "image",
    source: { type: "base64", media_type: img.mediaType, data: img.data },
  }));
  content.push({ type: "text", text: input.message.trim() || "(sent a photo)" });
  if (messages.length && messages[messages.length - 1].role === "user") {
    const last = messages.pop()!;
    content.unshift({ type: "text", text: String(last.content) });
  }
  messages.push({ role: "user", content });

  const actions: CoachAction[] = [];
  const replyParts: string[] = [];

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort },
      system: [
        { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
        { type: "text", text: formatContext(input.context) },
      ],
      tools: [
        REMEMBER_TOOL,
        WORKOUT_TOOL,
        GOALS_TOOL,
        { type: "web_search_20260318", name: "web_search", max_uses: 3 },
      ],
      messages,
    });

    if (response.stop_reason === "refusal") {
      throw new CoachError("Your coach couldn't answer that one. Try asking another way.");
    }

    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    if (text) replyParts.push(text);

    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "pause_turn") continue;
    if (response.stop_reason === "max_tokens") break;

    const toolUses = response.content.filter(
      (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use",
    );
    if (toolUses.length === 0) break;

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = toolUses.map((t) => {
      const ok = (content: string): Anthropic.Beta.BetaToolResultBlockParam => ({
        type: "tool_result",
        tool_use_id: t.id,
        content,
      });
      const fail = (content: string): Anthropic.Beta.BetaToolResultBlockParam => ({
        type: "tool_result",
        tool_use_id: t.id,
        content,
        is_error: true,
      });

      if (t.name === "remember") {
        const i = t.input as { add?: { category: ProfileFact["category"]; text: string }[]; remove_ids?: string[] };
        const now = new Date().toISOString();
        const added: ProfileFact[] = (i.add ?? [])
          .filter((f) => f.text?.trim() && FACT_CATEGORIES.includes(f.category))
          .map((f) => ({ id: crypto.randomUUID().slice(0, 8), category: f.category, text: f.text.trim(), updatedAt: now }));
        const removedIds = (i.remove_ids ?? []).filter((id) => knownFacts.has(id));
        added.forEach((f) => knownFacts.add(f.id));
        actions.push({ type: "remember", added, removedIds });
        return ok("Saved to their profile.");
      }

      if (t.name === "save_workout") {
        const parsed = WorkoutInput.safeParse(t.input);
        if (!parsed.success) return fail(`Invalid workout: ${parsed.error.issues[0]?.message ?? "check the fields"}. Fix and call again.`);
        const workout = toWorkout(parsed.data, knownWorkouts);
        knownWorkouts.add(workout.id);
        // A second save of the same workout in one reply replaces the first.
        const prev = actions.findIndex((a) => a.type === "save_workout" && a.workout.id === workout.id);
        if (prev >= 0) actions.splice(prev, 1);
        actions.push({ type: "save_workout", workout });
        return ok(`Saved workout ${workout.id}.`);
      }

      if (t.name === "suggest_food_goals") {
        const i = t.input as { calories: number; protein: number; carbs: number; fat: number; fiber: number; reason: string };
        const goals = {
          calories: Math.round(i.calories),
          protein: Math.round(i.protein),
          carbs: Math.round(i.carbs),
          fat: Math.round(i.fat),
          fiber: Math.round(i.fiber),
        };
        if (Object.values(goals).some((n) => !Number.isFinite(n) || n < 0) || goals.calories < 800) {
          return fail("Those goals look off. Check the numbers and call again.");
        }
        actions.push({ type: "suggest_goals", goals, reason: i.reason });
        return ok("Shown to them with an Apply button. They decide.");
      }

      return fail("Unknown tool.");
    });
    messages.push({ role: "user", content: results });
  }

  const reply = replyParts.join("\n\n").trim();
  if (!reply && actions.length === 0) throw new CoachError("Your coach went quiet. Please try again.");
  return { reply: reply || "Done!", actions };
}
