// A stand-in for supa.ts with a made-up crew, for store screenshots and design checks
// (`vite build --mode demo`). Nothing here reaches Supabase. The engine (advice, plans,
// rings) is the real one: in the app, or through the bridge in scripts/store-shots.
import type { Health } from "./core";
import type { Crew, CrewLog, Goal, Invite, Log, MemberDay, Profile, Resource, Settings, Tip } from "./supa";

export type { Crew, CrewLog, CustomMetric, Goal, Invite, Log, LogSettings, MemberDay, PlanRef, Profile, Resource, Settings, Tip, TipSettings } from "./supa";
export { emptyLog, words } from "./supa.ts";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayOf = (offset: number) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return iso(d);
};
const mondayOffset = () => (new Date().getDay() + 6) % 7; // days since Monday
const wait = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 30));

const ME = "me";
const plan = { templateId: "c25k", name: "Couch to 5K", startDate: dayOf(-mondayOffset() - 14), weeks: 8 };

const profile: Profile = {
  id: ME, username: "maya", display_name: "Maya", color: "#ff8a66", units: "metric",
  share_progress: true, share_workouts: true, share_steps: true, reminder_time: "07:00",
  onboarded: true, pro_until: null, plan,
};
const health: Health = {
  age: 34, sex: "female", heightCm: 165, weightKg: 76, activity: "light", activityLevel: "light", conditions: ["high_blood_pressure", "knee_pain"],
  diet: "vegetarian", diets: ["vegetarian", "low_sugar"], allergies: ["peanuts"], targetKg: 68, targetDate: dayOf(140),
  goals: ["lose", "toned"], daysPerWeek: 4, minutes: 30, areas: ["glutes", "abs"], scenario: "balanced",
};
const settings: Settings = {
  log: { setup: true, track: ["calories_in", "meals", "weight", "sleep", "steps", "workout", "rest_day", "accomplishment", "notes"], share: { steps: true, workout: true, rest_day: true, accomplishment: true, meals: false, weight: false } },
  tips: { popups: true },
};

const crew: Crew = {
  id: "crew1", name: "Morning Movers", owner_id: ME, invite_code: "MOVE-4821",
  goal_title: "Run 100 km together", goal_target: 100, goal_unit: "km",
  goal_start: dayOf(-20), goal_end: dayOf(10), plan,
};

// Maya's last eight weeks: runs on plan days (Mon, Wed, Sat), walks on the others.
const logs: Log[] = [];
for (let i = -56; i <= 0; i++) {
  const day = dayOf(i);
  const wd = (new Date(day + "T12:00:00").getDay() + 6) % 7;
  const run = [0, 2, 5].includes(wd);
  const skipped = i === -33 || i === -19;
  const isToday = i === 0;
  logs.push({
    day,
    workout_minutes: isToday ? 0 : run && !skipped ? 30 + (i % 3) * 2 : i % 4 === 0 ? 15 : 0,
    workout_done: !isToday && run && !skipped,
    workout_name: run && !skipped && !isToday ? "Run-walk" : null,
    moves_done: [],
    distance_km: run && !skipped && !isToday ? 3.2 : 0,
    steps: isToday ? 6420 : 6000 + ((i * 937) % 4200),
    water_ml: isToday ? 1250 : 1750 + ((i * 113) % 750),
    meals: isToday ? { breakfast: true } : { breakfast: true, lunch: true, dinner: i % 2 === 0 },
    energy: isToday ? null : i % 3 === 0 ? "great" : "good",
    rest_day: !run && wd === 6,
  });
}

const goals: Goal[] = [
  { id: "g1", title: "Run 5K without stopping", kind: "distance", target: 5, current: 3.2, unit: "km", due: dayOf(40), visibility: "shared" },
  { id: "g2", title: "Work out 3 times a week", kind: "frequency", target: 3, current: 2, unit: "workouts", due: null, visibility: "shared" },
  { id: "g3", title: "Drink 2 L of water a day", kind: "custom", target: 14, current: 9, unit: "days", due: null, visibility: "private" },
];

const people = [
  { user_id: "u2", name: "Arjun", username: "arjun.k", color: "#7cc4ff" },
  { user_id: "u3", name: "Sofia", username: "sofia_r", color: "#c7b9ff" },
  { user_id: "u4", name: "Kenji", username: "kenji", color: "#8fe3c6" },
  { user_id: "u5", name: "Amara", username: "amara.o", color: "#ffd166" },
];

function today(): MemberDay[] {
  const t = logs[logs.length - 1];
  return [
    { user_id: ME, name: "Maya", username: "maya", color: profile.color, role: "owner", shares: true, workout_done: t.workout_done, workout_minutes: t.workout_minutes, workout_name: t.workout_name, distance_km: t.distance_km, steps: t.steps, water_ml: t.water_ml, rest_day: false, cheers: 0, cheered_by_me: false },
    { ...people[0], role: "member", shares: true, workout_done: true, workout_minutes: 34, workout_name: "Run-walk", distance_km: 3.6, steps: 9120, water_ml: 2000, rest_day: false, cheers: 3, cheered_by_me: true },
    { ...people[1], role: "member", shares: true, workout_done: true, workout_minutes: 28, workout_name: "Strong knees", distance_km: 0, steps: 7340, water_ml: 1500, rest_day: false, cheers: 2, cheered_by_me: false },
    { ...people[2], role: "member", shares: true, workout_done: false, workout_minutes: 12, workout_name: null, distance_km: 0, steps: 4210, water_ml: 750, rest_day: false, cheers: 0, cheered_by_me: false },
    { ...people[3], role: "member", shares: true, workout_done: false, workout_minutes: 0, workout_name: null, distance_km: 0, steps: 3980, water_ml: 1000, rest_day: true, cheers: 1, cheered_by_me: false },
  ];
}

// ---- the same functions as supa.ts -----------------------------------------------------
export const sb = { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), getUser: async () => ({ data: { user: { id: ME, email: "maya@example.com" } } }) }, functions: { invoke: async () => ({ data: { pro_until: null }, error: null }) } };
export const session = async () => ({ user: { id: ME } });
export const user = async () => ({ id: ME, email: "maya@example.com" });
export const sendCode = async (_e: string) => {};
export const verifyCode = async (_e: string, _t: string) => {};
export const passwordSignIn = async (_e: string, _p: string) => {};
export const passwordSignUp = async (_e: string, _p: string) => true;
export const setPassword = async (_p: string) => {};
export const googleSignIn = async () => {};
export const appleSignIn = async () => ({ givenName: "Maya" });
export const signOut = async () => {};
export const myProfile = () => wait(profile);
export const saveProfile = async (p: Partial<Profile>) => void Object.assign(profile, p);
export const usernameFree = async (_n: string) => true;
export const myHealth = () => wait(health);
export const saveHealth = async (h: Health) => void Object.assign(health, h);
export const mySettings = () => wait(settings);
export const saveSettings = async (s: Settings) => void Object.assign(settings, s);
export const weightOn = async (_d: string) => 75.6;
export const healthTips = () => wait([] as Tip[]);
export const resources = () =>
  wait([
    { id: "r1", name: "Zero-sugar electrolyte drops", description: "Unflavoured drops for water. No sugar or calories, so they fit a fasting window.", category: "hydration", image_url: null, affiliate_url: "https://example.com/electrolytes", discount_code: "FIT10", sort: 0 },
    { id: "r2", name: "Resistance band set", description: "Five strengths for glute bridges, band walks and pull-aparts at home.", category: "equipment", image_url: null, affiliate_url: "https://example.com/bands", discount_code: null, sort: 1 },
  ] as Resource[]);
export const crewLogs = (_c: string, _d: string) =>
  wait([
    { user_id: ME, name: "Maya", color: profile.color, submitted: false, metrics: null },
    { user_id: "u2", name: "Arjun", color: "#7cc4ff", submitted: true, metrics: { steps: 9120, workout_done: true, workout_name: "Run-walk", sleep_hours: 7.5, accomplishment: "First 3 km without stopping!" } },
    { user_id: "u3", name: "Sofia", color: "#c7b9ff", submitted: true, metrics: { steps: 7340, rest_day: false, meals: { breakfast: { done: true }, lunch: { done: true } } } },
    { user_id: "u4", name: "Kenji", color: "#8fe3c6", submitted: false, metrics: null },
  ] as CrewLog[]);
export const myLogs = (from: string, to: string) => wait(logs.filter((l) => l.day >= from && l.day <= to));
export const saveLog = async (l: Log) => {
  const i = logs.findIndex((x) => x.day === l.day);
  if (i >= 0) logs[i] = structuredClone(l);
  else logs.push(structuredClone(l));
};
export const weights = (from: string) => wait([-56, -42, -28, -14, -7, 0].map((i, k) => ({ day: dayOf(i), weight_kg: 70.4 - k * 0.5 })).filter((w) => w.day >= from));
export const saveWeight = async (_d: string, _kg: number) => {};
export const myGoals = () => wait(goals);
export const saveGoal = async (g: Goal) => void goals.push(g);
export const deleteGoal = async (_id: string) => {};
export const myCrews = () => wait([crew]);
export const createCrew = async (name: string) => ({ ...crew, id: "crew2", name });
export const updateCrew = async (_id: string, patch: Partial<Crew>) => void Object.assign(crew, patch);
export const leaveCrew = async (_c: string) => {};
export const crewToday = (_c: string, _d: string) => wait(today());
export const crewWeek = (_c: string, monday: string) => {
  const rows: { user_id: string; day: string; state: number }[] = [];
  const m = new Date(monday + "T12:00:00");
  const pattern: Record<string, number[]> = { [ME]: [2, 1, 2, 1, 1, 2, 1], u2: [2, 1, 2, 2, 1, 2, 1], u3: [2, 2, 1, 2, 1, 1, 2], u4: [1, 0, 2, 1, 1, 2, 0], u5: [2, 1, 1, 2, 0, 1, 1] };
  for (const [uid, st] of Object.entries(pattern))
    for (let k = 0; k <= mondayOffset(); k++) {
      const d = new Date(m);
      d.setDate(m.getDate() + k);
      rows.push({ user_id: uid, day: iso(d), state: k === mondayOffset() ? (uid === ME ? 1 : today().find((x) => x.user_id === uid)?.workout_done ? 2 : 1) : st[k] });
    }
  return wait(rows);
};
export const crewGoalTotal = (_c: string) => wait([{ user_id: ME, total: 19.2 }, { user_id: "u2", total: 24.6 }, { user_id: "u3", total: 11.8 }, { user_id: "u4", total: 9.4 }, { user_id: "u5", total: 6.5 }]);
export const crewFeed = (_c: string) =>
  wait([
    { user_id: "u2", name: "Arjun", color: "#7cc4ff", day: dayOf(0), workout_name: "Run-walk", distance_km: 3.6, minutes: 34, cheers: 3 },
    { user_id: "u3", name: "Sofia", color: "#c7b9ff", day: dayOf(0), workout_name: "Strong knees", distance_km: 0, minutes: 28, cheers: 2 },
    { user_id: ME, name: "Maya", color: "#ff8a66", day: dayOf(-1), workout_name: "Run-walk", distance_km: 3.2, minutes: 32, cheers: 4 },
  ]);
export const cheer = async (_c: string, _to: string, _d: string, _on: boolean) => {};
export const searchUsers = (q: string) => wait([{ id: "u6", username: q.toLowerCase() || "leo.m", display_name: "Leo Martins", color: "#f6a5c0" }, { id: "u7", username: "lena", display_name: "Lena Fischer", color: "#7cc4ff" }]);
export const inviteUser = async (_c: string, _w: string) => {};
export const inviteEmail = async (_c: string, _e: string) => ({ existing: false, code: crew.invite_code });
export const crewInvites = (_c: string) => wait([] as Invite[]);
export const invitesForMe = () => wait([] as Invite[]);
export const respondInvite = async (_i: string, _a: boolean) => crew.id;
export const joinByCode = async (_c: string) => crew.id;
export const crewPreview = (_c: string) => wait({ id: crew.id, name: crew.name, members: 5, plan_name: plan.name, faces: people.map((p) => ({ name: p.name, color: p.color })) });
export const exportMyData = async () => ({});
export const deleteAccount = async () => {};
