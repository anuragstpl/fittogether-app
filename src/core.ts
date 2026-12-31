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
/** Extra eating preferences, kept in `diets` only (app 1.0.0 reads the single `diet`). */
export type DietExtra = "keto" | "paleo" | "dairy_free" | "gluten_free" | "organic" | "sugar_free" | "low_sugar" | "intermittent_fasting";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active" | "extra_active";
export type Allergen = "peanuts" | "tree_nuts" | "dairy" | "eggs" | "gluten" | "soy" | "fish" | "shellfish" | "sesame";

export interface Health {
  age?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  /** The four levels app 1.0.0 knows, kept in step with activityLevel. */
  activity?: "sedentary" | "light" | "moderate" | "active";
  activityLevel?: ActivityLevel | null;
  sex?: "female" | "male" | null;
  conditions: Condition[];
  diet: Diet;
  diets?: (Diet | DietExtra)[];
  fasting?: { start: string; end: string } | null;
  allergies: Allergen[];
  allergiesOther?: string;
  targetKg?: number | null;
  targetBmi?: number | null;
  targetDate?: string | null;
  goals?: string[];
  daysPerWeek?: number | null;
  minutes?: number | null;
  areas?: string[];
  scenario?: "more" | "balanced" | "less" | null;
}

export const ACTIVITY: [ActivityLevel, string, string][] = [
  ["sedentary", "Sedentary", "Little or no exercise"],
  ["light", "Light", "Exercise 1–3 times per week"],
  ["moderate", "Moderate", "Exercise 4–5 times per week"],
  ["active", "Active", "Daily exercise or intense exercise 3–4 times per week"],
  ["very_active", "Very active", "Intense exercise 6–7 times per week"],
  ["extra_active", "Extra active", "Very intense daily exercise or a physically demanding job"],
];
/** The closest of the four old levels, for app 1.0.0. */
export function legacyActivity(l: ActivityLevel): NonNullable<Health["activity"]> {
  return l === "very_active" || l === "extra_active" ? "active" : l;
}
export const DIET_EXTRAS: [DietExtra, string][] = [
  ["keto", "Keto"],
  ["paleo", "Paleo"],
  ["dairy_free", "Dairy-free"],
  ["gluten_free", "Gluten-free"],
  ["organic", "Organic"],
  ["sugar_free", "Sugar-free"],
  ["low_sugar", "Low sugar"],
  ["intermittent_fasting", "Intermittent fasting"],
];
/** Hours from the start of a fast to its end ("19:00" to "11:00" is 16). */
export function fastingHours(start: string, end: string): number | null {
  const m = (t: string) => {
    const x = t.match(/^(\d{1,2}):(\d{2})/);
    return x ? Number(x[1]) * 60 + Number(x[2]) : NaN;
  };
  const s = m(start);
  const e = m(end);
  if (Number.isNaN(s) || Number.isNaN(e)) return null;
  const mins = (e + 1440 - s) % 1440;
  return mins === 0 ? 24 : Math.round((mins / 60) * 10) / 10;
}

export const GOALS: [string, string][] = [
  ["lose", "Lose weight"],
  ["burn_fat", "Burn fat"],
  ["toned", "Get toned"],
  ["build_muscle", "Build muscle"],
  ["strong", "Get stronger"],
  ["firmness", "Improve body firmness"],
  ["run", "Run a 5K or 10K"],
  ["move", "Move every day"],
  ["blood_sugar", "Lower blood sugar"],
  ["ease", "Ease back or joint pain"],
  ["energy", "More energy"],
];
export const AREAS: [string, string][] = [
  ["full", "All / Full body"],
  ["arms", "Arms"],
  ["upper_back", "Upper back"],
  ["lower_back", "Lower back"],
  ["chest", "Chest"],
  ["shoulders", "Shoulders"],
  ["abs", "Abs"],
  ["hips", "Hips"],
  ["legs", "Legs"],
  ["glutes", "Glutes"],
  ["inner_thighs", "Inner thighs"],
  ["calves", "Calves"],
  ["upper", "Upper body"],
  ["lower", "Lower body"],
];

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
  part?: "warmup" | "main" | "cooldown" | null;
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
  carbs?: number;
  fat?: number;
  sodium: number;
  why: string;
}
export interface Advice {
  plannedAround: { label: string; kind: "health" | "food" }[];
  targets: { label: string; value: string }[];
  meals: MealPick[];
  movement: { title: string; tips: string[]; swaps: { from: string; to: string }[] }[];
  cautions?: string[];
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

export interface Scenario {
  key: "more" | "balanced" | "less";
  title: string;
  eat: number;
  burn: number;
}
export interface CaloriePlan {
  kind: "lose" | "gain" | "maintain" | "none";
  bmi: number | null;
  bmiLabel: string | null;
  bmr: number;
  tdee: number;
  targetKg: number | null;
  targetBmi: number | null;
  changeKg: number;
  weeks: number | null;
  perWeekKg: number;
  deficit: number;
  calories: number;
  floor: number;
  realistic: boolean;
  suggestedDate: string | null;
  planDate: string | null;
  scenarios: Scenario[];
  notes: string[];
}
export interface PlanSpec {
  goals: string[];
  days: number;
  minutes: number;
  areas: string[];
  level?: string;
}

// ---- commands --------------------------------------------------------------------------

export function caloriePlan(profile: Health, today: string): Promise<CaloriePlan> {
  return inApp ? call("calorie_plan", { profile, today }) : Promise.resolve(fake.calories(profile, today));
}
export function customWeek(spec: PlanSpec, week: number): Promise<(Session | null)[]> {
  return inApp ? call("custom_week", { spec, week }) : Promise.resolve(fake.week());
}
export function planName(spec: PlanSpec): Promise<string> {
  return inApp ? call("plan_name", { spec }) : Promise.resolve("Your plan");
}
/** The daily calories to eat for the way someone picked (balanced unless they chose). */
export function chosenScenario(c: CaloriePlan, h: Health | null): Scenario | null {
  if (c.kind !== "lose") return null;
  const want = h?.scenario ?? "balanced";
  return c.scenarios.find((s) => s.key === want) ?? c.scenarios[1] ?? null;
}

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

const FACTOR: Record<ActivityLevel, number> = { sedentary: 1.2, light: 1.375, moderate: 1.465, active: 1.55, very_active: 1.725, extra_active: 1.9 };

const fake = {
  // A short copy of crates/fittogether-core/src/calories.rs for design work in a browser.
  calories(p: Health, today: string): CaloriePlan {
    const kg = p.weightKg ?? 0;
    const cm = p.heightCm ?? 0;
    const none: CaloriePlan = { kind: "none", bmi: null, bmiLabel: null, bmr: 0, tdee: 0, targetKg: null, targetBmi: null, changeKg: 0, weeks: null, perWeekKg: 0, deficit: 0, calories: 0, floor: 1200, realistic: true, suggestedDate: null, planDate: null, scenarios: [], notes: ["Add your age, height and weight to see your daily calories."] };
    if (!kg || !cm || !p.age) return none;
    const bmr = 10 * kg + 6.25 * cm - 5 * p.age + (p.sex === "male" ? 5 : p.sex === "female" ? -161 : -78);
    const tdee = Math.round(bmr * FACTOR[p.activityLevel ?? (p.activity as ActivityLevel) ?? "light"]);
    const m2 = (cm / 100) ** 2;
    const target = p.targetKg ?? (p.targetBmi ? p.targetBmi * m2 : null);
    const floor = p.sex === "male" ? 1500 : p.sex === "female" ? 1200 : 1350;
    const change = target ? kg - target : 0;
    const plan: CaloriePlan = { ...none, kind: "maintain", bmi: Math.round((kg / m2) * 10) / 10, bmiLabel: "", bmr: Math.round(bmr), tdee, calories: tdee, floor, targetKg: target, targetBmi: target ? Math.round((target / m2) * 10) / 10 : null, changeKg: Math.round(change * 10) / 10, notes: [] };
    if (change < 0.5) return plan;
    const lb = change / 0.453592;
    const weeksAsked = p.targetDate ? (new Date(p.targetDate).getTime() - new Date(today).getTime()) / 6048e5 : 0;
    const weeks = Math.max(1, weeksAsked > 0 && lb / weeksAsked <= 1.5 ? weeksAsked : Math.ceil(lb / 1));
    const deficit = Math.round((((lb / weeks) * 500) / 10)) * 10;
    const sc = (share: number, key: Scenario["key"], title: string): Scenario => {
      let burn = Math.round((deficit * share) / 10) * 10;
      let eat = tdee - (deficit - burn);
      if (eat < floor) {
        burn += floor - eat;
        eat = floor;
      }
      return { key, title, eat: Math.round(eat / 10) * 10, burn };
    };
    const scenarios = [sc(0.6, "more", "Eat more, move more"), sc(0.3, "balanced", "Balanced approach"), sc(0, "less", "Eat less, move less")];
    return { ...plan, kind: "lose", weeks: Math.round(weeks), perWeekKg: Math.round((lb / weeks) * 0.453592 * 100) / 100, deficit, scenarios, calories: scenarios[2].eat, realistic: weeksAsked > 0 && weeks === weeksAsked };
  },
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
