"use client";

import { getSupabase } from "./supabase";
import type { FoodMatch, MealAnalysis } from "./types";

const ACCESS_CODE_KEY = "fuel.accessCode";

export function getAccessCode() {
  return typeof window === "undefined" ? "" : localStorage.getItem(ACCESS_CODE_KEY) ?? "";
}
export function setAccessCode(code: string) {
  localStorage.setItem(ACCESS_CODE_KEY, code);
}

async function authHeaders(): Promise<Record<string, string>> {
  const supabase = getSupabase();
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
  }
  const code = getAccessCode();
  return code ? { "x-access-code": code } : {};
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { ...(init?.headers ?? {}), ...(await authHeaders()) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status);
  return body;
}

export async function searchFood(q: string, signal?: AbortSignal): Promise<FoodMatch[]> {
  const { results } = await call<{ results: FoodMatch[] }>(`/api/search?q=${encodeURIComponent(q)}`, { signal });
  return results;
}

export type PhotoInput = { data: string; mediaType: "image/jpeg"; kind: "label" | "plate"; preview: string };

export async function analyzeMeal(photos: PhotoInput[], note: string): Promise<MealAnalysis> {
  const { analysis } = await call<{ analysis: MealAnalysis }>("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      images: photos.map(({ data, mediaType, kind }) => ({ data, mediaType, kind })),
      note: note || undefined,
    }),
  });
  return analysis;
}

/** Shrink a camera photo to at most 1568 px on its long side, as JPEG. Keeps uploads fast. */
export async function prepareImage(file: File, kind: "label" | "plate"): Promise<PhotoInput> {
  const bitmap = await createImageBitmap(file);
  const max = 1568;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  return { data: dataUrl.split(",")[1], mediaType: "image/jpeg", kind, preview: dataUrl };
}
