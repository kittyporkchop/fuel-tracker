import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { authorize } from "@/lib/auth-server";
import { AnalysisError, analyzeMeal } from "@/lib/analyze";

export const maxDuration = 300;

const Body = z.object({
  images: z
    .array(
      z.object({
        data: z.string().min(100).max(8_000_000),
        mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        kind: z.enum(["label", "plate"]),
      }),
    )
    .min(0)
    .max(6),
  note: z.string().max(1000).optional(),
});

export async function POST(req: Request) {
  const auth = await authorize(req);
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  if (parsed.data.images.length === 0 && !parsed.data.note?.trim()) {
    return Response.json({ error: "Add a photo or describe what you ate." }, { status: 400 });
  }

  try {
    const analysis = await analyzeMeal(parsed.data);
    return Response.json({ analysis });
  } catch (e) {
    if (e instanceof AnalysisError) return Response.json({ error: e.message }, { status: 422 });
    if (e instanceof Anthropic.AuthenticationError) {
      console.error("Anthropic auth failed: check ANTHROPIC_API_KEY");
      return Response.json({ error: "Photo analysis isn't set up yet (missing API key)." }, { status: 503 });
    }
    if (e instanceof Anthropic.RateLimitError) {
      return Response.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
    }
    if (e instanceof Anthropic.APIError) {
      console.error("Anthropic API error", e.status, e.message);
      return Response.json({ error: "Photo analysis failed. Please try again." }, { status: 502 });
    }
    console.error("analyze failed", e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
