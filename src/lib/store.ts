"use client";

import { getSupabase } from "./supabase";
import { DEFAULT_GOALS, type Goals, type LogEntry, type LoggedItem } from "./types";

/** Where the log lives. On-device (localStorage) when cloud sync isn't set up, Supabase otherwise. */
export interface Store {
  getGoals(): Promise<Goals>;
  setGoals(goals: Goals): Promise<void>;
  listEntries(date: string): Promise<LogEntry[]>;
  saveEntry(entry: LogEntry): Promise<void>;
  deleteEntry(id: string): Promise<void>;
  /** Distinct recently logged items, newest first, for one-tap re-logging. */
  recentItems(limit?: number): Promise<LoggedItem[]>;
}

// ---------- On-device ----------

const GOALS_KEY = "fuel.goals";
const ENTRIES_KEY = "fuel.entries";

function readEntries(): LogEntry[] {
  try {
    return JSON.parse(localStorage.getItem(ENTRIES_KEY) ?? "[]") as LogEntry[];
  } catch {
    return [];
  }
}

function writeEntries(entries: LogEntry[]) {
  localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
}

function dedupeRecent(entries: LogEntry[], limit: number): LoggedItem[] {
  const seen = new Set<string>();
  const out: LoggedItem[] = [];
  const sorted = [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const e of sorted) {
    for (const item of e.items) {
      const key = `${item.name.toLowerCase()}|${(item.brand ?? "").toLowerCase()}|${item.portion.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export const localStore: Store = {
  async getGoals() {
    try {
      const raw = localStorage.getItem(GOALS_KEY);
      return raw ? { ...DEFAULT_GOALS, ...(JSON.parse(raw) as Goals) } : DEFAULT_GOALS;
    } catch {
      return DEFAULT_GOALS;
    }
  },
  async setGoals(goals) {
    localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
  },
  async listEntries(date) {
    return readEntries()
      .filter((e) => e.date === date)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },
  async saveEntry(entry) {
    const entries = readEntries().filter((e) => e.id !== entry.id);
    entries.push(entry);
    writeEntries(entries);
  },
  async deleteEntry(id) {
    writeEntries(readEntries().filter((e) => e.id !== id));
  },
  async recentItems(limit = 20) {
    return dedupeRecent(readEntries(), limit);
  },
};

// ---------- Cloud (Supabase) ----------

type EntryRow = {
  id: string;
  user_id: string;
  date: string;
  meal: LogEntry["meal"];
  title: string | null;
  items: LoggedItem[];
  created_at: string;
};

function rowToEntry(r: EntryRow): LogEntry {
  return {
    id: r.id,
    date: r.date,
    meal: r.meal,
    title: r.title ?? undefined,
    items: r.items,
    createdAt: r.created_at,
  };
}

async function requireUser() {
  const supabase = getSupabase()!;
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) throw new Error("Not signed in");
  return { supabase, userId: user.id };
}

export const cloudStore: Store = {
  async getGoals() {
    const { supabase, userId } = await requireUser();
    const { data, error } = await supabase
      .from("goals")
      .select("calories, protein, carbs, fat, fiber")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return data ? (data as Goals) : DEFAULT_GOALS;
  },
  async setGoals(goals) {
    const { supabase, userId } = await requireUser();
    const { error } = await supabase
      .from("goals")
      .upsert({ user_id: userId, ...goals, updated_at: new Date().toISOString() });
    if (error) throw error;
  },
  async listEntries(date) {
    const { supabase, userId } = await requireUser();
    const { data, error } = await supabase
      .from("entries")
      .select("*")
      .eq("user_id", userId)
      .eq("date", date)
      .order("created_at");
    if (error) throw error;
    return (data as EntryRow[]).map(rowToEntry);
  },
  async saveEntry(entry) {
    const { supabase, userId } = await requireUser();
    const { error } = await supabase.from("entries").upsert({
      id: entry.id,
      user_id: userId,
      date: entry.date,
      meal: entry.meal,
      title: entry.title ?? null,
      items: entry.items,
      created_at: entry.createdAt,
    });
    if (error) throw error;
  },
  async deleteEntry(id) {
    const { supabase } = await requireUser();
    const { error } = await supabase.from("entries").delete().eq("id", id);
    if (error) throw error;
  },
  async recentItems(limit = 20) {
    const { supabase, userId } = await requireUser();
    const { data, error } = await supabase
      .from("entries")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(60);
    if (error) throw error;
    return dedupeRecent((data as EntryRow[]).map(rowToEntry), limit);
  },
};

export function getStore(): Store {
  return getSupabase() ? cloudStore : localStore;
}

// ---------- Helpers ----------

export function todayISO(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function shiftDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return todayISO(new Date(y, m - 1, d + days));
}

export function guessMeal(d = new Date()): LogEntry["meal"] {
  const h = d.getHours();
  if (h < 10) return "breakfast";
  if (h < 15) return "lunch";
  if (h >= 17 && h < 22) return "dinner";
  return "snack";
}
