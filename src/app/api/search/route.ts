import { authorize } from "@/lib/auth-server";
import { lookupBarcode, searchFoods } from "@/lib/nutrition";

export async function GET(req: Request) {
  const auth = await authorize(req);
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

  const params = new URL(req.url).searchParams;
  const barcode = params.get("barcode")?.trim();
  const q = params.get("q")?.trim();

  try {
    if (barcode) {
      const match = await lookupBarcode(barcode);
      return Response.json({ results: match ? [match] : [] });
    }
    if (!q || q.length < 2) return Response.json({ results: [] });
    const results = await searchFoods(q, 15);
    return Response.json({ results });
  } catch (e) {
    console.error("search failed", e);
    return Response.json({ error: "Food search is unavailable right now. Try again in a moment." }, { status: 502 });
  }
}
