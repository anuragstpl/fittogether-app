// The Rust core (crates/fittogether-core) through Tauri commands: health-aware advice, plan
// templates and progress maths. In a plain browser a small stand-in answers instead, so the
// screens can be designed and tested without the app.
import { call, inApp } from "./native";

export type Condition =
  | "high_blood_pressure"
  | "type2_diabetes"
  | "knee_pain"
  | "lower_back_pain"
  | "asthma"
  | "high_cholesterol"
  | "pcos"
  | "thyroid"
  | "pregnancy";
export type Diet = "everything" | "vegetarian" | "vegan" | "pescatarian" | "halal" | "kosher";
export type Allergen = "peanuts" | "tree_nuts" | "dairy" | "eggs" | "gluten" | "soy" | "fish" | "shellfish" | "sesame";

export interface Health {
  age?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  activity?: "sedentary" | "light" | "moderate" | "active";
  conditions: Condition[];
  diet: Diet;
  allergies: Allergen[];
}

export const CONDITIONS: [Condition, string][] = [
  ["high_blood_pressure", "High blood pressure"],
  ["type2_diabetes", "Type 2 diabetes"],
  ["knee_pain", "Knee pain"],
  ["lower_back_pain", "Lower back pain"],
  ["asthma", "Asthma"],
  ["high_cholesterol", "High cholesterol"],
  ["pcos", "PCOS"],
  ["thyroid", "Thyroid condition"],
  ["pregnancy", "Pregnant or postpartum"],
];
export const DIETS: [Diet, string][] = [
  ["everything", "Everything"],
  ["vegetarian", "Vegetarian"],
  ["vegan", "Vegan"],
  ["pescatarian", "Pescatarian"],
  ["halal", "Halal"],
  ["kosher", "Kosher"],
];
export const ALLERGENS: [Allergen, string][] = [
  ["peanuts", "Peanuts"],
  ["tree_nuts", "Tree nuts"],
  ["dairy", "Dairy"],
  ["eggs", "Eggs"],
  ["gluten", "Gluten"],
  ["soy", "Soy"],
  ["fish", "Fish"],
  ["shellfish", "Shellfish"],
  ["sesame", "Sesame"],
];

export interface Move {
  name: string;
  dose: string;
}
export interface AdaptedMove extends Move {
  swappedFrom: string | null;
  because: string | null;
  how: string[];
}
export interface Session {
  title: string;
  minutes: number;
  moves: Move[];
}
export interface Template {
  id: string;
  name: string;
  weeks: number;
  daysPerWeek: number;
  level: string;
  category: string;
  summary: string;
}
export interface MealPick {
  slot: "breakfast" | "lunch" | "snack" | "dinner";
  when: string;
  name: string;
  kcal: number;
  protein: number;
  sodium: number;
  why: string;
}
export interface Advice {
  plannedAround: { label: string; kind: "health" | "food" }[];
  targets: { label: string; value: string }[];
  meals: MealPick[];
  movement: { title: string; tips: string[]; swaps: { from: string; to: string }[] }[];
  warning: string;
  disclaimer: string;
}
export interface DayLog {
  day: string;
  workoutMinutes: number;
  workoutDone: boolean;
  workoutName: string | null;
  steps: number;
  waterMl: number;
  mealsLogged: number;
  restDay: boolean;
}
export interface Rings {
  workout: number;
  steps: number;
  water: number;
  overall: number;
  label: string;
}
export interface Totals {
  workouts: number;
  minutes: number;
  steps: number;
}

// ---- commands --------------------------------------------------------------------------

export function advice(profile: Health, day: string): Promise<Advice> {
  return inApp ? call("advice", { profile, day }) : Promise.resolve(fake.advice(profile));
}
export function adapt(moves: Move[], profile: Health): Promise<AdaptedMove[]> {
  return inApp ? call("adapt", { moves, profile }) : Promise.resolve(moves.map((m) => ({ ...m, swappedFrom: null, because: null, how: [] })));
}
export function templates(): Promise<Template[]> {
  return inApp ? call("templates") : Promise.resolve(fake.templates);
}
export function templateWeek(id: string, week: number): Promise<(Session | null)[]> {
  return inApp ? call("template_week", { id, week }) : Promise.resolve(fake.week());
}
export function rings(log: DayLog, workoutGoal: number, stepsGoal: number, waterGoal: number): Promise<Rings> {
  if (inApp) return call("rings", { log, workoutGoal, stepsGoal, waterGoal });
  const f = (v: number, g: number) => (g ? Math.min(v / g, 1) : 1);
  const w = log.restDay || log.workoutDone ? 1 : f(log.workoutMinutes, workoutGoal);
  const s = f(log.steps, stepsGoal);
  const wa = f(log.waterMl, waterGoal);
  const o = (w * 2 + s + wa) / 4;
  return Promise.resolve({ workout: w, steps: s, water: wa, overall: o, label: log.restDay ? "Rest" : log.workoutDone ? "Done" : `${Math.round(o * 100)}%` });
}
export function streak(logs: DayLog[], today: string): Promise<number> {
  return inApp ? call("streak", { logs, today }) : Promise.resolve(logs.filter((l) => l.workoutDone).length);
}
export function crewStreak(members: DayLog[][], today: string): Promise<number> {
  return inApp ? call("crew_streak", { members, today }) : Promise.resolve(0);
}
export function totals(logs: DayLog[], from: string, to: string): Promise<Totals> {
  if (inApp) return call("totals", { logs, from, to });
  const ls = logs.filter((l) => l.day >= from && l.day <= to);
  return Promise.resolve({ workouts: ls.filter((l) => l.workoutDone).length, minutes: ls.reduce((a, l) => a + l.workoutMinutes, 0), steps: ls.reduce((a, l) => a + l.steps, 0) });
}
export function weeklyMinutes(logs: DayLog[], lastMonday: string, weeks: number): Promise<number[]> {
  return inApp ? call("weekly_minutes", { logs, lastMonday, weeks }) : Promise.resolve(Array.from({ length: weeks }, (_, i) => 60 + i * 15));
}
export function waterTarget(profile: Health): Promise<number> {
  return inApp ? call("water_ml", { profile }) : Promise.resolve(2000);
}
export function onTrack(done: number, target: number, start: string, end: string, today: string): Promise<boolean> {
  return inApp ? call("on_track", { done, target, start, end, today }) : Promise.resolve(true);
}

// ---- browser stand-in -----------------------------------------------------------------

const fake = {
  templates: [
    { id: "c25k", name: "Couch to 5K", weeks: 8, daysPerWeek: 3, level: "Beginner", category: "run", summary: "8 weeks · 3 days a week" },
    { id: "10k", name: "Spring 10K", weeks: 8, daysPerWeek: 4, level: "Intermediate", category: "run", summary: "8 weeks · 4 days a week" },
    { id: "strength", name: "Strength basics", weeks: 6, daysPerWeek: 3, level: "Beginner", category: "strength", summary: "6 weeks · 3 days a week" },
    { id: "knees", name: "Kind to knees", weeks: 6, daysPerWeek: 3, level: "All levels", category: "low", summary: "6 weeks · 3 days · no jumping" },
    { id: "back", name: "Back care flow", weeks: 4, daysPerWeek: 5, level: "All levels", category: "mobility", summary: "4 weeks · 15 min a day" },
  ] as Template[],
  week(): (Session | null)[] {
    const lower: Session = { title: "Lower body", minutes: 35, moves: [{ name: "Glute bridges", dose: "3 × 12" }, { name: "Wall sit", dose: "3 × 30 s" }, { name: "Side-lying leg raises", dose: "3 × 15" }, { name: "Cool-down stretch", dose: "7 min" }] };
    const run: Session = { title: "Easy run", minutes: 30, moves: [{ name: "Warm-up walk", dose: "5 min" }, { name: "Easy run", dose: "3 km" }, { name: "Calf stretch", dose: "2 × 30 s" }] };
    return [run, null, lower, run, null, { title: "Long run", minutes: 55, moves: [{ name: "Long easy run", dose: "7 km" }] }, null];
  },
  advice(p: Health): Advice {
    return {
      plannedAround: [
        ...p.conditions.map((c) => ({ label: CONDITIONS.find(([k]) => k === c)?.[1] ?? c, kind: "health" as const })),
        ...(p.diet !== "everything" ? [{ label: DIETS.find(([k]) => k === p.diet)?.[1] ?? p.diet, kind: "food" as const }] : []),
      ],
      targets: [
        { label: "Salt", value: "< 1,500 mg" },
        { label: "Protein", value: "~70 g" },
        { label: "Water", value: "2.25 L" },
      ],
      meals: [
        { slot: "breakfast", when: "Breakfast", name: "Overnight oats, berries & flax", kcal: 380, protein: 12, sodium: 120, why: "Very little salt" },
        { slot: "lunch", when: "Lunch", name: "Chickpea quinoa bowl, lemon-tahini", kcal: 520, protein: 20, sodium: 350, why: "Potassium-rich and low in salt" },
        { slot: "snack", when: "Snack", name: "Greek yoghurt, banana & walnuts", kcal: 240, protein: 14, sodium: 60, why: "Very little salt" },
        { slot: "dinner", when: "Dinner", name: "Lentil & spinach stew, brown rice", kcal: 560, protein: 24, sodium: 420, why: "Potassium-rich and low in salt" },
      ],
      movement: [
        { title: "Knee-friendly swaps", tips: ["Choose flat routes and soft surfaces when you run or walk."], swaps: [{ from: "Jump squats", to: "Glute bridges" }, { from: "Deep lunges", to: "Wall sit, half depth" }] },
      ],
      warning: "Stop and get help if you feel chest pain, dizziness, faintness or are very short of breath.",
      disclaimer: "General guidance from public health advice, not medical advice. Talk to your doctor before big changes.",
    };
  },
};
