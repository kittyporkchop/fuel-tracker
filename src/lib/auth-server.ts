import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Gate for the API routes that cost money (photo analysis) or hit rate-limited services.
 * - With Supabase configured: the request must carry a signed-in user's access token.
 * - Otherwise, if APP_ACCESS_CODE is set: the request must send it in x-access-code.
 * - Otherwise (local development): open.
 */
export async function authorize(req: Request): Promise<{ ok: true; userId?: string } | { ok: false; status: number; error: string }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && anon) {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return { ok: false, status: 401, error: "Please sign in." };
    const supabase = createClient(url, anon, { auth: { persistSession: false } });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return { ok: false, status: 401, error: "Your session expired. Please sign in again." };
    return { ok: true, userId: data.user.id };
  }
  const code = process.env.APP_ACCESS_CODE?.trim();
  if (code && !codeMatches(req.headers.get("x-access-code"), code)) {
    return { ok: false, status: 401, error: "ACCESS_CODE" };
  }
  return { ok: true };
}

/** Forgiving comparison: ignores spaces at either end and capital letters (phone keyboards add both). */
export function codeMatches(given: string | null, expected: string): boolean {
  if (!given) return false;
  return decodeURIComponent(given).trim().toLowerCase() === expected.trim().toLowerCase();
}

/** What the Goals page shows when checking a code. */
export function accessCodeStatus(given: string | null): "not-needed" | "ok" | "wrong" {
  const code = process.env.APP_ACCESS_CODE?.trim();
  if (!code || process.env.NEXT_PUBLIC_SUPABASE_URL) return "not-needed";
  return codeMatches(given, code) ? "ok" : "wrong";
}
