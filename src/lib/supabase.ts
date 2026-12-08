import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True when the app is set up for accounts and cloud sync. Otherwise it runs in on-device mode. */
export const cloudEnabled = Boolean(url && anonKey);

let browserClient: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!cloudEnabled) return null;
  if (!browserClient) browserClient = createClient(url!, anonKey!);
  return browserClient;
}
