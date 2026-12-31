// Today: rings, today's adapted workout, the crew strip and the next meal.
import { advice, caloriePlan, chosenScenario, rings, type AdaptedMove } from "../core";
import { syncSteps } from "../flow";
import { activePlan, blankHealth, currentCrew, mySession, open, refresh, state } from "../state";
import { crewToday, saveLog, words, type MemberDay } from "../supa";
import { $, $$, busy, esc, icon, longDate, PART_LABEL, ring, today, toast } from "../ui";
import { maybeAutoTip, showTip } from "../tips";
import { trackSheet } from "./log";
import { tracked } from "../metrics";

export interface TodayData {
  moves: AdaptedMove[] | null;
  title: string;
  minutes: number;
  crew: MemberDay[];
  meal: { when: string; name: string; why: string } | null;
  eatTarget: number | null;
}

export async function loadToday(): Promise<TodayData> {
  const d = today();
  const s = await mySession(d);
  const crew = currentCrew();
  const h = state.health ?? blankHealth();
  const [members, adv, cal] = await Promise.all([
    crew ? crewToday(crew.id, d).catch(() => [] as MemberDay[]) : Promise.resolve([] as MemberDay[]),
    advice(h, d),
    caloriePlan(h, d),
  ]);
  const hour = new Date().getHours();
  const slot = hour < 10 ? "breakfast" : hour < 14 ? "lunch" : hour < 17 ? "snack" : "dinner";
  const m = adv.meals.find((x) => x.slot === slot) ?? adv.meals[0] ?? null;
  const sc = chosenScenario(cal, h);
  return { moves: s?.moves ?? null, title: s?.session.title ?? "", minutes: s?.session.minutes ?? 0, crew: members, meal: m && { when: m.when, name: m.name, why: m.why }, eatTarget: sc?.eat ?? (cal.kind !== "none" ? cal.calories : null) };
}

export async function renderToday(t: TodayData): Promise<string> {
  const p = state.profile!;
  const log = state.log!;
  const goalMin = t.minutes || Number(localStorage.getItem("ft-minutes") || 30);
  const r = await rings({ day: log.day, workoutMinutes: log.workout_minutes, workoutDone: log.workout_done, workoutName: log.workout_name, steps: log.steps, waterMl: log.water_ml, mealsLogged: Object.values(log.meals).filter(Boolean).length, restDay: log.rest_day || !t.moves }, goalMin, state.stepsGoal, state.waterGoal);
  const plan = activePlan();
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const tr = tracked(state.settings.log, state.health);
  // The third ring: water when tracked, otherwise calories eaten against the plan.
  const third: { label: string; frac: number; value: string } | null = tr.includes("water")
    ? { label: "Water", frac: r.water, value: `${(log.water_ml / 1000).toFixed(log.water_ml % 1000 ? 2 : 0).replace(/0$/, "")}/${state.waterGoal / 1000} L` }
    : tr.includes("calories_in") && t.eatTarget
      ? { label: "Calories", frac: Math.min((log.calories_in ?? 0) / t.eatTarget, 1), value: `${(log.calories_in ?? 0).toLocaleString("en-US")}/${t.eatTarget.toLocaleString("en-US")}` }
      : null;
  const filled = tr.filter((k) => logged(k)).length;
  const done = new Set(log.moves_done);
  const crew = currentCrew();
  const doneCount = t.crew.filter((m) => m.workout_done || m.rest_day).length;

  const workout = t.moves
    ? `<section class="card">
        <div class="split"><h2 class="display" style="font-size:19px">${esc(t.title)}</h2><span class="small muted">${t.minutes} min</span></div>
        <div style="display:flex;flex-direction:column;margin-top:6px">
          ${t.moves
            .map(
              (m, i) => `${m.part && m.part !== t.moves![i - 1]?.part ? `<div class="part-label">${PART_LABEL[m.part] ?? ""}</div>` : ""}<button class="row" data-move="${i}" aria-pressed="${done.has(m.name)}" style="min-height:44px;gap:12px">
                <span class="check ${done.has(m.name) ? "on" : ""}" style="color:#fff">${done.has(m.name) ? icon.check : ""}</span>
                <span class="grow" style="display:flex;flex-direction:column;gap:2px"><span style="font-size:15px;font-weight:600">${esc(m.name)}</span>${m.swappedFrom ? `<span class="swap-tag">Swapped in for ${esc(m.because)}</span>` : ""}</span>
                <span class="small" style="font-weight:600;color:var(--muted)">${esc(m.dose)}</span></button>`,
            )
            .join("")}
        </div>
        <button class="btn" id="start" style="height:48px;margin-top:12px;font-size:15px">${log.workout_done ? "Workout done ✓" : log.moves_done.length ? "Continue workout" : "Start workout"}</button>
      </section>`
    : `<section class="card" style="display:flex;flex-direction:column;gap:8px">
        <h2 class="display" style="font-size:19px">${plan ? "Rest day" : "No plan yet"}</h2>
        <p class="muted small" style="line-height:1.45">${plan ? "Recovery is part of the plan. A gentle walk still counts." : "Pick a ready-made plan, alone or with your crew."}</p>
        ${plan ? "" : `<button class="btn" id="pick-plan" style="height:48px;font-size:15px">Choose a plan</button>`}
      </section>`;

  const strip = crew
    ? `<button class="card" id="crew-strip" style="display:flex;flex-direction:column;gap:10px;text-align:left;width:100%">
        <div class="split" style="width:100%"><span style="font-weight:700">${esc(crew.name)}</span><span class="small" style="color:var(--teal-dark);font-weight:700">${doneCount} of ${t.crew.length} done today</span></div>
        <div style="display:flex;justify-content:space-around;width:100%">${t.crew
          .slice(0, 6)
          .map((m) => {
            const f = m.workout_done || m.rest_day ? 1 : Math.min((m.workout_minutes ?? 0) / 35, 1);
            const me = m.user_id === p.id;
            return `<span style="display:flex;flex-direction:column;align-items:center;gap:4px"><svg width="50" height="50" viewBox="0 0 50 50" aria-hidden="true">${ring(50, 22, 4, f, "#0e6b66", "#f0e9de")}<circle cx="25" cy="25" r="16" fill="${esc(m.color)}"/><text x="25" y="29.5" text-anchor="middle" font-size="12" font-weight="700" fill="#16302e" font-family="Inter Variable, Inter, sans-serif">${esc(initialsOf(m.name))}</text></svg><span class="tiny" style="font-weight:600;color:var(--muted)">${me ? "You" : esc(m.name.split(" ")[0])}</span></span>`;
          })
          .join("")}</div></button>`
    : `<button class="card mint" id="crew-strip" style="display:flex;align-items:center;gap:12px;text-align:left;width:100%">${icon.crew}<span class="grow"><b>Bring your people</b><br><span class="small muted">Start a crew or join one with a code</span></span>${icon.next}</button>`;

  return `
    <div class="topbar">
      <div class="grow"><div class="kicker">${esc(longDate(today()))}</div><h1 class="h1">${hello}, ${esc(p.display_name.split(" ")[0])}</h1></div>
      <button class="icon-btn solid" id="tip" aria-label="Tip of the day">${icon.bulb}</button>
      <button class="avatar" id="me" aria-label="Your profile" style="width:44px;height:44px;border:0;background:${esc(p.color)}">${esc(initialsOf(p.display_name))}</button>
    </div>
    <div class="scroll">
      ${state.pendingInvites ? `<button class="card sun" id="invites" style="display:flex;align-items:center;gap:12px;text-align:left;width:100%">${icon.mail}<span class="grow"><b>${state.pendingInvites === 1 ? "You have a crew invite" : `You have ${state.pendingInvites} crew invites`}</b></span>${icon.next}</button>` : ""}
      <button class="card teal" id="rings" style="display:flex;align-items:center;gap:16px;text-align:left;width:100%;padding:14px 16px">
        <svg width="106" height="106" viewBox="0 0 116 116" role="img" aria-label="Workout ${Math.round(r.workout * 100)} percent, steps ${Math.round(r.steps * 100)} percent${third ? `, ${third.label.toLowerCase()} ${Math.round(third.frac * 100)} percent` : ""}" style="flex-shrink:0">
          ${ring(116, 50, 11, r.workout, "#ffd166", "#1f7c77")}${ring(116, 36, 11, r.steps, "#ff8a66", "#1f7c77")}${third ? ring(116, 22, 11, third.frac, "#8fe3c6", "#1f7c77") : ""}
        </svg>
        <span style="flex:1;display:flex;flex-direction:column;gap:8px">
          <span class="small" style="color:var(--on-teal);font-weight:600">${plan ? `${esc(plan.plan.name)} · week ${Math.max(1, Math.min(plan.plan.weeks, Math.floor((Date.now() - new Date(plan.plan.startDate).getTime()) / 6048e5) + 1))} of ${plan.plan.weeks}` : "Today"}</span>
          <span style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:#ffd166"></span><span style="flex:1">Workout</span><b>${log.workout_done ? "Done" : `${log.workout_minutes}/${goalMin} min`}</b></span>
          <span style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:#ff8a66"></span><span style="flex:1">Steps</span><b>${log.steps.toLocaleString()}</b></span>
          ${third ? `<span style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:#8fe3c6"></span><span style="flex:1">${third.label}</span><b>${third.value}</b></span>` : ""}
        </span>
      </button>
      ${strip}
      ${workout}
      <button class="card" id="open-log" style="display:flex;align-items:center;gap:12px;text-align:left;width:100%;padding:12px 14px"><span style="color:var(--teal)">${icon.target}</span><span class="grow"><b>Daily log</b><br><span class="small muted">${log.status === "submitted" ? "Submitted today ✓" : filled ? `${filled} of ${tr.length} filled in · draft` : "Log your day as you go"}</span></span>${icon.next}</button>
      ${t.meal ? `<button class="card sun" id="meal" style="display:flex;align-items:center;gap:12px;text-align:left;width:100%;padding:10px 14px">${icon.bowl}<span class="grow small"><b>${esc(t.meal.when)}:</b> ${esc(t.meal.name)}</span>${icon.next}</button>` : ""}
    </div>`;
}

/** Whether a metric has something in today's log. */
function logged(k: string): boolean {
  const l = state.log!;
  switch (k) {
    case "calories_in":
      return !!l.calories_in;
    case "calories_burned":
      return !!l.calories_burned;
    case "macros":
      return !!(l.protein_g || l.carbs_g || l.fat_g);
    case "meals":
      return Object.values(l.meal_log ?? {}).some((m) => m?.done);
    case "energy":
      return !!l.energy;
    case "sleep":
      return !!l.sleep_hours;
    case "fasted":
      return !!l.fasted_hours;
    case "steps":
      return l.steps > 0;
    case "walked":
      return !!l.walked_km;
    case "water":
      return l.water_ml > 0;
    case "workout":
      return l.workout_done;
    case "rest_day":
      return l.rest_day;
    case "accomplishment":
      return !!l.accomplishment;
    case "notes":
      return !!l.notes;
    default:
      return k.startsWith("c:") ? l.custom?.[k.slice(2)] != null : false;
  }
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function bindToday(root: HTMLElement, t: TodayData, goTab: (tab: string) => void): void {
  const log = state.log!;
  $$(root, "[data-move]").forEach((b) =>
    b.addEventListener("click", () =>
      busy(b as HTMLButtonElement, async () => {
        const m = t.moves![Number(b.dataset.move)];
        const set = new Set(log.moves_done);
        if (set.has(m.name)) set.delete(m.name);
        else set.add(m.name);
        log.moves_done = [...set];
        const per = t.minutes / Math.max(t.moves!.length, 1);
        log.workout_minutes = Math.max(log.workout_minutes, Math.round(per * set.size));
        if (set.size === t.moves!.length && !log.workout_done) {
          log.workout_done = true;
          log.workout_name = t.title;
          log.workout_minutes = Math.max(log.workout_minutes, t.minutes);
          toast("Workout done. Nice work!");
        }
        await saveLog(log);
        await refresh();
      }, words),
    ),
  );
  $(root, "#start")?.addEventListener("click", () => open("workout"));
  $(root, "#pick-plan")?.addEventListener("click", () => open("newplan"));
  $(root, "#crew-strip")?.addEventListener("click", () => goTab("crew"));
  $(root, "#meal")?.addEventListener("click", () => goTab("foryou"));
  $(root, "#rings")?.addEventListener("click", () => open("progress"));
  $(root, "#me")?.addEventListener("click", () => open("profile"));
  $(root, "#tip")?.addEventListener("click", () => void showTip());
  $(root, "#open-log")?.addEventListener("click", () => goTab("log"));
  // First visit to the dashboard: what to track. Later, now and then, a tip.
  if (!state.settings.log.setup) {
    if (!document.querySelector(".sheet")) trackSheet(true);
  } else maybeAutoTip();
  $(root, "#invites")?.addEventListener("click", () => open("join"));
  void syncSteps().then((changed) => {
    if (changed) void refresh();
  });
}
