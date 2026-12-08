import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { searchFoods } from "./nutrition";
import { type LoggedItem, type MealAnalysis, roundMacros } from "./types";

export type AnalyzeImage = {
  /** base64 without the data: prefix */
  data: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp";
  /** What the photo shows. */
  kind: "label" | "plate";
};

export type AnalyzeInput = {
  images: AnalyzeImage[];
  /** Optional words from the person: "Siggi's vanilla, about half a cup". */
  note?: string;
};

const MODEL = "claude-opus-5-5";
const MAX_TURNS = 10;

const SYSTEM_PROMPT = `You estimate the nutrition of a meal for a personal calorie and macro tracker.

The person eats a lot of pre-cooked food (office cafeteria, packaged food) and usually has no kitchen scale. They send some of:
- "label" photos: a nutrition facts panel, a package or tub, or a posted ingredient list or menu card for a dish.
- "plate" photos: the food they actually ate, on a plate or in a bowl.
- A short note, which may name the food or state a portion ("about half a cup").

How to work:
1. Identify what was eaten. Use label photos to identify products and dishes, and plate photos to see what is actually there.
2. Get nutrition for each food from a trustworthy source, in this order:
   a. Numbers printed on a nutrition facts panel in a photo (source "label"). Read them exactly and scale them to the portion eaten.
   b. The food_db_search tool (USDA FoodData Central and Open Food Facts), for both plain foods ("egg, whole, cooked") and branded products ("Siggi's vanilla skyr").
   c. web_search, for branded, restaurant or cafeteria items the database does not have (source "web", with the page URL).
   d. Your own knowledge only as a last resort (source "estimate").
3. A cafeteria dish with an ingredient list: break it into its calorie-significant components (protein, starch, vegetables, sauce, cooking oil or butter) with an estimated amount of each. Leave out salt, spices and herbs. Remember that cooked dishes usually contain added fat.
4. Estimate the portion of each component from the plate photo, in grams and in an everyday measure ("about 3/4 cup", "1 palm-sized piece"). Use visual references: a standard dinner plate is about 10 to 11 inches across, a fork is about 7 inches long, a typical bowl holds about 2 cups. Without a plate photo, use the note, or one standard serving.
5. If the note states a portion, compare it with what the photo shows and say plainly in portion_check whether it looks right, and if not, what you see instead. Use the stated portion unless the photo clearly contradicts it.
6. Compute calories, protein, carbs, fat and fiber for the portion eaten (not per 100 g, not per serving unless that is what was eaten).
7. Finish by calling submit_meal exactly once with every item. Do not write a separate answer.

Confidence: "high" when nutrition comes from a label or exact product match and the portion is clear; "medium" for a good database match with a visual portion estimate; "low" when the food or portion is uncertain.

Keep the person's screen uncluttered. An item note is empty unless one assumption really changes the numbers, and then it is at most 8 words ("assumed cooked in 1 tsp oil"). The meal-level notes field is usually empty. portion_check is one short sentence.

Be quick. For common plain foods (egg, banana, rice, chicken breast) one food_db_search is enough; for a single packaged product, one search for that product. Don't search for things the label photo already answers.`;

const FOOD_DB_TOOL: Anthropic.Beta.BetaTool = {
  name: "food_db_search",
  description:
    "Search USDA FoodData Central and Open Food Facts for a food. Returns up to 6 matches with nutrition per 100 g and per reference serving. Use short queries: a product name with brand, or a plain food name.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      query: { type: "string", description: "e.g. \"siggi's vanilla skyr\" or \"chicken breast roasted\"" },
    },
    required: ["query"],
    additionalProperties: false,
  },
};

const SUBMIT_TOOL: Anthropic.Beta.BetaTool = {
  name: "submit_meal",
  description: "Submit the final itemized nutrition estimate for the meal. Call exactly once, at the end.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      title: { type: "string", description: "Short meal name, e.g. \"Chicken burrito bowl\"" },
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            brand: { type: "string", description: "Empty string if none" },
            portion: { type: "string", description: "Everyday measure, e.g. \"about 1/2 cup\"" },
            grams: { type: "number", description: "Estimated grams eaten" },
            calories: { type: "number" },
            protein: { type: "number" },
            carbs: { type: "number" },
            fat: { type: "number" },
            fiber: { type: "number" },
            confidence: { type: "string", enum: ["high", "medium", "low"] },
            source: { type: "string", enum: ["label", "usda", "openfoodfacts", "web", "estimate"] },
            source_url: { type: "string", description: "Empty string if none" },
            note: { type: "string", description: "Empty string if none" },
          },
          required: [
            "name", "brand", "portion", "grams", "calories", "protein", "carbs", "fat", "fiber",
            "confidence", "source", "source_url", "note",
          ],
          additionalProperties: false,
        },
      },
      portion_check: {
        type: "string",
        description: "Feedback on a portion stated in the note. Empty string if no portion was stated.",
      },
      notes: { type: "string", description: "Anything the person should know. Empty string if nothing." },
    },
    required: ["title", "items", "portion_check", "notes"],
    additionalProperties: false,
  },
};

type SubmitInput = {
  title: string;
  items: {
    name: string;
    brand: string;
    portion: string;
    grams: number;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    confidence: "high" | "medium" | "low";
    source: "label" | "usda" | "openfoodfacts" | "web" | "estimate";
    source_url: string;
    note: string;
  }[];
  portion_check: string;
  notes: string;
};

function isSubmitInput(x: unknown): x is SubmitInput {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return typeof o.title === "string" && Array.isArray(o.items);
}

function toAnalysis(input: SubmitInput): MealAnalysis {
  const items: LoggedItem[] = input.items.map((i) => ({
    id: crypto.randomUUID(),
    name: i.name,
    brand: i.brand || undefined,
    source: i.source,
    sourceUrl: i.source_url || undefined,
    portion: i.portion,
    grams: i.grams > 0 ? Math.round(i.grams) : undefined,
    macros: roundMacros({
      calories: Math.max(0, i.calories),
      protein: Math.max(0, i.protein),
      carbs: Math.max(0, i.carbs),
      fat: Math.max(0, i.fat),
      fiber: Math.max(0, i.fiber),
    }),
    confidence: i.confidence,
    note: i.note || undefined,
  }));
  return {
    title: input.title,
    items,
    portionCheck: input.portion_check || undefined,
    notes: input.notes || undefined,
  };
}

async function runFoodSearch(query: string): Promise<string> {
  const matches = await searchFoods(query, 6);
  if (matches.length === 0) return `No matches for "${query}".`;
  return JSON.stringify(
    matches.map((m) => ({
      name: m.name,
      brand: m.brand,
      source: m.source,
      url: m.sourceUrl,
      serving: m.serving,
      serving_grams: m.servingGrams,
      per_serving: m.perServing,
      per_100g: m.per100g,
    })),
  );
}

export class AnalysisError extends Error {}

export async function analyzeMeal(input: AnalyzeInput): Promise<MealAnalysis> {
  const client = new Anthropic();
  // Text-only requests ("2 eggs and toast") need little reasoning; photos need more.
  const effort = input.images.length === 0 ? "low" : "medium";

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  input.images.forEach((img, i) => {
    content.push({
      type: "text",
      text: `Photo ${i + 1} (${img.kind === "label" ? "label, package or ingredient list" : "plate: what I ate"}):`,
    });
    content.push({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } });
  });
  content.push({
    type: "text",
    text: input.note?.trim()
      ? `My note: ${input.note.trim()}`
      : "No note. Work from the photos.",
  });

  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content }];

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort },
      system: SYSTEM_PROMPT,
      tools: [
        FOOD_DB_TOOL,
        { type: "web_search_20260318", name: "web_search", max_uses: 4 },
        SUBMIT_TOOL,
      ],
      messages,
    });

    if (response.stop_reason === "refusal") {
      throw new AnalysisError("The photo couldn't be analyzed. Try another photo or search instead.");
    }
    if (response.stop_reason === "max_tokens") {
      throw new AnalysisError("The analysis ran too long. Try fewer photos at once.");
    }

    // Keep the assistant turn exactly as returned (thinking blocks included).
    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "pause_turn") continue;

    const toolUses = response.content.filter(
      (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use",
    );

    const submit = toolUses.find((t) => t.name === "submit_meal");
    if (submit) {
      if (!isSubmitInput(submit.input)) throw new AnalysisError("The analysis came back incomplete. Please try again.");
      return toAnalysis(submit.input);
    }

    if (toolUses.length === 0) {
      // Model ended without submitting: ask it to finish.
      messages.push({ role: "user", content: [{ type: "text", text: "Please call submit_meal with your estimate now." }] });
      continue;
    }

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = await Promise.all(
      toolUses.map(async (t): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
        if (t.name !== "food_db_search") {
          return { type: "tool_result", tool_use_id: t.id, content: "Unknown tool.", is_error: true };
        }
        const query = (t.input as { query?: unknown })?.query;
        if (typeof query !== "string" || !query.trim()) {
          return { type: "tool_result", tool_use_id: t.id, content: "Missing query.", is_error: true };
        }
        try {
          return { type: "tool_result", tool_use_id: t.id, content: await runFoodSearch(query) };
        } catch (e) {
          return {
            type: "tool_result",
            tool_use_id: t.id,
            content: `Food database unavailable (${e instanceof Error ? e.message : "error"}). Use web_search instead.`,
            is_error: true,
          };
        }
      }),
    );
    messages.push({ role: "user", content: results });
  }

  throw new AnalysisError("The analysis took too many steps. Please try again.");
}
