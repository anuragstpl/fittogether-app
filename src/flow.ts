// Moving between signed out, first-run setup and the app, and loading what the app needs.
import { waterTarget } from "./core";
import { onMobile, stepsToday } from "./native";
import { blankHealth, root, state } from "./state";
import { emptyLog, invitesForMe, myCrews, myHealth, myLogs, myProfile, mySettings, saveLog, saveProfile, session } from "./supa";
import { today } from "./ui";
import { track } from "./analytics";

export async function loadAll(): Promise<void> {
  const [profile, health, crews, settings] = await Promise.all([myProfile(), myHealth(), myCrews(), mySettings().catch(() => ({ log: {}, tips: {} }))]);
  state.profile = profile;
  state.health = health;
  state.crews = crews;
  state.settings = settings;
  if (!state.crewId || !crews.some((c) => c.id === state.crewId)) state.crewId = crews[0]?.id ?? null;
  state.waterGoal = await waterTarget(health ?? blankHealth());
  const d = today();
  const logs = await myLogs(d, d);
  state.log = logs[0] ?? emptyLog(d);
  state.pendingInvites = (await invitesForMe().catch(() => [])).length;
}

/** Steps from the phone, saved when they've grown. */
export async function syncSteps(): Promise<boolean> {
  if (!onMobile || !state.log) return false;
  try {
    const s = await stepsToday();
    if (s.available && s.steps > state.log.steps) {
      state.log.steps = s.steps;
      await saveLog(state.log);
      return true;
    }
  } catch (e) {
    console.warn("steps", e);
  }
  return false;
}

export async function afterSignIn(givenName?: string): Promise<void> {
  await loadAll();
  track(state.profile?.onboarded ? "login" : "sign_up");
  if (givenName && !state.profile!.display_name) {
    await saveProfile({ display_name: givenName });
    state.profile!.display_name = givenName;
  }
  await route();
}

export async function route(): Promise<void> {
  const p = state.profile!;
  if (!p.username || !p.display_name) return root("you");
  if (!state.health) return root("about", { step: true });
  if (!p.onboarded) return root("goals", { step: true });
  return root("tabs");
}

export async function boot(): Promise<void> {
  if (!(await session())) return root("welcome");
  try {
    await loadAll();
    await route();
  } catch (e) {
    console.warn("boot", e);
    await root("welcome");
  }
}
