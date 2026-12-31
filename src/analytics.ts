// Anonymous usage stats through Firebase Analytics (Android and iPhone only).
//
// What is sent: the name of the screen someone opens and a handful of feature events
// (a workout finished, a crew started, a cheer sent). No names, emails, account IDs,
// health details, weights, meals or steps are ever sent, and no advertising IDs are
// collected. People can switch it off in Profile & privacy ("Share usage stats").
import { kit, onMobile } from "./native";

export type UsageEvent =
  | "login"
  | "sign_up"
  | "onboarding_done"
  | "workout_start"
  | "workout_complete"
  | "log_saved"
  | "goal_created"
  | "plan_chosen"
  | "crew_created"
  | "crew_joined"
  | "invite_sent"
  | "cheer_sent"
  | "data_exported"
  | "log_submitted"
  | "log_updated"
  | "log_setup"
  | "plan_built"
  | "plan_updated"
  | "tip_open"
  | "tip_auto"
  | "resource_open";

type Params = Record<string, string>;

const KEY = "ft.usageStats";

export function usageStatsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

/** Turn collection on or off (the switch in Profile & privacy). */
export async function setUsageStats(on: boolean): Promise<void> {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* private mode: the native side still remembers */
  }
  if (onMobile) await kit("analytics_consent", { enabled: on }).catch(() => {});
}

/** Called once at start-up so the native SDK follows the saved choice. */
export function initAnalytics(): void {
  if (onMobile) void kit("analytics_consent", { enabled: usageStatsOn() }).catch(() => {});
}

let lastScreen = "";

/** A screen came into view. Only the screen's name is sent. */
export function screenView(name: string): void {
  if (!onMobile || !usageStatsOn() || name === lastScreen) return;
  lastScreen = name;
  void kit("analytics_screen", { name }).catch(() => {});
}

/** A feature was used. Parameters must never hold personal or health details. */
export function track(name: UsageEvent, params: Params = {}): void {
  if (!onMobile || !usageStatsOn()) return;
  void kit("analytics_event", { name, params }).catch(() => {});
}
