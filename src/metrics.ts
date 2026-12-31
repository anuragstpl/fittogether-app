// What a daily log can hold. People pick what they track and, separately, what their crew
// may see; the database enforces the sharing (see crew_logs in supabase/migrations).
import type { Health } from "./core";
import type { LogSettings } from "./supa";

export interface Metric {
  key: string;
  label: string;
  hint?: string;
  /** Shared with the crew unless the person turns it off (only harmless ones). */
  shareByDefault: boolean;
}

export const METRICS: Metric[] = [
  { key: "calories_in", label: "Calories consumed", shareByDefault: false },
  { key: "calories_burned", label: "Calories burned", hint: "Extra exercise", shareByDefault: false },
  { key: "macros", label: "Macros", hint: "Protein, carbohydrates and fat", shareByDefault: false },
  { key: "meals", label: "Meals", shareByDefault: false },
  { key: "energy", label: "Energy level", shareByDefault: false },
  { key: "weight", label: "Weight", shareByDefault: false },
  { key: "sleep", label: "Hours slept", shareByDefault: false },
  { key: "fasted", label: "Hours fasted", shareByDefault: false },
  { key: "steps", label: "Steps", shareByDefault: true },
  { key: "walked", label: "Miles walked", shareByDefault: true },
  { key: "water", label: "Water", shareByDefault: false },
  { key: "workout", label: "Workout completed", shareByDefault: true },
  { key: "rest_day", label: "Rest day", shareByDefault: true },
  { key: "accomplishment", label: "Daily accomplishment", shareByDefault: true },
  { key: "notes", label: "Notes", shareByDefault: false },
];

export const metricLabel = (key: string, s?: LogSettings): string =>
  METRICS.find((m) => m.key === key)?.label ?? s?.custom?.find((c) => `c:${c.id}` === key)?.name ?? key;

/** What to suggest tracking, from the goals and food choices picked during setup. */
export function recommended(h: Health | null): string[] {
  const g = new Set(h?.goals ?? []);
  const d = new Set(h?.diets ?? []);
  const out = new Set<string>(["workout", "rest_day", "steps", "energy", "accomplishment"]);
  if (g.has("lose") || g.has("burn_fat")) ["calories_in", "calories_burned", "meals", "weight"].forEach((k) => out.add(k));
  if (g.has("build_muscle") || g.has("strong") || g.has("toned") || g.has("firmness")) ["macros", "meals", "weight"].forEach((k) => out.add(k));
  if (g.has("run") || g.has("move")) out.add("walked");
  if (g.has("blood_sugar")) ["meals", "walked", "sleep"].forEach((k) => out.add(k));
  if (g.has("energy")) out.add("sleep");
  if (g.has("ease")) out.add("notes");
  if (d.has("intermittent_fasting")) out.add("fasted");
  if (d.has("keto")) out.add("macros");
  return METRICS.map((m) => m.key).filter((k) => out.has(k));
}

/** Tracked metric keys; before the pop-up is answered, the suggestions. */
export function tracked(s: LogSettings, h: Health | null): string[] {
  return s.track ?? recommended(h);
}

export function isShared(s: LogSettings, key: string): boolean {
  const v = s.share?.[key];
  if (typeof v === "boolean") return v;
  return METRICS.find((m) => m.key === key)?.shareByDefault ?? false;
}

/** The share map with every built-in metric spelled out, so the database never has to guess. */
export function fullShare(s: LogSettings): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const m of METRICS) out[m.key] = isShared(s, m.key);
  for (const c of s.custom ?? []) out[`c:${c.id}`] = !!s.share?.[`c:${c.id}`];
  return out;
}
