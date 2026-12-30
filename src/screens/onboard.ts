// First run: your name and username, your health profile, then your goals.
import { ALLERGENS, CONDITIONS, DIETS, waterTarget, type Allergen, type Condition, type Diet, type Health } from "../core";
import { blankHealth, close, register, root, state } from "../state";
import { track } from "../analytics";
import { saveGoal, saveHealth, saveProfile, usernameFree, words, type PlanRef } from "../supa";
import { $, $$, busy, esc, icon, toast, today, monday, addDays, weekday } from "../ui";

const COLORS = ["#ffd166", "#ff8a66", "#7cc4ff", "#8fe3c6", "#c7b9ff", "#f6a5c0"];

function steps(n: number): string {
  return `<div style="flex:1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px">${[1, 2, 3]
    .map((i) => `<span style="height:6px;border-radius:3px;background:${i <= n ? "var(--teal)" : "#e5ddd0"}"></span>`)
    .join("")}</div><span class="small" style="font-weight:600;color:var(--muted)">${n} of 3</span>`;
}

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
          await saveProfile({ display_name: n, username: u, color });
          Object.assign(state.profile!, { display_name: n, username: u, color });
          await root("health", { step: true });
        }, words),
      );
    },
  };
});

// ---- 2. health -------------------------------------------------------------------------
register("health", (arg) => {
  const onboarding = !!(arg as { step?: boolean } | undefined)?.step;
  const h: Health = structuredClone(state.health ?? blankHealth());
  let metric = (state.profile?.units ?? "metric") === "metric";
  const chip = (on: boolean, label: string, attr: string) =>
    `<button class="chip" ${attr} aria-pressed="${on}">${on ? icon.check.replace('stroke="currentColor"', 'stroke="#ffd166"') : ""}${esc(label)}</button>`;
  const heightText = () => {
    if (!h.heightCm) return "";
    if (metric) return String(Math.round(h.heightCm));
    const inches = Math.round(h.heightCm / 2.54);
    return `${Math.floor(inches / 12)}'${inches % 12}`;
  };
  const weightText = () => (h.weightKg ? String(metric ? Math.round(h.weightKg * 10) / 10 : Math.round(h.weightKg * 2.20462)) : "");
  return {
    render: () => `
      <div class="topbar">${onboarding ? `<span style="width:34px"></span>${steps(2)}` : `<button class="icon-btn back" data-close aria-label="Back">${icon.back}</button><span class="grow"></span>`}</div>
      <div class="scroll pad">
        <h1 class="h1 big">About you</h1>
        <p class="muted small" style="display:flex;gap:8px;line-height:1.45">${icon.lock}<span>Shapes your plan and meals. Only you see this. Your crew sees progress, never health details.</span></p>
        <div class="seg" role="group" aria-label="Units"><button data-u="m" aria-pressed="${metric}">Metric</button><button data-u="i" aria-pressed="${!metric}">Imperial</button></div>
        <div class="box3">
          <label class="stat"><span>Age</span><input id="age" inputmode="numeric" maxlength="3" value="${h.age ?? ""}" placeholder="–"></label>
          <label class="stat"><span>Height <span class="unit" id="hu">${metric ? "cm" : "ft'in"}</span></span><input id="height" inputmode="${metric ? "numeric" : "text"}" value="${esc(heightText())}" placeholder="–"></label>
          <label class="stat"><span>Weight <span class="unit" id="wu">${metric ? "kg" : "lb"}</span></span><input id="weight" inputmode="decimal" value="${weightText()}" placeholder="–"></label>
        </div>
        <h2 class="h2" style="margin-top:6px">Anything we should plan around?</h2>
        <div class="chips" id="conds">${CONDITIONS.map(([k, l]) => chip(h.conditions.includes(k), l, `data-k="${k}"`)).join("")}</div>
        <h2 class="h2" style="margin-top:6px">How do you eat?</h2>
        <div class="chips" id="diets">${DIETS.map(([k, l]) => chip(h.diet === k, l, `data-k="${k}"`)).join("")}</div>
        <h2 class="h2" style="margin-top:6px">Allergies</h2>
        <div class="chips" id="allergies">${ALLERGENS.map(([k, l]) => chip(h.allergies.includes(k), l, `data-k="${k}"`)).join("")}</div>
        <p class="fine" style="text-align:center">General guidance, not medical advice. Check with your doctor before big changes.</p>
        <button class="btn" id="save">${onboarding ? "Next" : "Save"}</button>
      </div>`,
    bind(r) {
      const rerender = async () => {
        r.innerHTML = await this_.render();
        this_.bind(r);
      };
      const this_ = this as unknown as { render: () => string; bind: (r: HTMLElement) => void };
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
        const w = parseFloat($<HTMLInputElement>(r, "#weight").value);
        const kg = metric ? w : w / 2.20462;
        h.weightKg = kg >= 25 && kg <= 350 ? Math.round(kg * 10) / 10 : null;
      };
      $$(r, "[data-u]").forEach((b) =>
        b.addEventListener("click", () => {
          readInputs();
          metric = b.dataset.u === "m";
          void rerender();
        }),
      );
      const toggle = (sel: string, fn: (k: string) => void) =>
        $$(r, `${sel} button`).forEach((b) =>
          b.addEventListener("click", () => {
            readInputs();
            fn(b.dataset.k!);
            void rerender();
          }),
        );
      toggle("#conds", (k) => {
        const c = k as Condition;
        h.conditions = h.conditions.includes(c) ? h.conditions.filter((x) => x !== c) : [...h.conditions, c];
      });
      toggle("#diets", (k) => (h.diet = k as Diet));
      toggle("#allergies", (k) => {
        const a = k as Allergen;
        h.allergies = h.allergies.includes(a) ? h.allergies.filter((x) => x !== a) : [...h.allergies, a];
      });
      $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
      $(r, "#save").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          readInputs();
          await saveHealth(h);
          state.health = h;
          state.waterGoal = await waterTarget(h);
          const units = metric ? "metric" : "imperial";
          if (state.profile && state.profile.units !== units) {
            await saveProfile({ units });
            state.profile.units = units;
          }
          if (onboarding) await root("goals");
          else {
            toast("Saved");
            close();
          }
        }, words),
      );
    },
  };
});

// ---- 3. goals --------------------------------------------------------------------------
const GOALS: [string, string, string, string][] = [
  ["lose", "Lose weight", "M4 7l6 6 4-4 6 6M20 10v5h-5", "#ffe9e2"],
  ["strong", "Get stronger", "M4 10v4M20 10v4M7 8v8M17 8v8M7 12h10", "#e3f3f0"],
  ["run", "Run a 5K or 10K", "M13 4a2 2 0 1 0 0 .1M8 21l3-6 3 2v4M6 12l3-3h4l2 4h3", "#fff3d6"],
  ["move", "Move every day", "M3 12h4l3-7 4 14 3-7h4", "#ece8ff"],
  ["ease", "Ease back or joint pain", "M12 3v18M8 7h8M7 12h10M8 17h8", "#e3f3f0"],
  ["energy", "More energy", "M13 3L5 14h6l-1 7 8-11h-6z", "#fff3d6"],
];

/** The template that fits the goals and health best. */
export function suggestTemplate(goals: string[], h: Health | null): string {
  const c = h?.conditions ?? [];
  if (goals.includes("ease")) return c.includes("lower_back_pain") && !c.includes("knee_pain") ? "back" : "knees";
  if (goals.includes("run")) return c.includes("knee_pain") ? "knees" : "c25k";
  if (goals.includes("strong") || goals.includes("lose")) return c.includes("knee_pain") ? "knees" : "strength";
  if (c.includes("lower_back_pain")) return "back";
  return c.includes("knee_pain") ? "knees" : "strength";
}
const NAMES: Record<string, string> = { c25k: "Couch to 5K", "10k": "Spring 10K", strength: "Strength basics", knees: "Kind to knees", back: "Back care flow" };
const WEEKS: Record<string, number> = { c25k: 8, "10k": 8, strength: 6, knees: 6, back: 4 };

register("goals", () => {
  const picked = new Set<string>(state.draftGoals);
  let days = 4;
  let mins = 30;
  return {
    render: () => `
      <div class="topbar"><button class="icon-btn back" id="back" aria-label="Back">${icon.back}</button>${steps(3)}</div>
      <div class="scroll pad">
        <h1 class="h1 big">What are you working towards?</h1>
        <p class="muted small">Pick one or more. You can change them any time.</p>
        <div class="goal-grid">${GOALS.map(([k, l, d, t]) => `<button class="goal" data-k="${k}" aria-pressed="${picked.has(k)}"><span class="tile" style="background:${t}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16302e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg></span>${l}<span class="tick">${icon.check}</span></button>`).join("")}</div>
        <h2 class="h2" style="margin-top:8px">Workouts a week</h2>
        <div class="nums" id="days">${[2, 3, 4, 5, 6].map((n) => `<button data-n="${n}" aria-pressed="${n === days}">${n}</button>`).join("")}</div>
        <h2 class="h2" style="margin-top:4px">Time per workout</h2>
        <div class="nums" id="mins">${[15, 30, 45, 60].map((n) => `<button data-n="${n}" aria-pressed="${n === mins}">${n} min</button>`).join("")}</div>
        <div style="flex:1;min-height:12px"></div>
        <button class="btn" id="go">Make my plan</button>
      </div>`,
    bind(r) {
      $$(r, ".goal").forEach((b) =>
        b.addEventListener("click", () => {
          const k = b.dataset.k!;
          if (picked.has(k)) picked.delete(k);
          else picked.add(k);
          b.setAttribute("aria-pressed", String(picked.has(k)));
          state.draftGoals = [...picked];
        }),
      );
      const nums = (sel: string, set: (n: number) => void) =>
        $$(r, `${sel} button`).forEach((b) =>
          b.addEventListener("click", () => {
            set(Number(b.dataset.n));
            $$(r, `${sel} button`).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
          }),
        );
      nums("#days", (n) => (days = n));
      nums("#mins", (n) => (mins = n));
      $(r, "#back").addEventListener("click", () => root("health", { step: true }));
      $(r, "#go").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          if (!picked.size) return toast("Pick at least one goal");
          const id = suggestTemplate([...picked], state.health);
          const d = today();
          // Start the plan this Monday (or next Monday from Friday on).
          const start = weekday(d) >= 4 ? addDays(monday(d), 7) : monday(d);
          const plan: PlanRef = { templateId: id, name: NAMES[id], startDate: start, weeks: WEEKS[id] };
          const goals = [...picked].map((k) => ({
            title: { lose: "Lose weight", strong: "Get stronger", run: "Run a 5K", move: "Move every day", ease: "Ease back or joint pain", energy: "More energy" }[k]!,
            kind: k === "lose" ? ("weight" as const) : k === "move" ? ("frequency" as const) : ("custom" as const),
            target: k === "move" ? days : null,
            current: 0,
            unit: k === "move" ? "days a week" : null,
            due: null,
            visibility: k === "lose" ? ("private" as const) : ("shared" as const),
          }));
          for (const g of goals) await saveGoal(g);
          await saveProfile({ plan, onboarded: true });
          track("onboarding_done");
          Object.assign(state.profile!, { plan, onboarded: true });
          localStorage.setItem("ft-minutes", String(mins));
          await root("tabs");
          toast(`Your plan: ${NAMES[id]}`);
        }, words),
      );
    },
  };
});
