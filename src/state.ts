// What the app holds in memory while it runs, and the screen stack.
import type { AdaptedMove, Health, Session } from "./core";
import { adapt, customWeek, templateWeek } from "./core";
import type { Crew, Log, PlanRef, Profile, Settings } from "./supa";
import { daysBetween, today, weekday } from "./ui";
import { PRO_ON_SALE } from "./config";
import { screenView } from "./analytics";

export const state = {
  email: "",
  profile: null as Profile | null,
  health: null as Health | null,
  crews: [] as Crew[],
  crewId: null as string | null,
  log: null as Log | null,
  waterGoal: 2000,
  stepsGoal: 8000,
  pendingInvites: 0,
  /** What the daily log tracks and shares, and the tip preferences (owner-only). */
  settings: { log: {}, tips: {} } as Settings,
  /** Onboarding answers before they are saved. */
  draftGoals: [] as string[],
};

export const blankHealth = (): Health => ({ age: null, heightCm: null, weightKg: null, activity: "light", activityLevel: null, sex: null, conditions: [], diet: "everything", diets: [], fasting: null, allergies: [], allergiesOther: "", targetKg: null, targetBmi: null, targetDate: null, goals: [], daysPerWeek: null, minutes: null, areas: [], scenario: null });

export function isPro(): boolean {
  if (!PRO_ON_SALE) return true;
  const u = state.profile?.pro_until;
  return !!u && new Date(u).getTime() > Date.now();
}

export function currentCrew(): Crew | null {
  return state.crews.find((c) => c.id === state.crewId) ?? state.crews[0] ?? null;
}

/** The plan in use: the current crew's, else the person's own. */
export function activePlan(): { plan: PlanRef; shared: boolean; crew: Crew | null } | null {
  const crew = currentCrew();
  if (crew?.plan) return { plan: crew.plan, shared: true, crew };
  if (state.profile?.plan) return { plan: state.profile.plan, shared: false, crew: null };
  return null;
}

export function planWeek(plan: PlanRef, day = today()): number {
  const w = Math.floor(daysBetween(plan.startDate, day) / 7) + 1;
  return Math.min(Math.max(w, 1), plan.weeks);
}

/** A week of a plan: a ready-made template, or the personal plan built from its spec. */
export function weekOf(plan: PlanRef, week: number): Promise<(Session | null)[]> {
  if (plan.templateId === "custom" && plan.spec) return customWeek(plan.spec, week);
  return templateWeek(plan.templateId, week);
}

/** One day of the plan with the editor's dose changes applied. */
export async function planDay(plan: PlanRef, day: string): Promise<Session | null> {
  const week = await weekOf(plan, planWeek(plan, day));
  const wd = weekday(day);
  const s = week[wd];
  if (!s) return null;
  const o = plan.overrides?.[String(wd)];
  return { ...s, moves: s.moves.map((m, i) => ({ ...m, dose: o?.[String(i)] ?? m.dose })) };
}

/** Today's session, adapted to the person's health profile. */
export async function mySession(day = today()): Promise<{ session: Session; moves: AdaptedMove[] } | null> {
  const p = activePlan();
  if (!p) return null;
  const s = await planDay(p.plan, day);
  if (!s) return null;
  return { session: s, moves: await adapt(s.moves, state.health ?? blankHealth()) };
}

// ---- screens ---------------------------------------------------------------------------

export interface Screen {
  /** HTML for the whole screen. */
  render(): string | Promise<string>;
  /** Wire up events once the HTML is in place. */
  bind?(root: HTMLElement): void | Promise<void>;
  /** Called when the screen goes away. */
  leave?(): void;
  teal?: boolean;
}

type Factory = (arg?: unknown) => Screen;
const registry = new Map<string, Factory>();
export function register(name: string, f: Factory): void {
  registry.set(name, f);
}

interface Entry {
  name: string;
  arg?: unknown;
  screen: Screen;
  el: HTMLElement;
}
const stack: Entry[] = [];

async function mount(name: string, arg?: unknown): Promise<Entry> {
  const f = registry.get(name);
  if (!f) throw new Error(`no screen ${name}`);
  const screen = f(arg);
  const el = document.createElement("section");
  el.className = "screen" + (screen.teal ? " teal" : "");
  el.dataset.screen = name;
  el.innerHTML = await screen.render();
  document.getElementById("app")!.appendChild(el);
  await screen.bind?.(el);
  if (name !== "tabs") screenView(name);
  return { name, arg, screen, el };
}

/** Replace everything with one screen (sign-in, onboarding steps, the main tabs). */
export async function root(name: string, arg?: unknown): Promise<void> {
  const e = await mount(name, arg);
  while (stack.length) {
    const old = stack.pop()!;
    old.screen.leave?.();
    old.el.remove();
  }
  stack.push(e);
  history.replaceState({ depth: 0 }, "");
}

/** Open a screen on top; the back button or close() returns. */
export async function open(name: string, arg?: unknown): Promise<void> {
  const e = await mount(name, arg);
  stack.push(e);
  history.pushState({ depth: stack.length - 1 }, "");
}

export function close(): void {
  if (stack.length > 1) history.back();
}

/** Re-render the screen at the top (or a named one) in place. */
export async function refresh(name?: string): Promise<void> {
  const e = name ? stack.find((s) => s.name === name) : stack[stack.length - 1];
  if (!e) return;
  // Same screen object, so choices it keeps (a segment, a selected day) survive the redraw.
  const screen = e.screen;
  screen.leave?.();
  const scroller = e.el.querySelector(".scroll");
  const top = scroller?.scrollTop ?? 0;
  e.el.innerHTML = await screen.render();
  await screen.bind?.(e.el);
  const s2 = e.el.querySelector(".scroll");
  if (s2) s2.scrollTop = top;
}

export function topName(): string | undefined {
  return stack[stack.length - 1]?.name;
}

window.addEventListener("popstate", () => {
  if (stack.length <= 1) return;
  const e = stack.pop()!;
  e.screen.leave?.();
  e.el.remove();
  const below = stack[stack.length - 1];
  if (below) void refresh(below.name);
});
