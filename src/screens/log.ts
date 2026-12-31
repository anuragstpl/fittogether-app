// The daily log: the centre of FitTogether. People choose what they track (and, separately,
// what their crew sees). Everything is saved as a draft while they fill it in through the
// day; only a submitted log is shared, and only the metrics they share (enforced by the
// database's crew_logs). Submitted logs can still be corrected.
import { advice, caloriePlan, chosenScenario, fastingHours } from "../core";
import { isPro, open, refresh, state, blankHealth } from "../state";
import { track as trackEvent } from "../analytics";
import { emptyLog, myLogs, saveLog, saveSettings, saveWeight, weightOn, words, type CustomMetric, type Log } from "../supa";
import { $, $$, addDays, busy, esc, icon, sheet, shortDate, today, toast } from "../ui";
import { METRICS, fullShare, isShared, metricLabel, recommended, tracked } from "../metrics";
import { syncSteps } from "../flow";

const SLOTS: [string, string][] = [
  ["breakfast", "Breakfast"],
  ["lunch", "Lunch"],
  ["snack", "Snacks"],
  ["dinner", "Dinner"],
];

interface Working {
  day: string;
  log: Log;
  weight: string;
  /** Changes not yet written to the database. */
  dirty: boolean;
  savedAt: number | null;
}

let day = today();
let cur: Working | null = null;
let timer = 0;

export interface LogData {
  w: Working;
  track: string[];
  suggestions: Record<string, string>;
  eatTarget: number | null;
  burnTarget: number | null;
  fastHours: number | null;
}

const isImperial = () => (state.profile?.units ?? "imperial") === "imperial";
const localKey = (d: string) => `ft-log-${state.profile?.id ?? ""}-${d}`;

function fromLocal(d: string): Working | null {
  try {
    const raw = localStorage.getItem(localKey(d));
    return raw ? (JSON.parse(raw) as Working) : null;
  } catch {
    return null;
  }
}
function toLocal(w: Working): void {
  try {
    localStorage.setItem(localKey(w.day), JSON.stringify(w));
  } catch {
    /* storage full or off: the database copy still counts */
  }
}

export async function loadLog(): Promise<LogData> {
  if (day > today()) day = today();
  if (!cur || cur.day !== day) {
    let log: Log;
    if (day === today() && state.log) log = state.log;
    else log = (await myLogs(day, day))[0] ?? emptyLog(day);
    if (day === today()) state.log = log;
    const kg = await weightOn(day).catch(() => null);
    const weight = kg ? String(isImperial() ? Math.round(kg * 2.20462 * 10) / 10 : kg) : "";
    cur = { day, log, weight, dirty: false, savedAt: null };
    // Edits to a submitted log that weren't sent yet (the app was closed) come back.
    const local = fromLocal(day);
    if (local?.dirty && local.log.status === "submitted") {
      Object.assign(log, local.log);
      cur.weight = local.weight;
      cur.dirty = true;
    }
  }
  const h = state.health ?? blankHealth();
  const [adv, cal] = await Promise.all([advice(h, day), caloriePlan(h, today())]);
  const sc = chosenScenario(cal, h);
  return {
    w: cur,
    track: tracked(state.settings.log, state.health),
    suggestions: Object.fromEntries(adv.meals.map((m) => [m.slot, m.name])),
    eatTarget: sc?.eat ?? (cal.kind !== "none" ? cal.calories : null),
    burnTarget: sc?.burn || null,
    fastHours: h.fasting && h.diets?.includes("intermittent_fasting") ? fastingHours(h.fasting.start, h.fasting.end) : null,
  };
}

const n = (v: unknown) => (v === null || v === undefined || v === "" ? "" : String(v));
const field = (id: string, value: unknown, unit: string, mode = "decimal", width = 96) =>
  `<span style="display:inline-flex;align-items:center;gap:6px"><input class="log-in" id="${id}" inputmode="${mode}" value="${esc(n(value))}" placeholder="–" style="width:${width}px"><span class="small muted">${esc(unit)}</span></span>`;

function shareTag(key: string): string {
  return isShared(state.settings.log, key)
    ? `<span class="tiny" style="display:inline-flex;gap:4px;align-items:center;color:var(--teal-dark);font-weight:700">${icon.crew.replace('width="22" height="22"', 'width="13" height="13"')}Crew sees</span>`
    : `<span class="tiny muted" style="display:inline-flex;gap:4px;align-items:center">${icon.lock}Only you</span>`;
}

function row(key: string, title: string, control: string, sub = ""): string {
  return `<section class="card log-row" data-metric="${key}">
    <div class="grow"><b>${esc(title)}</b><div style="margin-top:2px">${sub ? `<span class="tiny muted">${esc(sub)}</span> ` : ""}${shareTag(key)}</div></div>
    ${control}</section>`;
}

export function renderLog(d: LogData): string {
  const { w, track } = d;
  const l = w.log;
  const has = (k: string) => track.includes(k);
  const submitted = l.status === "submitted";
  const meals = l.meal_log ?? {};
  const total = SLOTS.reduce((a, [k]) => a + (Number(meals[k]?.kcal) || 0), 0);
  const parts: string[] = [];

  if (has("meals") || has("calories_in")) {
    parts.push(`<section class="card" data-metric="meals">
      <div class="split"><h2 class="h2">${has("calories_in") ? "Meals & calories" : "Meals"}</h2>${shareTag(has("meals") ? "meals" : "calories_in")}</div>
      <table class="meal-t"><thead><tr><th scope="col">Meal</th><th scope="col">Eaten</th>${has("calories_in") ? `<th scope="col">Calories</th>` : ""}</tr></thead><tbody>
      ${SLOTS.map(([k, label]) => `<tr><th scope="row"><b>${label}</b>${d.suggestions[k] ? `<span class="tiny muted" style="display:block;font-weight:500">Idea: ${esc(d.suggestions[k])}</span>` : ""}</th>
        <td><button class="check-btn" data-meal="${k}" aria-pressed="${!!meals[k]?.done}" aria-label="${label} eaten"><span class="check ${meals[k]?.done ? "on" : ""}" style="color:#fff">${meals[k]?.done ? icon.check : ""}</span></button></td>
        ${has("calories_in") ? `<td><input class="log-in" data-kcal="${k}" inputmode="numeric" value="${esc(n(meals[k]?.kcal))}" placeholder="–" style="width:78px" aria-label="${label} calories"></td>` : ""}</tr>`).join("")}
      </tbody>${has("calories_in") ? `<tfoot><tr><th scope="row">Total</th><td></td><td><b id="kcal-total">${total.toLocaleString("en-US")}</b>${d.eatTarget ? `<span class="tiny muted" style="display:block">of ${d.eatTarget.toLocaleString("en-US")}</span>` : ""}</td></tr></tfoot>` : ""}</table>
      <p class="tiny muted" style="margin-top:6px">You don't have to eat the meal ideas: log what you actually had.</p>
    </section>`);
  }
  if (has("macros"))
    parts.push(`<section class="card" data-metric="macros"><div class="split"><h2 class="h2">Macros</h2>${shareTag("macros")}</div>
      <div class="box3" style="margin-top:8px">${[["protein_g", "Protein"], ["carbs_g", "Carbs"], ["fat_g", "Fat"]].map(([k, lab]) => `<label class="stat"><span>${lab} <span class="unit">g</span></span><input id="${k}" inputmode="decimal" value="${esc(n(l[k as keyof Log]))}" placeholder="–"></label>`).join("")}</div></section>`);
  if (has("calories_burned")) parts.push(row("calories_burned", "Calories burned", field("calories_burned", l.calories_burned, "cal", "numeric"), d.burnTarget ? `Aim: ${d.burnTarget} extra` : "Extra exercise"));
  if (has("workout"))
    parts.push(row("workout", "Workout completed", `<button class="switch" role="switch" id="workout_done" aria-checked="${l.workout_done}" aria-label="Workout completed"></button>`, l.workout_name ?? ""));
  if (has("rest_day")) parts.push(row("rest_day", "Rest day", `<button class="switch" role="switch" id="rest_day" aria-checked="${l.rest_day}" aria-label="Rest day"></button>`, "Counts towards your streak"));
  if (has("steps")) parts.push(row("steps", "Steps", field("steps", l.steps || "", "", "numeric", 96), "From your phone, or type them"));
  if (has("walked")) {
    const v = l.walked_km ? (isImperial() ? Math.round(Number(l.walked_km) * 0.621371 * 100) / 100 : Number(l.walked_km)) : "";
    parts.push(row("walked", isImperial() ? "Miles walked" : "Distance walked", field("walked", v, isImperial() ? "mi" : "km")));
  }
  if (has("water")) {
    const glasses = Math.max(6, Math.min(14, Math.round(state.waterGoal / 250)));
    const full = Math.round(l.water_ml / 250);
    parts.push(`<section class="card" data-metric="water"><div class="split"><h2 class="h2">Water</h2><span class="small" style="font-weight:700;color:var(--teal-dark)">${(l.water_ml / 1000).toFixed(2).replace(/0$/, "")} of ${state.waterGoal / 1000} L</span></div>
      <div style="display:flex;align-items:center;gap:8px;margin-top:10px">
        <button class="icon-btn" id="less" aria-label="One glass less" style="background:var(--sand);width:40px;height:40px;border-radius:20px">−</button>
        <div class="glasses" style="grid-template-columns:repeat(${glasses},minmax(0,1fr))">${Array.from({ length: glasses }, (_, i) => `<i class="${i < full ? "full" : ""}"></i>`).join("")}</div>
        <button class="icon-btn" id="more" aria-label="One glass more" style="background:var(--teal);color:#fff;width:40px;height:40px;border-radius:20px">+</button>
      </div><div style="margin-top:6px">${shareTag("water")}</div></section>`);
  }
  if (has("energy"))
    parts.push(`<section class="card" data-metric="energy"><div class="split"><h2 class="h2">Energy level</h2>${shareTag("energy")}</div>
      <div class="nums" style="margin-top:10px">${[["low", "Low"], ["ok", "Okay"], ["good", "Good"], ["great", "Great"]].map(([k, lab]) => `<button data-energy="${k}" aria-pressed="${l.energy === k}" style="font-size:13px">${lab}</button>`).join("")}</div></section>`);
  if (has("weight")) parts.push(row("weight", "Weight", field("weight", w.weight, isImperial() ? "lb" : "kg", "decimal", 80)));
  if (has("sleep")) parts.push(row("sleep", "Hours slept", field("sleep_hours", l.sleep_hours, "h", "decimal", 70)));
  if (has("fasted"))
    parts.push(row("fasted", "Hours fasted", `${d.fastHours && !l.fasted_hours ? `<button class="pill-btn" id="use-fast" style="height:34px">${d.fastHours} h</button>` : ""}${field("fasted_hours", l.fasted_hours, "h", "decimal", 70)}`, d.fastHours ? `Your window is ${d.fastHours} h` : ""));
  if (has("accomplishment"))
    parts.push(`<section class="card" data-metric="accomplishment"><div class="split"><h2 class="h2">Daily accomplishment</h2>${shareTag("accomplishment")}</div>
      <textarea class="input log-text" id="accomplishment" maxlength="500" rows="2" placeholder="Something you're proud of today">${esc(l.accomplishment ?? "")}</textarea></section>`);
  if (has("notes"))
    parts.push(`<section class="card" data-metric="notes"><div class="split"><h2 class="h2">Notes</h2>${shareTag("notes")}</div>
      <textarea class="input log-text" id="notes" maxlength="2000" rows="3" placeholder="How did today go?">${esc(l.notes ?? "")}</textarea></section>`);
  const custom = (state.settings.log.custom ?? []).filter((c) => track.includes(`c:${c.id}`));
  for (const c of custom) parts.push(customRow(c, l.custom?.[c.id]));

  const sharedNames = [...track.filter((k) => isShared(state.settings.log, k))].map((k) => metricLabel(k, state.settings.log));
  const isToday = w.day === today();
  const status = submitted
    ? `<span class="tag shared">${w.dirty ? "Changes not shared yet" : "Submitted ✓"}</span>`
    : `<span class="tag private" id="draft-tag">${w.savedAt ? "Draft saved" : "Draft"}</span>`;
  return `
    <div class="topbar">
      <div class="grow"><div class="kicker">${isToday ? "Today" : esc(shortDate(w.day))}</div><h1 class="h1">Daily log</h1></div>
      <button class="icon-btn" id="prev-day" aria-label="Previous day">${icon.back}</button>
      <button class="icon-btn" id="next-day" aria-label="Next day" ${isToday ? "disabled" : ""}>${icon.next}</button>
    </div>
    <div class="scroll">
      <div class="split" style="margin:0 4px">${status}<button class="link" id="edit-track" style="padding:6px 0;text-decoration:none;font-size:14px">What I track</button></div>
      ${parts.length ? parts.join("") : `<div class="card empty"><h2 class="display" style="font-size:20px">Pick what to track</h2><p class="muted small">Choose the things that matter to you. You can change them any time.</p><button class="btn" id="pick-track">Choose</button></div>`}
      <p class="fine" style="margin:0 6px">${sharedNames.length ? `When you submit, your crew sees: ${esc(sharedNames.join(", "))}. Everything else stays private.` : "Nothing in your log is shared with your crew."}</p>
      <div style="display:flex;gap:10px">
        ${submitted ? "" : `<button class="btn outline" id="draft" style="flex:1">Save draft</button>`}
        <button class="btn" id="submit" style="flex:1.4">${submitted ? "Update log" : "Submit daily log"}</button>
      </div>
      ${submitted && l.submitted_at ? `<p class="fine" style="text-align:center;margin-top:-4px">Submitted ${esc(new Date(l.submitted_at).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" }))}. You can still correct it.</p>` : ""}
    </div>`;
}

function customRow(c: CustomMetric, v: unknown): string {
  const key = `c:${c.id}`;
  let control = "";
  if (c.kind === "check") control = `<button class="switch" role="switch" data-custom="${c.id}" data-kind="check" aria-checked="${v === true}" aria-label="${esc(c.name)}"></button>`;
  else if (c.kind === "rating")
    control = `<span class="stars">${[1, 2, 3, 4, 5].map((i) => `<button data-custom="${c.id}" data-kind="rating" data-v="${i}" aria-pressed="${Number(v) >= i}" aria-label="${i} of 5">★</button>`).join("")}</span>`;
  else if (c.kind === "text")
    return `<section class="card" data-metric="${key}"><div class="split"><h2 class="h2">${esc(c.name)}</h2>${shareTag(key)}</div><input class="input" data-custom="${c.id}" data-kind="text" maxlength="200" value="${esc(n(v))}"></section>`;
  else control = `<span style="display:inline-flex;align-items:center;gap:6px"><input class="log-in" data-custom="${c.id}" data-kind="number" inputmode="decimal" value="${esc(n(v))}" placeholder="–" style="width:80px"><span class="small muted">${esc(c.unit ?? "")}</span></span>`;
  return row(key, c.name, control);
}

/** Read the inputs into the working log. */
function read(r: HTMLElement): void {
  const w = cur!;
  const l = w.log;
  const val = (id: string) => r.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)?.value.trim();
  const numIn = (id: string, max: number): number | null | undefined => {
    const v = val(id);
    if (v === undefined) return undefined;
    if (v === "") return null;
    const x = parseFloat(v.replace(/,/g, ""));
    return x >= 0 && x <= max ? x : undefined;
  };
  const set = <K extends keyof Log>(k: K, v: Log[K] | undefined) => {
    if (v !== undefined) l[k] = v;
  };
  const meals = { ...(l.meal_log ?? {}) };
  $$<HTMLInputElement>(r, "[data-kcal]").forEach((i) => {
    const k = i.dataset.kcal!;
    const x = parseInt(i.value.replace(/,/g, ""), 10);
    meals[k] = { ...meals[k], kcal: x >= 0 && x <= 10000 ? x : null };
  });
  l.meal_log = meals;
  if (r.querySelector("[data-kcal]")) {
    const total = SLOTS.reduce((a, [k]) => a + (Number(meals[k]?.kcal) || 0), 0);
    l.calories_in = total || null;
  }
  set("protein_g", numIn("protein_g", 2000));
  set("carbs_g", numIn("carbs_g", 3000));
  set("fat_g", numIn("fat_g", 2000));
  set("calories_burned", numIn("calories_burned", 20000) as number | null | undefined);
  set("sleep_hours", numIn("sleep_hours", 24));
  set("fasted_hours", numIn("fasted_hours", 96));
  const steps = numIn("steps", 200000);
  if (steps !== undefined) l.steps = Math.round(steps ?? 0);
  const walked = numIn("walked", 300);
  if (walked !== undefined) l.walked_km = walked === null ? null : Math.round((isImperial() ? walked / 0.621371 : walked) * 100) / 100;
  const acc = val("accomplishment");
  if (acc !== undefined) l.accomplishment = acc || null;
  const notes = val("notes");
  if (notes !== undefined) l.notes = notes || null;
  const wt = val("weight");
  if (wt !== undefined) w.weight = wt;
  const custom = { ...(l.custom ?? {}) };
  $$<HTMLInputElement>(r, "input[data-custom]").forEach((i) => {
    if (i.dataset.kind === "number") {
      const x = parseFloat(i.value);
      custom[i.dataset.custom!] = Number.isFinite(x) ? x : null;
    } else custom[i.dataset.custom!] = i.value.trim() || null;
  });
  l.custom = custom;
  // The old meal ticks (rings and app 1.0.0) follow the meal table.
  l.meals = Object.fromEntries(SLOTS.map(([k]) => [k, !!meals[k]?.done]));
}

async function writeWeight(w: Working): Promise<void> {
  const v = parseFloat(w.weight);
  if (!(v > 0)) return;
  const kg = isImperial() ? v / 2.20462 : v;
  if (kg < 20 || kg > 400) throw new Error("Check the weight");
  await saveWeight(w.day, kg);
}

/** Save now: drafts go to the database; a submitted log only changes when updated. */
async function persist(final: boolean): Promise<void> {
  const w = cur!;
  clearTimeout(timer);
  if (final) {
    w.log.status = "submitted";
    w.log.submitted_at = new Date().toISOString();
  }
  if (w.log.status === "submitted" && !final) {
    toLocal({ ...w, dirty: true });
    w.dirty = true;
    return;
  }
  await writeWeight(w);
  await saveLog(w.log);
  w.dirty = false;
  w.savedAt = Date.now();
  toLocal(w);
}

function changed(r: HTMLElement): void {
  read(r);
  const w = cur!;
  w.dirty = true;
  toLocal(w);
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    persist(false)
      .then(() => {
        const t = r.querySelector("#draft-tag");
        if (t) t.textContent = "Draft saved";
      })
      .catch((e) => console.warn("autosave", e));
  }, 900);
}

export function leaveLog(): void {
  if (cur?.dirty && cur.log.status !== "submitted") void persist(false).catch(() => {});
}

export function bindLog(r: HTMLElement): void {
  const w = cur!;
  const l = w.log;
  const redraw = () => {
    read(r);
    void refresh();
  };
  r.querySelectorAll(".scroll input, .scroll textarea").forEach((i) => i.addEventListener("input", () => changed(r)));
  $$(r, "[data-kcal]").forEach((i) =>
    i.addEventListener("input", () => {
      const t = r.querySelector("#kcal-total");
      if (t) t.textContent = SLOTS.reduce((a, [k]) => a + (parseInt(($<HTMLInputElement>(r, `[data-kcal="${k}"]`)?.value ?? "").replace(/,/g, ""), 10) || 0), 0).toLocaleString("en-US");
    }),
  );
  $$(r, "[data-meal]").forEach((b) =>
    b.addEventListener("click", () => {
      read(r);
      const k = b.dataset.meal!;
      l.meal_log = { ...l.meal_log, [k]: { ...l.meal_log?.[k], done: !l.meal_log?.[k]?.done } };
      changed(r);
      redraw();
    }),
  );
  $$(r, "[data-energy]").forEach((b) => b.addEventListener("click", () => ((l.energy = b.dataset.energy as Log["energy"]), changed(r), redraw())));
  r.querySelector("#workout_done")?.addEventListener("click", () => {
    l.workout_done = !l.workout_done;
    changed(r);
    redraw();
  });
  r.querySelector("#rest_day")?.addEventListener("click", () => {
    l.rest_day = !l.rest_day;
    changed(r);
    redraw();
  });
  r.querySelector("#less")?.addEventListener("click", () => ((l.water_ml = Math.max(0, l.water_ml - 250)), changed(r), redraw()));
  r.querySelector("#more")?.addEventListener("click", () => ((l.water_ml = Math.min(20000, l.water_ml + 250)), changed(r), redraw()));
  r.querySelector("#use-fast")?.addEventListener("click", (e) => {
    const h = Number((e.currentTarget as HTMLElement).textContent?.replace(/[^\d.]/g, ""));
    l.fasted_hours = h;
    changed(r);
    redraw();
  });
  $$(r, "button[data-custom]").forEach((b) =>
    b.addEventListener("click", () => {
      read(r);
      const id = b.dataset.custom!;
      l.custom = { ...l.custom, [id]: b.dataset.kind === "check" ? l.custom?.[id] !== true : Number(b.dataset.v) };
      changed(r);
      redraw();
    }),
  );
  const go = (delta: number) => {
    leaveLog();
    day = addDays(w.day, delta);
    if (day > today()) day = today();
    void refresh();
  };
  $(r, "#prev-day").addEventListener("click", () => (w.day > addDays(today(), -30) ? go(-1) : toast("You can edit logs from the last 30 days")));
  $(r, "#next-day").addEventListener("click", () => go(1));
  $(r, "#edit-track").addEventListener("click", () => trackSheet(false));
  r.querySelector("#pick-track")?.addEventListener("click", () => trackSheet(false));
  r.querySelector("#draft")?.addEventListener("click", (e) =>
    busy(e.currentTarget as HTMLButtonElement, async () => {
      read(r);
      await persist(false);
      toast("Draft saved");
      void refresh();
    }, words),
  );
  $(r, "#submit").addEventListener("click", (e) =>
    busy(e.currentTarget as HTMLButtonElement, async () => {
      read(r);
      const was = l.status === "submitted";
      await persist(true);
      trackEvent(was ? "log_updated" : "log_submitted");
      toast(was ? "Log updated" : "Daily log submitted. Nice work!");
      void refresh();
    }, words),
  );
  if (w.day === today())
    void syncSteps().then((changedSteps) => {
      if (changedSteps) void refresh();
    });
}

// ---- what to track ---------------------------------------------------------------------

/** The "what would you like to track?" pop-up: on the first visit and from Settings. */
export function trackSheet(first: boolean, after?: () => void): void {
  const s = state.settings.log;
  const rec = new Set(recommended(state.health));
  const picked = new Set(tracked(s, state.health));
  const share: Record<string, boolean> = fullShare(s);
  let custom: CustomMetric[] = structuredClone(s.custom ?? []);
  const render = () => `
    <h2 class="h1" style="font-size:22px">What would you like to track in your daily log?</h2>
    <p class="small muted" style="line-height:1.45;margin-top:-4px">Not all fields need to be completed daily. Your selections decide which options appear in your daily log.</p>
    <div class="track-head tiny muted"><span class="grow">Track</span><span>Crew sees</span></div>
    <div class="card list" style="padding-top:0;padding-bottom:0">
      ${METRICS.map((m) => trackRow(`${m.key}`, m.label + (rec.has(m.key) ? "" : ""), rec.has(m.key))).join("")}
    </div>
    <div class="split" style="margin-top:4px"><h2 class="h2">Your own metrics</h2>${isPro() ? "" : `<span class="tag pro">PRO</span>`}</div>
    ${custom.length ? `<div class="card list" style="padding-top:0;padding-bottom:0">${custom.map((c) => trackRow(`c:${c.id}`, c.name, false, c.id)).join("")}</div>` : `<p class="fine" style="margin-top:-6px">Track anything else: water, sugar, supplements, mood, meditation or your own habits.</p>`}
    <button class="btn outline" id="add-custom">+ Add your own metric</button>
    <p class="fine">Turning something off only hides it: what you logged before is kept.</p>
    <button class="btn" id="t-save">${first ? "Start my log" : "Save"}</button>`;
  const trackRow = (key: string, label: string, recommendedKey: boolean, customId?: string) =>
    `<div class="row" style="min-height:52px;gap:10px">
      <button class="check-btn" data-t="${esc(key)}" aria-pressed="${picked.has(key)}" aria-label="Track ${esc(label)}"><span class="check ${picked.has(key) ? "on" : ""}" style="color:#fff">${picked.has(key) ? icon.check : ""}</span></button>
      <span class="grow" style="font-size:15px;font-weight:600">${esc(label)}${recommendedKey ? ` <span class="tag shared" style="font-size:10px;padding:2px 6px">Suggested</span>` : ""}</span>
      ${customId ? `<button class="link" data-del="${esc(customId)}" style="padding:4px;font-size:12px;color:#b23c1f">Remove</button>` : ""}
      <button class="switch" role="switch" data-s="${esc(key)}" aria-checked="${!!share[key] && picked.has(key)}" ${picked.has(key) ? "" : "disabled"} aria-label="Share ${esc(label)} with my crew"></button>
    </div>`;
  sheet(`<div id="track-body">${render()}</div>`, (el, done) => {
    const bindBody = () => {
      const body = $(el, "#track-body");
      $$(body, "[data-t]").forEach((b) =>
        b.addEventListener("click", () => {
          const k = b.dataset.t!;
          if (picked.has(k)) picked.delete(k);
          else picked.add(k);
          body.innerHTML = render();
          bindBody();
        }),
      );
      $$(body, "[data-s]").forEach((b) =>
        b.addEventListener("click", () => {
          const k = b.dataset.s!;
          share[k] = !share[k];
          b.setAttribute("aria-checked", String(share[k]));
        }),
      );
      $$(body, "[data-del]").forEach((b) =>
        b.addEventListener("click", () => {
          const id = b.dataset.del!;
          custom = custom.filter((c) => c.id !== id);
          picked.delete(`c:${id}`);
          body.innerHTML = render();
          bindBody();
        }),
      );
      $(body, "#add-custom").addEventListener("click", () => {
        if (!isPro()) {
          done();
          return void open("pro");
        }
        customForm(body, (c) => {
          custom.push(c);
          picked.add(`c:${c.id}`);
          share[`c:${c.id}`] = false;
          body.innerHTML = render();
          bindBody();
        });
      });
      $(body, "#t-save").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          s.setup = true;
          s.track = [...METRICS.map((m) => m.key).filter((k) => picked.has(k)), ...custom.map((c) => `c:${c.id}`).filter((k) => picked.has(k))];
          s.custom = custom;
          s.share = share;
          await saveSettings(state.settings);
          trackEvent("log_setup", { metrics: String(s.track.length) });
          done();
          after?.();
          await refresh();
        }, words),
      );
    };
    bindBody();
  });
}

function customForm(body: HTMLElement, add: (c: CustomMetric) => void): void {
  const box = document.createElement("div");
  box.className = "card";
  box.innerHTML = `
    <label class="field"><span>Name</span><input class="input" id="c-name" maxlength="40" placeholder="Water, sugar, supplements, mood…"></label>
    <div class="field"><span>Type</span><div class="seg" role="group" aria-label="Type">${[["number", "Number"], ["check", "Checkbox"], ["text", "Text"], ["rating", "Rating"]].map(([k, l], i) => `<button data-kind="${k}" aria-pressed="${i === 0}">${l}</button>`).join("")}</div></div>
    <label class="field" id="c-unit-f"><span>Unit (optional)</span><input class="input" id="c-unit" maxlength="12" placeholder="glasses, g, min"></label>
    <button class="btn" id="c-add">Add</button>`;
  $(body, "#add-custom").replaceWith(box);
  let kind: CustomMetric["kind"] = "number";
  $$(box, "[data-kind]").forEach((b) =>
    b.addEventListener("click", () => {
      kind = b.dataset.kind as CustomMetric["kind"];
      $$(box, "[data-kind]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      ($(box, "#c-unit-f") as HTMLElement).style.display = kind === "number" ? "" : "none";
    }),
  );
  $<HTMLInputElement>(box, "#c-name").focus();
  $(box, "#c-add").addEventListener("click", () => {
    const name = $<HTMLInputElement>(box, "#c-name").value.trim();
    if (!name) return toast("Give it a name");
    const unit = $<HTMLInputElement>(box, "#c-unit").value.trim();
    add({ id: "c" + Date.now().toString(36), name, kind, ...(kind === "number" && unit ? { unit } : {}) });
  });
}

/** Back to today (after the app was away for a day, or the tab is reopened). */
export function resetLogDay(): void {
  day = today();
  if (cur && cur.day !== day) cur = null;
}
