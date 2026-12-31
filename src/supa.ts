// Everything FitTogether keeps online, through Supabase. The database decides who may read
// what (health details are owner-only; crews see progress through crew_today and friends).
import { createClient, type Session, type User } from "@supabase/supabase-js";
import { AUTH_REDIRECT, SUPABASE_KEY, SUPABASE_URL } from "./config";
import type { Health, PlanSpec } from "./core";
import { kit, onMobile, platform } from "./native";
import { track } from "./analytics";

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

export interface Profile {
  id: string;
  username: string | null;
  display_name: string;
  color: string;
  units: "metric" | "imperial";
  share_progress: boolean;
  share_workouts: boolean;
  share_steps: boolean;
  reminder_time: string | null;
  onboarded: boolean;
  pro_until: string | null;
  plan: PlanRef | null;
}

export interface PlanRef {
  templateId: string;
  name: string;
  startDate: string;
  weeks: number;
  /** Doses changed in the plan editor, by weekday (0 = Monday) and move index. */
  overrides?: Record<string, Record<string, string>>;
  /** For the personal plan (templateId "custom"): what it is built from. */
  spec?: PlanSpec;
}

export interface Log {
  day: string;
  workout_minutes: number;
  workout_done: boolean;
  workout_name: string | null;
  moves_done: string[];
  distance_km: number;
  steps: number;
  water_ml: number;
  meals: Record<string, boolean>;
  energy: "low" | "ok" | "good" | "great" | null;
  rest_day: boolean;
  /** Drafts are saved all day; only submitted logs are shared with the crew. */
  status?: "draft" | "submitted";
  submitted_at?: string | null;
  calories_in?: number | null;
  calories_burned?: number | null;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
  /** Breakfast, lunch, snacks, dinner: eaten, and calories typed in. */
  meal_log?: Record<string, { done?: boolean; kcal?: number | null }>;
  sleep_hours?: number | null;
  fasted_hours?: number | null;
  walked_km?: number | null;
  accomplishment?: string | null;
  notes?: string | null;
  /** Values of custom metrics, by metric id. */
  custom?: Record<string, number | boolean | string | null>;
}

export interface CustomMetric {
  id: string;
  name: string;
  kind: "number" | "check" | "text" | "rating";
  unit?: string;
}
export interface LogSettings {
  /** The track-what pop-up has been answered. */
  setup?: boolean;
  track?: string[];
  share?: Record<string, boolean>;
  custom?: CustomMetric[];
}
export interface TipSettings {
  notify?: boolean;
  time?: string;
  popups?: boolean;
}
export interface Settings {
  log: LogSettings;
  tips: TipSettings;
}

export interface CrewLog {
  user_id: string;
  name: string;
  color: string;
  submitted: boolean;
  metrics: Record<string, unknown> | null;
}

export interface Tip {
  id: string;
  body: string;
  topics: string[];
  goals: string[];
  diets: string[];
  resource_id: string | null;
  resource_category: string | null;
  resource_label: string | null;
}
export interface Resource {
  id: string;
  name: string;
  description: string;
  category: string;
  image_url: string | null;
  affiliate_url: string | null;
  discount_code: string | null;
  sort: number;
}

export interface Crew {
  id: string;
  name: string;
  owner_id: string;
  invite_code: string;
  goal_title: string | null;
  goal_target: number | null;
  goal_unit: "km" | "workouts" | "minutes" | null;
  goal_start: string | null;
  goal_end: string | null;
  plan: PlanRef | null;
}

export interface MemberDay {
  user_id: string;
  name: string;
  username: string | null;
  color: string;
  role: "owner" | "member";
  shares: boolean;
  workout_done: boolean | null;
  workout_minutes: number | null;
  workout_name: string | null;
  distance_km: number | null;
  steps: number | null;
  water_ml: number | null;
  rest_day: boolean | null;
  cheers: number;
  cheered_by_me: boolean;
}

export interface Goal {
  id?: string;
  title: string;
  kind: "distance" | "time" | "frequency" | "weight" | "custom";
  target: number | null;
  current: number;
  unit: string | null;
  due: string | null;
  visibility: "private" | "shared";
}

export interface Invite {
  id: string;
  crew_id: string;
  inviter_id: string;
  invitee_id: string | null;
  email: string | null;
  status: string;
  created_at: string;
  crews?: { name: string } | null;
}

export function emptyLog(day: string): Log {
  return { day, workout_minutes: 0, workout_done: false, workout_name: null, moves_done: [], distance_km: 0, steps: 0, water_ml: 0, meals: {}, energy: null, rest_day: false, status: "draft", meal_log: {}, custom: {} };
}

/** Turn Supabase errors into words for people. */
export function words(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  if (/FREE_CREW_LIMIT/.test(m)) return "Free accounts can run one crew. Go Pro to start more.";
  if (/CREW_FULL/.test(m)) return "That crew is full.";
  if (/CODE_NOT_FOUND/.test(m)) return "No crew has that code. Check it and try again.";
  if (/ALREADY_MEMBER/.test(m)) return "They're already in this crew.";
  if (/TOO_MANY_INVITES/.test(m)) return "That's a lot of invites for one day. Try again tomorrow.";
  if (/Token has expired|otp_expired|invalid.*otp/i.test(m)) return "That code has expired or is wrong. Ask for a new one.";
  if (/Invalid login credentials/i.test(m)) return "Wrong email or password.";
  if (/Email not confirmed/i.test(m)) return "Confirm your email first with the code we sent you.";
  if (/rate limit|too many/i.test(m)) return "Too many tries. Wait a minute and try again.";
  if (/duplicate key.*username|profiles_username_key/i.test(m)) return "That username is taken.";
  if (/Failed to fetch|NetworkError|network/i.test(m)) return "No connection. Check your internet and try again.";
  return m || "Something went wrong.";
}

// Supabase answers { data, error } with unions; once error is checked, data is what we want.
function must<T>(r: { data: T; error: unknown } | { data: unknown; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data as T;
}

// ---- sign-in ----------------------------------------------------------------------------

export async function session(): Promise<Session | null> {
  return (await sb.auth.getSession()).data.session;
}
export async function user(): Promise<User | null> {
  return (await sb.auth.getSession()).data.session?.user ?? null;
}

export async function sendCode(email: string): Promise<void> {
  must(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } }));
}
export async function verifyCode(email: string, token: string): Promise<void> {
  const r = await sb.auth.verifyOtp({ email, token, type: "email" });
  if (!r.error) return;
  // A code from "Create account" confirms the sign-up.
  const s = await sb.auth.verifyOtp({ email, token, type: "signup" });
  if (s.error) throw r.error;
}
export async function passwordSignIn(email: string, password: string): Promise<void> {
  must(await sb.auth.signInWithPassword({ email, password }));
}
export async function passwordSignUp(email: string, password: string): Promise<boolean> {
  const data = must<{ session: unknown }>(await sb.auth.signUp({ email, password }));
  return !!data.session; // false: a confirmation email was sent first
}
export async function setPassword(password: string): Promise<void> {
  must(await sb.auth.updateUser({ password }));
}

/** Google: Supabase's sign-in page in an in-app browser that returns to fittogether://auth. */
export async function googleSignIn(): Promise<void> {
  const data = must<{ url: string | null }>(await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true } }));
  if (!data.url) throw new Error("Google sign-in is not available");
  if (!onMobile) {
    window.location.href = data.url;
    return;
  }
  const { url } = await kit<{ url: string }>("auth_session", { url: data.url, scheme: "fittogether" });
  const code = new URL(url).searchParams.get("code");
  const err = new URL(url).searchParams.get("error_description");
  if (!code) throw new Error(err || "Sign-in was cancelled");
  must(await sb.auth.exchangeCodeForSession(code));
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Apple: the iPhone's own Sign in with Apple sheet, then Supabase checks Apple's token. */
export async function appleSignIn(): Promise<{ givenName?: string }> {
  if (platform !== "ios" || !onMobile) throw new Error("Sign in with Apple is on iPhone");
  const raw = crypto.getRandomValues(new Uint8Array(16)).reduce((s, b) => s + b.toString(16).padStart(2, "0"), "");
  const r = await kit<{ idToken: string; givenName?: string; familyName?: string }>("apple_sign_in", { nonce: await sha256Hex(raw) });
  must(await sb.auth.signInWithIdToken({ provider: "apple", token: r.idToken, nonce: raw }));
  return { givenName: r.givenName };
}

export async function signOut(): Promise<void> {
  await sb.auth.signOut();
}

// ---- profile and health -----------------------------------------------------------------

export async function myProfile(): Promise<Profile> {
  const u = await user();
  if (!u) throw new Error("Sign in first");
  return must(await sb.from("profiles").select("*").eq("id", u.id).single()) as Profile;
}
export async function saveProfile(p: Partial<Omit<Profile, "id" | "pro_until">>): Promise<void> {
  const u = await user();
  if (!u) throw new Error("Sign in first");
  must(await sb.from("profiles").update(p).eq("id", u.id));
}
export async function usernameFree(name: string): Promise<boolean> {
  const rows = must(await sb.rpc("search_users", { q: name })) as { username: string }[];
  return !rows.some((r) => r.username === name);
}

export async function myHealth(): Promise<Health | null> {
  const rows = must(await sb.from("health_profiles").select("data").limit(1)) as { data: Health }[];
  return rows[0]?.data ?? null;
}
export async function saveHealth(h: Health): Promise<void> {
  const u = await user();
  must(await sb.from("health_profiles").upsert({ user_id: u!.id, data: h, updated_at: new Date().toISOString() }));
}

// ---- settings ---------------------------------------------------------------------------

export async function mySettings(): Promise<Settings> {
  const rows = must(await sb.from("user_settings").select("log_settings, tip_settings").limit(1)) as { log_settings: LogSettings; tip_settings: TipSettings }[];
  return { log: rows[0]?.log_settings ?? {}, tips: rows[0]?.tip_settings ?? {} };
}
export async function saveSettings(s: Settings): Promise<void> {
  const u = await user();
  must(await sb.from("user_settings").upsert({ user_id: u!.id, log_settings: s.log, tip_settings: s.tips, updated_at: new Date().toISOString() }));
}

// ---- tips and resources ------------------------------------------------------------------

export async function healthTips(): Promise<Tip[]> {
  return must(await sb.from("health_tips").select("id, body, topics, goals, diets, resource_id, resource_category, resource_label").eq("published", true).order("sort")) as Tip[];
}
export async function resources(): Promise<Resource[]> {
  return must(await sb.from("resources").select("id, name, description, category, image_url, affiliate_url, discount_code, sort").eq("published", true).order("sort").order("name")) as Resource[];
}

// ---- days ------------------------------------------------------------------------------

export async function myLogs(from: string, to: string): Promise<Log[]> {
  return must(await sb.from("daily_logs").select("*").gte("day", from).lte("day", to).order("day")) as Log[];
}
export async function saveLog(l: Log): Promise<void> {
  const u = await user();
  must(await sb.from("daily_logs").upsert({ ...l, user_id: u!.id, updated_at: new Date().toISOString() }));
}
export async function weightOn(day: string): Promise<number | null> {
  const rows = must(await sb.from("body_logs").select("weight_kg").eq("day", day).limit(1)) as { weight_kg: number }[];
  return rows[0] ? Number(rows[0].weight_kg) : null;
}
export async function weights(from: string): Promise<{ day: string; weight_kg: number }[]> {
  return must(await sb.from("body_logs").select("day, weight_kg").gte("day", from).order("day")) as { day: string; weight_kg: number }[];
}
export async function saveWeight(day: string, kg: number): Promise<void> {
  const u = await user();
  must(await sb.from("body_logs").upsert({ user_id: u!.id, day, weight_kg: Math.round(kg * 10) / 10 }));
}

// ---- goals -----------------------------------------------------------------------------

export async function myGoals(): Promise<Goal[]> {
  const u = await user();
  return must(await sb.from("goals").select("*").eq("user_id", u!.id).order("created_at")) as Goal[];
}
export async function saveGoal(g: Goal): Promise<void> {
  const u = await user();
  must(await sb.from("goals").upsert({ ...g, user_id: u!.id }));
  if (!g.id) track("goal_created");
}
export async function deleteGoal(id: string): Promise<void> {
  must(await sb.from("goals").delete().eq("id", id));
}

// ---- crews -----------------------------------------------------------------------------

export async function myCrews(): Promise<Crew[]> {
  const u = await user();
  const rows = must(await sb.from("crew_members").select("crews(*)").eq("user_id", u!.id).order("joined_at")) as unknown as { crews: Crew }[];
  return rows.map((r) => r.crews).filter(Boolean);
}
export async function createCrew(name: string): Promise<Crew> {
  const crew = must(await sb.rpc("create_crew", { crew_name: name })) as Crew;
  track("crew_created");
  return crew;
}
export async function updateCrew(id: string, patch: Partial<Omit<Crew, "id" | "owner_id" | "invite_code">>): Promise<void> {
  must(await sb.from("crews").update(patch).eq("id", id));
}
export async function leaveCrew(crewId: string): Promise<void> {
  const u = await user();
  must(await sb.from("crew_members").delete().eq("crew_id", crewId).eq("user_id", u!.id));
}
export async function crewToday(crew: string, day: string): Promise<MemberDay[]> {
  return must(await sb.rpc("crew_today", { crew, d: day })) as MemberDay[];
}
export async function crewLogs(crew: string, day: string): Promise<CrewLog[]> {
  return must(await sb.rpc("crew_logs", { crew, d: day })) as CrewLog[];
}
export async function crewWeek(crew: string, monday: string): Promise<{ user_id: string; day: string; state: number }[]> {
  return must(await sb.rpc("crew_week", { crew, monday })) as { user_id: string; day: string; state: number }[];
}
export async function crewGoalTotal(crew: string): Promise<{ user_id: string; total: number }[]> {
  return must(await sb.rpc("crew_goal_total", { crew })) as { user_id: string; total: number }[];
}
export async function crewFeed(crew: string): Promise<{ user_id: string; name: string; color: string; day: string; workout_name: string | null; distance_km: number; minutes: number; cheers: number }[]> {
  return must(await sb.rpc("crew_feed", { crew, max_rows: 10 })) as never;
}
export async function cheer(crew: string, to: string, day: string, on: boolean): Promise<void> {
  if (on) {
    must(await sb.from("cheers").insert({ crew_id: crew, to_id: to, day }));
    track("cheer_sent");
  } else {
    const u = await user();
    must(await sb.from("cheers").delete().eq("crew_id", crew).eq("to_id", to).eq("day", day).eq("from_id", u!.id));
  }
}

// ---- invites ---------------------------------------------------------------------------

export async function searchUsers(q: string): Promise<{ id: string; username: string; display_name: string; color: string }[]> {
  return must(await sb.rpc("search_users", { q })) as never;
}
export async function inviteUser(crew: string, who: string): Promise<void> {
  must(await sb.rpc("invite_user", { crew, who }));
  track("invite_sent", { method: "username" });
}
export async function inviteEmail(crewId: string, email: string): Promise<{ existing: boolean; code: string }> {
  const { data, error } = await sb.functions.invoke("send-invite", { body: { crewId, email } });
  if (error) {
    let msg = error.message;
    try {
      const body = await (error as { context?: Response }).context?.json();
      if (body?.error) msg = body.error;
    } catch {
      /* keep the message */
    }
    throw new Error(msg);
  }
  track("invite_sent", { method: "email" });
  return data as { existing: boolean; code: string };
}
export async function crewInvites(crew: string): Promise<Invite[]> {
  return must(await sb.from("invites").select("*").eq("crew_id", crew).order("created_at", { ascending: false }).limit(20)) as Invite[];
}
export async function invitesForMe(): Promise<Invite[]> {
  const u = await user();
  if (!u) return [];
  const rows = must(await sb.from("invites").select("*, crews(name)").eq("status", "pending").or(`invitee_id.eq.${u.id},email.eq.${(u.email ?? "").toLowerCase()}`)) as Invite[];
  return rows.filter((r) => r.inviter_id !== u.id);
}
export async function respondInvite(invite: string, accept: boolean): Promise<string> {
  const r = must(await sb.rpc("respond_invite", { invite, accept })) as string;
  if (accept) track("crew_joined", { method: "invite" });
  return r;
}
export async function joinByCode(code: string): Promise<string> {
  const r = must(await sb.rpc("join_by_code", { code })) as string;
  track("crew_joined", { method: "code" });
  return r;
}
export async function crewPreview(code: string): Promise<{ id: string; name: string; members: number; plan_name: string | null; faces: { name: string; color: string }[] } | null> {
  return must(await sb.rpc("crew_preview", { code })) as never;
}

// ---- account ---------------------------------------------------------------------------

export async function exportMyData(): Promise<unknown> {
  const d = must(await sb.rpc("export_my_data"));
  track("data_exported");
  return d;
}
export async function deleteAccount(): Promise<void> {
  const { error } = await sb.functions.invoke("delete-account", { body: {} });
  if (error) throw error;
  await sb.auth.signOut().catch(() => {});
}
