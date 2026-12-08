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
  const code = process.env.APP_ACCESS_CODE;
  if (code && req.headers.get("x-access-code") !== code) {
    return { ok: false, status: 401, error: "Access code required." };
  }
  return { ok: true };
}
