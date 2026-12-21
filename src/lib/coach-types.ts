import type { Goals, Macros } from "./types";

/** Something the coach has learned about you, in plain words. */
export type FactCategory = "goal" | "body" | "activity" | "food" | "health" | "schedule" | "preference";

export const FACT_CATEGORIES: FactCategory[] = ["goal", "body", "activity", "food", "health", "schedule", "preference"];

export const FACT_LABELS: Record<FactCategory, string> = {
  goal: "Goals",
  body: "Body",
  activity: "Training",
  food: "Food",
  health: "Health",
  schedule: "Schedule",
  preference: "Likes and dislikes",
};

export type ProfileFact = {
  id: string;
  category: FactCategory;
  text: string;
  updatedAt: string;
};

export type WorkoutSet = {
  /** Pounds. null for bodyweight or timed sets. */
  weight: number | null;
  reps: number | null;
  done: boolean;
};

export type Exercise = {
  name: string;
  sets: WorkoutSet[];
  /** Short cue or detail, e.g. "12% incline first 5 min". */
  note?: string;
};

export type WorkoutKind = "strength" | "cardio" | "climbing" | "mobility" | "other";
export type WorkoutStatus = "planned" | "in_progress" | "done";

export type Workout = {
  id: string;
  date: string; // YYYY-MM-DD
  kind: WorkoutKind;
  status: WorkoutStatus;
  title: string;
  /** e.g. "upper", "lower", "full", "core", "" */
  focus?: string;
  durationMin?: number;
  calories?: number;
  avgHr?: number;
  maxHr?: number;
  distanceMi?: number;
  notes?: string;
  exercises: Exercise[];
  source: "garmin" | "chat" | "coach";
  updatedAt: string;
};

export type CoachAction =
  | { type: "remember"; added: ProfileFact[]; removedIds: string[] }
  | { type: "save_workout"; workout: Workout }
  | { type: "suggest_goals"; goals: Goals; reason: string; applied?: boolean };

export type ChatMessage = {
  id: string;
  role: "user" | "coach";
  text: string;
  /** Small thumbnails of attached photos (data URLs). */
  images?: string[];
  actions?: CoachAction[];
  createdAt: string;
};

export type FoodDay = { date: string; totals: Macros; meals: number };

/** What the phone tells the coach about you on each message. */
export type CoachContext = {
  /** Local date and time in words, e.g. "Wednesday, Dec 9, 2026, 6:40 PM". */
  now: string;
  today: string;
  profile: ProfileFact[];
  workouts: Workout[];
  goals: Goals;
  foodToday: Macros;
  foodDays: FoodDay[];
};
