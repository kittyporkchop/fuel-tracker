"use client";

import { applyActions, daysBetween, upsertWorkout } from "./coach-logic";
import type { ChatMessage, CoachAction, CoachContext, FoodDay, ProfileFact, Workout } from "./coach-types";
import { getStore, shiftDate, todayISO } from "./store";
import { totalOf } from "./types";

// The coach's memory lives on this phone, so each person (Dana, Ryan) has their own coach.
const MESSAGES_KEY = "fuel.coach.messages";
const PROFILE_KEY = "fuel.coach.profile";
const WORKOUTS_KEY = "fuel.workouts";
const MAX_MESSAGES = 300;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

export const getMessages = () => read<ChatMessage[]>(MESSAGES_KEY, []);
export function saveMessages(messages: ChatMessage[]) {
  const kept = messages.slice(-MAX_MESSAGES);
  try {
    write(MESSAGES_KEY, kept);
  } catch {
    // Storage full: drop photo thumbnails from older messages and try again.
    write(
      MESSAGES_KEY,
      kept.map((m, i) => (i < kept.length - 20 ? { ...m, images: undefined } : m)),
    );
  }
}
export const clearMessages = () => localStorage.removeItem(MESSAGES_KEY);

export const getProfile = () => read<ProfileFact[]>(PROFILE_KEY, []);
export const setProfile = (p: ProfileFact[]) => write(PROFILE_KEY, p);

export const listWorkouts = () => read<Workout[]>(WORKOUTS_KEY, []);
export function saveWorkout(w: Workout) {
  write(WORKOUTS_KEY, upsertWorkout(listWorkouts(), { ...w, updatedAt: new Date().toISOString() }));
}
export function deleteWorkout(id: string) {
  write(WORKOUTS_KEY, listWorkouts().filter((w) => w.id !== id));
}

/** Save the profile and workout changes the coach made. */
export function applyCoachActions(actions: CoachAction[]) {
  const next = applyActions({ profile: getProfile(), workouts: listWorkouts() }, actions);
  setProfile(next.profile);
  write(WORKOUTS_KEY, next.workouts);
}

/** Everything the coach should know, gathered fresh for each message. */
export async function buildContext(): Promise<CoachContext> {
  const store = getStore();
  const today = todayISO();
  const dates = Array.from({ length: 8 }, (_, i) => shiftDate(today, -i));
  const [goals, ...days] = await Promise.all([store.getGoals(), ...dates.map((d) => store.listEntries(d))]);
  const foodDays: FoodDay[] = days.slice(1).map((entries, i) => ({
    date: dates[i + 1],
    totals: totalOf(entries.flatMap((e) => e.items)),
    meals: entries.length,
  }));
  const workouts = listWorkouts()
    .filter((w) => daysBetween(w.date, today) <= 45)
    .slice(0, 40);
  return {
    now: new Date().toLocaleString(undefined, {
      weekday: "long",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
    today,
    profile: getProfile(),
    workouts,
    goals,
    foodToday: totalOf(days[0].flatMap((e) => e.items)),
    foodDays,
  };
}

/** Shrink a photo preview to a small thumbnail for the chat history. */
export async function thumbnail(dataUrl: string, max = 320): Promise<string> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}
