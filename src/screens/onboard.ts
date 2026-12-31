// First run: your name, about you (body, activity, target), food & health, goals, then your
// personal plan with the calorie maths done behind the scenes. Each step also opens on its
// own from the profile to change it later ({ edit: true }).
import {
  ACTIVITY,
  ALLERGENS,
  AREAS,
  caloriePlan,
  chosenScenario,
  CONDITIONS,
  DIET_EXTRAS,
  DIETS,
  fastingHours,
  GOALS,
  legacyActivity,
  planName,
  waterTarget,
  type ActivityLevel,
  type Allergen,
  type CaloriePlan,
  type Condition,
  type Diet,
  type DietExtra,
  type Health,
  type PlanSpec,
} from "../core";
import { blankHealth, close, register, root, state } from "../state";
import { track } from "../analytics";
import { saveGoal, saveHealth, saveProfile, saveSettings, usernameFree, updateCrew, words, type PlanRef } from "../supa";
import { $, $$, busy, esc, icon, toast, today, monday, addDays, weekday, shortDate, parseDay } from "../ui";
import { fullShare } from "../metrics";

const COLORS = ["#ffd166", "#ff8a66", "#7cc4ff", "#8fe3c6", "#c7b9ff", "#f6a5c0"];
const STEPS = 5;

function steps(n: number): string {
  return `<div style="flex:1;display:grid;grid-template-columns:repeat(${STEPS},minmax(0,1fr));gap:6px">${Array.from({ length: STEPS }, (_, i) => i + 1)
    .map((i) => `<span style="height:6px;border-radius:3px;background:${i <= n ? "var(--teal)" : "#e5ddd0"}"></span>`)
    .join("")}</div><span class="small" style="font-weight:600;color:var(--muted)">${n} of ${STEPS}</span>`;
}

const chip = (on: boolean, label: string, attr: string) =>
  `<button class="chip" ${attr} aria-pressed="${on}">${on ? icon.check.replace('stroke="currentColor"', 'stroke="#ffd166"') : ""}${esc(label)}</button>`;

type StepArg = { step?: boolean; edit?: boolean } | undefined;
const editing = (arg: unknown) => !!(arg as StepArg)?.edit;

function topbar(arg: unknown, n: number, back?: string): string {
  if (editing(arg)) return `<div class="topbar"><button class="icon-btn back" data-close aria-label="Back">${icon.back}</button><span class="grow"></span></div>`;
  return `<div class="topbar">${back ? `<button class="icon-btn back" data-back="${back}" aria-label="Back">${icon.back}</button>` : `<span style="width:34px"></span>`}${steps(n)}</div>`;
}

function bindTop(r: HTMLElement): void {
  $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
  $$(r, "[data-back]").forEach((b) => b.addEventListener("click", () => root(b.dataset.back!, { step: true })));
}

/** The working copy of the health profile while the steps are filled in. */
function draft(): Health {
  return structuredClone({ ...blankHealth(), ...(state.health ?? {}) });
}

async function keep(h: Health): Promise<void> {
  await saveHealth(h);
  state.health = h;
  state.waterGoal = await waterTarget(h);
}

const isMetric = () => (state.profile?.units ?? "imperial") === "metric";
export const kgToShow = (kg: number) => (isMetric() ? `${Math.round(kg * 10) / 10} kg` : `${Math.round(kg * 2.20462)} lb`);
export const kgChange = (kg: number) => (isMetric() ? `${Math.round(Math.abs(kg) * 10) / 10} kg` : `${Math.round(Math.abs(kg) * 2.20462 * 10) / 10} lb`);
export const num = (n: number) => Math.round(n).toLocaleString("en-US");

// ---- 1. you ----------------------------------------------------------------------------
register("you", () => {
  let color = state.profile?.color ?? COLORS[0];
  return {
    render: () => `
      <div class="topbar"><span style="width:34px"></span>${steps(1)}</div>
      <div class="scroll pad">
        <h1 class="h1 big">Hi! What should your crew call you?</h1>
        <p class="muted" style="line-height:1.45">Friends find you by your username, so they can invite you.</p>
        <label class="field"><span>Your name</span><input class="input" id="name" autocomplete="given-name" maxlength="40" value="${esc(state.profile?.display_name ?? "")}" placeholder="Alex"></label>
        <label class="field"><span>Username</span>
          <div style="position:relative"><span style="position:absolute;left:16px;top:15px;color:var(--muted2);font-weight:600">@</span>
          <input class="input" id="user" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" style="padding-left:34px" value="${esc(state.profile?.username ?? "")}" placeholder="alex.moves"></div>
          <span id="user-note" class="fine">3 to 20 letters, numbers, dots or underscores</span></label>
        <div class="field"><span>Your colour</span><div class="chips" id="colors">${COLORS.map((c) => `<button class="avatar" data-c="${c}" aria-label="Colour" aria-pressed="${c === color}" style="background:${c};border:3px solid ${c === color ? "var(--ink)" : "transparent"};width:44px;height:44px"></button>`).join("")}</div></div>
        <div style="flex:1"></div>
        <button class="btn" id="next">Next</button>
      </div>`,
    bind(r) {
      const user = $<HTMLInputElement>(r, "#user");
      const name = $<HTMLInputElement>(r, "#name");
      user.addEventListener("input", () => (user.value = user.value.toLowerCase().replace(/[^a-z0-9._]/g, "")));
      if (!user.value && name.value) user.value = name.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14);
      $$(r, "#colors button").forEach((b) =>
        b.addEventListener("click", () => {
          color = b.dataset.c!;
          $$(r, "#colors button").forEach((x) => {
            x.setAttribute("aria-pressed", String(x === b));
            x.style.borderColor = x === b ? "var(--ink)" : "transparent";
          });
        }),
      );
      $(r, "#next").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          const n = name.value.trim();
          const u = user.value.trim();
          if (!n) return toast("Add your name");
          if (!/^[a-z0-9._]{3,20}$/.test(u)) return toast("Usernames are 3 to 20 letters, numbers, dots or underscores");
          if (u !== state.profile?.username && !(await usernameFree(u))) return toast("That username is taken");
          // New accounts start in US units (anyone can switch on the next step).
          const units = state.profile?.units ?? "imperial";
          await saveProfile({ display_name: n, username: u, color, units });
          Object.assign(state.profile!, { display_name: n, username: u, color, units });
          await root("about", { step: true });
        }, words),
      );
    },
  };
});

// ---- 2. about you ----------------------------------------------------------------------
register("about", (arg) => {
  const h = draft();
  let metric = isMetric();
  let targetBy: "weight" | "bmi" = h.targetBmi && !h.targetKg ? "bmi" : "weight";
  const heightText = () => {
    if (!h.heightCm) return "";
    if (metric) return String(Math.round(h.heightCm));
    const inches = Math.round(h.heightCm / 2.54);
    return `${Math.floor(inches / 12)}'${inches % 12}`;
  };
  const wText = (kg: number | null | undefined) => (kg ? String(metric ? Math.round(kg * 10) / 10 : Math.round(kg * 2.20462)) : "");
  const level = (): ActivityLevel => h.activityLevel ?? (h.activity as ActivityLevel) ?? "light";
  const self = {
    render: () => `
      ${topbar(arg, 2, "you")}
      <div class="scroll pad">
        <h1 class="h1 big">About you</h1>
        <p class="muted small" style="display:flex;gap:8px;line-height:1.45">${icon.lock}<span>This builds your plan and daily calories. Only you see it unless you choose to share your weight.</span></p>
        <div class="seg" role="group" aria-label="Units"><button data-u="i" aria-pressed="${!metric}">US units</button><button data-u="m" aria-pressed="${metric}">Metric</button></div>
        <div class="box3">
          <label class="stat"><span>Age</span><input id="age" inputmode="numeric" maxlength="3" value="${h.age ?? ""}" placeholder="–"></label>
          <label class="stat"><span>Height <span class="unit">${metric ? "cm" : "ft'in"}</span></span><input id="height" inputmode="${metric ? "numeric" : "text"}" value="${esc(heightText())}" placeholder="${metric ? "170" : "5'7"}"></label>
          <label class="stat"><span>Weight <span class="unit">${metric ? "kg" : "lb"}</span></span><input id="weight" inputmode="decimal" value="${wText(h.weightKg)}" placeholder="–"></label>
        </div>
        <div class="field"><span>Sex, for calorie maths</span>
          <div class="seg" role="group" aria-label="Sex">${[["female", "Female"], ["male", "Male"], ["", "Rather not say"]].map(([k, l]) => `<button data-sex="${k}" aria-pressed="${(h.sex ?? "") === k}">${l}</button>`).join("")}</div></div>
        <h2 class="h2" style="margin-top:6px">How active are you?</h2>
        <div class="choices" role="radiogroup" aria-label="Activity level">${ACTIVITY.map(([k, l, d]) => `<button class="choice" role="radio" data-act="${k}" aria-checked="${level() === k}"><span class="radio"></span><span class="grow"><b>${l}</b><span class="small muted">${d}</span></span></button>`).join("")}</div>
        <h2 class="h2" style="margin-top:6px">Your target</h2>
        <div class="seg" role="group" aria-label="Target by"><button data-by="weight" aria-pressed="${targetBy === "weight"}">Target weight</button><button data-by="bmi" aria-pressed="${targetBy === "bmi"}">Target BMI</button></div>
        <div class="box3" style="grid-template-columns:1fr 1.3fr">
          <label class="stat"><span>${targetBy === "weight" ? `Weight <span class="unit">${metric ? "kg" : "lb"}</span>` : "BMI"}</span><input id="target" inputmode="decimal" value="${targetBy === "weight" ? wText(h.targetKg) : (h.targetBmi ?? "")}" placeholder="${targetBy === "bmi" ? "24" : "–"}"></label>
          <label class="stat"><span>Reach it by</span><input id="by" type="date" min="${addDays(today(), 7)}" value="${esc(h.targetDate ?? "")}" style="font-size:15px"></label>
        </div>
        <p class="fine">No target date? Leave it empty and we'll pick a healthy pace.</p>
        <button class="btn" id="save">${editing(arg) ? "Save" : "Next"}</button>
      </div>`,
    bind(r: HTMLElement) {
      const rerender = () => {
        readInputs();
        r.innerHTML = self.render();
        self.bind(r);
      };
      const readInputs = () => {
        const age = parseInt($<HTMLInputElement>(r, "#age").value, 10);
        h.age = age >= 13 && age <= 110 ? age : null;
        const ht = $<HTMLInputElement>(r, "#height").value.trim();
        if (metric) {
          const cm = parseFloat(ht);
          h.heightCm = cm >= 100 && cm <= 250 ? cm : null;
        } else {
          const m = ht.match(/^(\d)\D*(\d{1,2})?/);
          const cm = m ? (parseInt(m[1], 10) * 12 + parseInt(m[2] ?? "0", 10)) * 2.54 : NaN;
          h.heightCm = cm >= 100 && cm <= 250 ? Math.round(cm) : null;
        }
        const toKg = (v: number) => (metric ? v : v / 2.20462);
        const w = toKg(parseFloat($<HTMLInputElement>(r, "#weight").value));
        h.weightKg = w >= 25 && w <= 350 ? Math.round(w * 10) / 10 : null;
        const t = parseFloat($<HTMLInputElement>(r, "#target").value);
        if (targetBy === "weight") {
          const kg = toKg(t);
          h.targetKg = kg >= 25 && kg <= 350 ? Math.round(kg * 10) / 10 : null;
          h.targetBmi = null;
        } else {
          h.targetBmi = t >= 15 && t <= 45 ? Math.round(t * 10) / 10 : null;
          h.targetKg = null;
        }
        const by = $<HTMLInputElement>(r, "#by").value;
        h.targetDate = /^\d{4}-\d{2}-\d{2}$/.test(by) ? by : null;
      };
      bindTop(r);
      $$(r, "[data-u]").forEach((b) =>
        b.addEventListener("click", () => {
          readInputs();
          metric = b.dataset.u === "m";
          r.innerHTML = self.render();
          self.bind(r);
        }),
      );
      $$(r, "[data-sex]").forEach((b) => b.addEventListener("click", () => ((h.sex = (b.dataset.sex || null) as Health["sex"]), rerender())));
      $$(r, "[data-act]").forEach((b) =>
        b.addEventListener("click", () => {
          const l = b.dataset.act as ActivityLevel;
          h.activityLevel = l;
          h.activity = legacyActivity(l);
          rerender();
        }),
      );
      $$(r, "[data-by]").forEach((b) => b.addEventListener("click", () => (readInputs(), (targetBy = b.dataset.by as typeof targetBy), rerender())));
      $(r, "#save").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          readInputs();
          if (!h.activityLevel) {
            h.activityLevel = level();
            h.activity = legacyActivity(h.activityLevel);
          }
          await keep(h);
          const units = metric ? "metric" : "imperial";
          if (state.profile && state.profile.units !== units) {
            await saveProfile({ units });
            state.profile.units = units;
          }
          if (editing(arg)) {
            toast("Saved");
            close();
          } else await root("food", { step: true });
        }, words),
      );
    },
  };
  return self;
});

// ---- 3. food & health ------------------------------------------------------------------
/** The single main diet that app 1.0.0 reads: the strictest pattern picked. */
function mainDiet(ds: string[]): Diet {
  for (const d of ["vegan", "vegetarian", "pescatarian", "kosher", "halal"] as Diet[]) if (ds.includes(d)) return d;
  return "everything";
}

register("food", (arg) => {
  const h = draft();
  let diets = new Set<string>(h.diets?.length ? h.diets : h.diet !== "everything" ? [h.diet] : []);
  let otherOn = !!h.allergiesOther;
  const fast = h.fasting ?? { start: "19:00", end: "11:00" };
  const self = {
    render: () => {
      const hours = fastingHours(fast.start, fast.end);
      const careful = h.conditions.some((c) => c === "type2_diabetes" || c === "pregnancy" || c === "high_blood_pressure" || c === "thyroid");
      return `
      ${topbar(arg, 3, "about")}
      <div class="scroll pad">
        <h1 class="h1 big">Food & health</h1>
        <h2 class="h2" style="margin-top:6px">Anything we should plan around?</h2>
        <p class="fine" style="margin-top:-4px">These change the moves in your workouts and the meals we suggest.</p>
        <div class="chips" id="conds">${CONDITIONS.map(([k, l]) => chip(h.conditions.includes(k), l, `data-k="${k}"`)).join("")}</div>
        ${careful ? `<div class="card coral small" style="display:flex;gap:10px;line-height:1.45;color:#5c2516">${icon.warn}<span>If your condition or medicines affect exercise, fasting or how much you eat, check with your doctor before you start. We'll keep your plan gentle where it matters.</span></div>` : ""}
        <h2 class="h2" style="margin-top:6px">How do you eat?</h2>
        <p class="fine" style="margin-top:-4px">Pick as many as you like.</p>
        <div class="chips" id="diets">${[...DIETS, ...DIET_EXTRAS].map(([k, l]) => chip(k === "everything" ? diets.size === 0 : diets.has(k), l, `data-k="${k}"`)).join("")}</div>
        ${diets.has("intermittent_fasting") ? `<section class="card">
          <h2 class="h2" style="font-size:16px">What is your fasting window?</h2>
          <div class="box3" style="grid-template-columns:1fr 1fr;margin-top:8px">
            <label class="stat"><span>Start fasting</span><input id="f-start" type="time" value="${esc(fast.start)}" style="font-size:16px"></label>
            <label class="stat"><span>Stop fasting</span><input id="f-end" type="time" value="${esc(fast.end)}" style="font-size:16px"></label>
          </div>
          <p class="small" style="margin-top:8px"><b id="f-hours">${hours ? `Total fasting window: ${hours} hours` : "Pick both times"}</b></p>
        </section>` : ""}
        <h2 class="h2" style="margin-top:6px">Food allergies</h2>
        <div class="chips" id="allergies">${ALLERGENS.map(([k, l]) => chip(h.allergies.includes(k), l, `data-k="${k}"`)).join("")}${chip(otherOn, "Other", 'data-other="1"')}</div>
        ${otherOn ? `<label class="field"><span>Other allergies</span><input class="input" id="other" maxlength="200" value="${esc(h.allergiesOther ?? "")}" placeholder="Strawberries, mustard"></label>` : ""}
        <p class="fine" style="text-align:center">General guidance, not medical advice. Check with your doctor before big changes.</p>
        <button class="btn" id="save">${editing(arg) ? "Save" : "Next"}</button>
      </div>`;
    },
    bind(r: HTMLElement) {
      const read = () => {
        const o = r.querySelector<HTMLInputElement>("#other");
        if (o) h.allergiesOther = o.value.trim();
        const s = r.querySelector<HTMLInputElement>("#f-start");
        const e = r.querySelector<HTMLInputElement>("#f-end");
        if (s && e) {
          fast.start = s.value || fast.start;
          fast.end = e.value || fast.end;
        }
      };
      const rerender = () => {
        read();
        r.innerHTML = self.render();
        self.bind(r);
      };
      bindTop(r);
      $$(r, "#conds button").forEach((b) =>
        b.addEventListener("click", () => {
          const c = b.dataset.k as Condition;
          h.conditions = h.conditions.includes(c) ? h.conditions.filter((x) => x !== c) : [...h.conditions, c];
          rerender();
        }),
      );
      $$(r, "#diets button").forEach((b) =>
        b.addEventListener("click", () => {
          const k = b.dataset.k!;
          if (k === "everything") diets = new Set([...diets].filter((d) => DIET_EXTRAS.some(([x]) => x === d)));
          else if (diets.has(k)) diets.delete(k);
          else diets.add(k);
          rerender();
        }),
      );
      $$(r, "#allergies [data-k]").forEach((b) =>
        b.addEventListener("click", () => {
          const a = b.dataset.k as Allergen;
          h.allergies = h.allergies.includes(a) ? h.allergies.filter((x) => x !== a) : [...h.allergies, a];
          rerender();
        }),
      );
      r.querySelector("[data-other]")?.addEventListener("click", () => {
        otherOn = !otherOn;
        if (!otherOn) h.allergiesOther = "";
        rerender();
      });
      const showHours = () => {
        read();
        const el = r.querySelector("#f-hours");
        const hh = fastingHours(fast.start, fast.end);
        if (el) el.textContent = hh ? `Total fasting window: ${hh} hours` : "Pick both times";
      };
      r.querySelector("#f-start")?.addEventListener("change", showHours);
      r.querySelector("#f-end")?.addEventListener("change", showHours);
      $(r, "#save").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          read();
          const list = [...diets] as (Diet | DietExtra)[];
          h.diets = list;
          h.diet = mainDiet(list);
          h.fasting = diets.has("intermittent_fasting") ? { ...fast } : null;
          await keep(h);
          if (editing(arg)) {
            toast("Saved");
            close();
          } else await root("goals", { step: true });
        }, words),
      );
    },
  };
  return self;
});

// ---- 4. goals --------------------------------------------------------------------------
const GOAL_ICONS: Record<string, [string, string]> = {
  lose: ["M4 7l6 6 4-4 6 6M20 10v5h-5", "#ffe9e2"],
  burn_fat: ["M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2.5-5 .5 1.5 1.5 2 2.5 2-1-3 0-5 0-7z", "#ffe9e2"],
  toned: ["M6 12h12M9 8v8M15 8v8", "#e3f3f0"],
  build_muscle: ["M4 10v4M20 10v4M7 8v8M17 8v8M7 12h10", "#e3f3f0"],
  strong: ["M5 20l4-8 3 3 3-7 4 12", "#e3f3f0"],
  firmness: ["M12 4l7 4v8l-7 4-7-4V8z", "#ece8ff"],
  run: ["M13 4a2 2 0 1 0 0 .1M8 21l3-6 3 2v4M6 12l3-3h4l2 4h3", "#fff3d6"],
  move: ["M3 12h4l3-7 4 14 3-7h4", "#ece8ff"],
  blood_sugar: ["M12 3c3 5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6 6-11z", "#fff3d6"],
  ease: ["M12 3v18M8 7h8M7 12h10M8 17h8", "#e3f3f0"],
  energy: ["M13 3L5 14h6l-1 7 8-11h-6z", "#fff3d6"],
};

/** The personal plan for the goals step's answers, starting this Monday (next from Friday). */
export async function personalPlan(h: Health): Promise<PlanRef> {
  const spec: PlanSpec = {
    goals: h.goals ?? [],
    days: h.daysPerWeek ?? 3,
    minutes: h.minutes ?? 30,
    areas: (h.areas ?? []).filter((a) => a !== "full"),
    level: ["active", "very_active", "extra_active"].includes(h.activityLevel ?? "") ? "regular" : "beginner",
  };
  const d = today();
  const start = weekday(d) >= 4 ? addDays(monday(d), 7) : monday(d);
  return { templateId: "custom", name: await planName(spec), startDate: start, weeks: 8, spec };
}

register("goals", (arg) => {
  const h = draft();
  const picked = new Set<string>(h.goals?.length ? h.goals : state.draftGoals);
  let days = h.daysPerWeek ?? 3;
  let mins = h.minutes ?? 30;
  const areas = new Set<string>(h.areas?.length ? h.areas : ["full"]);
  const self = {
    render: () => `
      ${topbar(arg, 4, "food")}
      <div class="scroll pad">
        <h1 class="h1 big">What are you working towards?</h1>
        <p class="muted small">Pick one or more. You can change them any time.</p>
        <div class="goal-grid">${GOALS.map(([k, l]) => {
          const [d, t] = GOAL_ICONS[k];
          return `<button class="goal" data-k="${k}" aria-pressed="${picked.has(k)}"><span class="tile" style="background:${t}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16302e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg></span>${l}<span class="tick">${icon.check}</span></button>`;
        }).join("")}</div>
        ${picked.has("firmness") ? `<p class="fine" style="margin-top:-4px">Strength training and steady weight loss can help your body look and feel firmer. Exercise can't remove loose skin.</p>` : ""}
        <h2 class="h2" style="margin-top:8px">Workouts a week</h2>
        <div class="nums" id="days">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<button data-n="${n}" aria-pressed="${n === days}">${n}</button>`).join("")}</div>
        <p class="fine" id="days-note" style="margin-top:-4px">${days >= 6 ? "We'll mix in lighter days and active recovery so your body can rest." : "We'll space your workouts through the week."}</p>
        <h2 class="h2" style="margin-top:4px">Time per workout</h2>
        <div class="nums" id="mins">${[15, 30, 45, 60].map((n) => `<button data-n="${n}" aria-pressed="${n === mins}">${n} min</button>`).join("")}</div>
        <h2 class="h2" style="margin-top:4px">Any areas of your body you want to focus on?</h2>
        <div class="chips" id="areas">${AREAS.map(([k, l]) => chip(areas.has(k), l, `data-k="${k}"`)).join("")}</div>
        <p class="fine" style="margin-top:-4px">Focus areas get extra moves in a balanced plan. Fat can't be burned from one spot, so the whole plan works on that.</p>
        <div style="flex:1;min-height:12px"></div>
        <button class="btn" id="go">${editing(arg) ? "Update my plan" : "Make my plan"}</button>
      </div>`,
    bind(r: HTMLElement) {
      const rerender = () => {
        r.innerHTML = self.render();
        self.bind(r);
      };
      bindTop(r);
      $$(r, ".goal").forEach((b) =>
        b.addEventListener("click", () => {
          const k = b.dataset.k!;
          if (picked.has(k)) picked.delete(k);
          else picked.add(k);
          state.draftGoals = [...picked];
          rerender();
        }),
      );
      $$(r, "#days button").forEach((b) => b.addEventListener("click", () => ((days = Number(b.dataset.n)), rerender())));
      $$(r, "#mins button").forEach((b) => b.addEventListener("click", () => ((mins = Number(b.dataset.n)), rerender())));
      $$(r, "#areas button").forEach((b) =>
        b.addEventListener("click", () => {
          const k = b.dataset.k!;
          if (k === "full") {
            areas.clear();
            areas.add("full");
          } else {
            areas.delete("full");
            if (areas.has(k)) areas.delete(k);
            else areas.add(k);
            if (!areas.size) areas.add("full");
          }
          rerender();
        }),
      );
      $(r, "#go").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          if (!picked.size) return toast("Pick at least one goal");
          h.goals = [...picked];
          h.daysPerWeek = days;
          h.minutes = mins;
          h.areas = [...areas];
          await keep(h);
          const plan = await personalPlan(h);
          // A crew plan the person runs stays shared; otherwise this is their own plan.
          const p = state.profile!;
          const firstTime = !p.onboarded;
          if (firstTime) {
            const titles = Object.fromEntries(GOALS);
            for (const k of picked) {
              await saveGoal({
                title: titles[k],
                kind: k === "lose" ? "weight" : k === "move" ? "frequency" : "custom",
                target: k === "move" ? days : null,
                current: 0,
                unit: k === "move" ? "days a week" : null,
                due: k === "lose" ? h.targetDate ?? null : null,
                visibility: k === "lose" ? "private" : "shared",
              }).catch(() => {});
            }
          }
          // Updating goals rebuilds the person's own plan (a crew's shared plan stays as it is,
          // unless it's a personal plan the person runs for the crew).
          {
            await saveProfile({ plan });
            p.plan = plan;
            const crew = state.crews.find((c) => c.id === state.crewId);
            if (crew && crew.owner_id === p.id && crew.plan?.templateId === "custom") {
              await updateCrew(crew.id, { plan });
              crew.plan = plan;
            }
          }
          track(firstTime ? "plan_built" : "plan_updated");
          localStorage.setItem("ft-minutes", String(mins));
          if (editing(arg)) {
            close();
            toast(`Your plan: ${plan.name}`);
          } else await root("yourplan", { step: true });
        }, words),
      );
    },
  };
  return self;
});

// ---- 5. your plan ----------------------------------------------------------------------
/** The calorie plan in plain words: what your body uses, the target, and three ways there. */
export function calorieSection(c: CaloriePlan, h: Health): string {
  if (c.kind === "none") return `<div class="card sand small" style="line-height:1.45">${esc(c.notes[0] ?? "")}</div>`;
  const pick = chosenScenario(c, h);
  const facts: [string, string][] = [];
  if (c.bmi) facts.push(["BMI", `${c.bmi}`]);
  facts.push(["Your body uses", `${num(c.tdee)} cal a day`]);
  if (c.kind !== "maintain" && c.targetKg) facts.push(["Target", `${kgToShow(c.targetKg)}${c.targetBmi ? ` · BMI ${c.targetBmi}` : ""}`]);
  if (c.kind === "lose") {
    facts.push([isMetric() ? "To lose" : "Pounds to lose", kgChange(c.changeKg)]);
    if (c.weeks) facts.push(["Weeks", `${c.weeks}${c.planDate ? ` (by ${shortDate(c.planDate)})` : ""}`]);
    facts.push([isMetric() ? "Per week" : "Pounds a week", kgChange(c.perWeekKg)]);
    facts.push(["Daily deficit", `${num(c.deficit)} cal`]);
  } else if (c.kind === "gain") {
    facts.push(["To gain", kgChange(c.changeKg)]);
    facts.push(["Eat", `${num(c.calories)} cal a day`]);
  } else facts.push(["Eat", `about ${num(c.calories)} cal a day`]);
  const notes = c.notes.filter((n) => !/doctor|medical supervision|Fasting isn't/.test(n));
  const safety = c.notes.filter((n) => /doctor|medical supervision|Fasting isn't/.test(n));
  return `
    <section class="card">
      <div class="facts">${facts.map(([k, v]) => `<div><span class="tiny muted">${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>
      ${c.bmiLabel ? `<p class="tiny muted" style="margin-top:8px">BMI: ${esc(c.bmiLabel.toLowerCase())}. BMI is a rough guide and doesn't see muscle.</p>` : ""}
    </section>
    ${notes.map((n) => `<div class="card sun small" style="line-height:1.45">${esc(n)}${c.suggestedDate && !c.realistic ? ` <b>New date: ${esc(shortDate(c.suggestedDate))}.</b>` : ""}</div>`).join("")}
    ${c.kind === "lose" ? `
      <h2 class="h2" style="margin-top:4px">Pick how you'll get there</h2>
      <p class="fine" style="margin-top:-4px">Eating and moving work together. "Burn" is extra movement on top of your usual activity, so nothing is counted twice.</p>
      <div class="choices" role="radiogroup" aria-label="How to make your deficit">${c.scenarios.map((s) => `<button class="choice" role="radio" data-sc="${s.key}" aria-checked="${pick?.key === s.key}"><span class="radio"></span><span class="grow"><b>${esc(s.title)}</b><span class="small">Eat <b>${num(s.eat)}</b> calories${s.burn ? ` · Burn <b>${num(s.burn)}</b> calories` : ""}</span></span></button>`).join("")}</div>` : ""}
    ${safety.map((n) => `<div class="card coral small" style="display:flex;gap:10px;line-height:1.45;color:#5c2516">${icon.warn}<span>${esc(n)}</span></div>`).join("")}`;
}

register("yourplan", (arg) => {
  const h = draft();
  let shareWeight = state.settings.log.share?.weight ?? false;
  let shareMeals = state.settings.log.share?.meals ?? false;
  let calories: CaloriePlan | null = null;
  const self = {
    async render() {
      calories = await caloriePlan(h, today());
      const p = state.profile!.plan;
      const days = h.daysPerWeek ?? 3;
      return `
      ${editing(arg) ? `<div class="topbar"><button class="icon-btn back" data-close aria-label="Back">${icon.back}</button><span class="grow"></span></div>` : `<div class="topbar"><button class="icon-btn back" data-back="goals" aria-label="Back">${icon.back}</button>${steps(5)}</div>`}
      <div class="scroll pad">
        <h1 class="h1 big">${editing(arg) ? "Your calorie plan" : "Your plan is ready"}</h1>
        ${p && !editing(arg) ? `<div class="card teal" style="padding:14px 16px"><div class="display" style="font-size:21px">${esc(p.name)}</div><div class="small" style="color:var(--on-teal);margin-top:2px">${days} workout${days > 1 ? "s" : ""} a week · ${h.minutes ?? 30} min · warm-up, workout and cool-down every time</div></div>` : ""}
        ${calorieSection(calories, h)}
        ${editing(arg) ? "" : `
        <h2 class="h2" style="margin-top:4px">Sharing with your crew</h2>
        <section class="card list">
          <div class="row"><span class="grow"><span class="row-title" style="font-weight:600">Would you like to share your weight with your crew?</span></span><button class="switch" role="switch" id="sw-weight" aria-checked="${shareWeight}" aria-label="Share my weight"></button></div>
          <div class="row"><span class="grow"><span class="row-title" style="font-weight:600">Would you like to share your meals with your crew?</span></span><button class="switch" role="switch" id="sw-meals" aria-checked="${shareMeals}" aria-label="Share my meals"></button></div>
        </section>
        <p class="fine" style="margin-top:-4px">Both are off unless you turn them on. You choose what else your crew sees in your daily log, and can change it any time.</p>`}
        <p class="fine">General guidance, not medical advice.</p>
        <button class="btn" id="go">${editing(arg) ? "Save" : "Let's go"}</button>
      </div>`;
    },
    bind(r: HTMLElement) {
      bindTop(r);
      $$(r, "[data-sc]").forEach((b) =>
        b.addEventListener("click", () => {
          h.scenario = b.dataset.sc as Health["scenario"];
          $$(r, "[data-sc]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
        }),
      );
      r.querySelector("#sw-weight")?.addEventListener("click", (e) => {
        shareWeight = !shareWeight;
        (e.currentTarget as HTMLElement).setAttribute("aria-checked", String(shareWeight));
      });
      r.querySelector("#sw-meals")?.addEventListener("click", (e) => {
        shareMeals = !shareMeals;
        (e.currentTarget as HTMLElement).setAttribute("aria-checked", String(shareMeals));
      });
      $(r, "#go").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          if (calories?.kind === "lose" && !h.scenario) h.scenario = "balanced";
          await keep(h);
          if (editing(arg)) {
            toast("Saved");
            return close();
          }
          const log = state.settings.log;
          log.share = { ...fullShare(log), weight: shareWeight, meals: shareMeals };
          await saveSettings(state.settings);
          await saveProfile({ onboarded: true });
          state.profile!.onboarded = true;
          track("onboarding_done");
          await root("tabs");
        }, words),
      );
    },
  };
  return self;
});

/** The plan's date in words, for toasts. */
export function startsWhen(start: string): string {
  return start === monday(today()) ? "this week" : `on ${parseDay(start).toLocaleDateString(undefined, { weekday: "long" })}`;
}
