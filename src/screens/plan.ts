// Plan: the week's routine (shared with the crew or your own) and your goals; starting a plan.
import { adapt, templates, type Template } from "../core";
import { activePlan, blankHealth, close, currentCrew, open, planWeek, refresh, register, state, weekOf } from "../state";
import { track } from "../analytics";
import { deleteGoal, myGoals, saveGoal, saveProfile, updateCrew, words, type Goal, type PlanRef } from "../supa";
import { $, $$, addDays, busy, DOW, esc, icon, monday, PART_LABEL, parseDay, sheet, today, toast, weekday } from "../ui";
import { personalPlan } from "./onboard";

let tab: "routine" | "goals" = "routine";
let picked = weekday(today());

export interface PlanData {
  week: { title: string; minutes: number; moves: { name: string; dose: string; swapped: string | null; part?: string | null }[] }[] | null;
  rest: boolean[];
  goals: Goal[];
}

export async function loadPlan(): Promise<PlanData> {
  const p = activePlan();
  const goals = await myGoals().catch(() => [] as Goal[]);
  if (!p) return { week: null, rest: [], goals };
  const w = await weekOf(p.plan, planWeek(p.plan));
  const h = state.health ?? blankHealth();
  const days = await Promise.all(
    w.map(async (s, wd) => {
      if (!s) return { title: "Rest day", minutes: 0, moves: [] };
      const o = p.plan.overrides?.[String(wd)];
      const moves = s.moves.map((m, i) => ({ ...m, dose: o?.[String(i)] ?? m.dose }));
      const ad = await adapt(moves, h);
      return { title: s.title, minutes: s.minutes, moves: ad.map((m) => ({ name: m.name, dose: m.dose, swapped: m.swappedFrom, part: m.part })) };
    }),
  );
  return { week: days, rest: w.map((s) => !s), goals };
}

/** Step a dose like "3 × 12", "30 s", "5 min", "7 km" up or down. */
export function stepDose(dose: string, dir: 1 | -1): string {
  const m = dose.match(/^(.*?)(\d+(?:\.\d+)?)(\s*(?:s|min|km|m)?\)?)\s*$/);
  if (!m) return dose;
  const n = parseFloat(m[2]);
  const unit = m[3].trim();
  const step = unit === "s" ? 5 : unit === "min" ? (n >= 10 ? 5 : 1) : unit === "km" ? 0.5 : 1;
  const next = Math.max(step, Math.round((n + dir * step) * 10) / 10);
  return `${m[1]}${next}${m[3]}`;
}

export function renderPlan(d: PlanData): string {
  const p = activePlan();
  const crew = currentCrew();
  const canEdit = !p || !p.shared || crew?.owner_id === state.profile!.id;
  const seg = `<div class="seg" role="group" aria-label="Section"><button data-tab="routine" aria-pressed="${tab === "routine"}">Routine</button><button data-tab="goals" aria-pressed="${tab === "goals"}">Goals</button></div>`;
  let body = "";
  if (tab === "routine") {
    if (!p || !d.week) {
      body = `<div class="card empty"><h2 class="display" style="font-size:22px">No plan yet</h2><p class="muted small">Pick a ready-made plan. Every move is fitted to your health profile.</p><button class="btn" id="new-plan">Choose a plan</button></div>`;
    } else {
      const mon = monday(today());
      const day = d.week[picked];
      body = `
        <div class="card teal" style="display:flex;align-items:center;gap:12px;padding:14px 16px">
          <div class="grow"><div class="display" style="font-size:21px">${esc(p.plan.name)}</div><div class="small" style="color:var(--on-teal);margin-top:2px">Week ${planWeek(p.plan)} of ${p.plan.weeks} · ${d.rest.filter((r) => !r).length} workouts a week</div></div>
          ${canEdit ? `<button class="pill-btn sun" id="new-plan" style="height:36px">Change</button>` : ""}
        </div>
        <div class="days">${DOW.map((n, i) => {
          const date = parseDay(addDays(mon, i)).getDate();
          return `<button data-day="${i}" aria-pressed="${i === picked}"><small>${n}</small><b>${date}</b><i class="${d.rest[i] ? "rest" : ""}"></i></button>`;
        }).join("")}</div>
        <div class="card">
          <div class="split"><h2 class="h2" style="font-size:17px">${esc(day.title)}</h2><span class="small muted">${day.minutes ? `${day.minutes} min` : "Recover"}</span></div>
          <div style="display:flex;flex-direction:column;margin-top:6px">
            ${day.moves.length
              ? day.moves
                  .map(
                    (m, i) => `${m.part && m.part !== day.moves[i - 1]?.part ? `<div class="part-label">${PART_LABEL[m.part] ?? ""}</div>` : ""}<div class="row" style="min-height:52px">
                      <span class="grow" style="display:flex;flex-direction:column;gap:2px"><span style="font-size:15px;font-weight:600">${esc(m.name)}</span>${m.swapped ? `<span class="swap-tag">For you, in place of ${esc(m.swapped)}</span>` : ""}</span>
                      ${canEdit ? `<span class="stepper"><button data-dose="${i}" data-dir="-1" aria-label="Less">−</button><span>${esc(m.dose)}</span><button data-dose="${i}" data-dir="1" aria-label="More">+</button></span>` : `<span class="small" style="font-weight:700">${esc(m.dose)}</span>`}
                    </div>`,
                  )
                  .join("")
              : `<p class="muted small" style="padding:8px 0">A gentle walk or stretch still counts.</p>`}
          </div>
        </div>
        ${p.shared ? `<p class="fine" style="margin:0 6px">Shared with ${esc(crew?.name ?? "your crew")}. Moves that don't suit your health are swapped just for you.${canEdit ? "" : " Only the crew owner can change the plan."}</p>` : ""}`;
    }
  } else {
    body = `${d.goals
      .map((g) => {
        const pct = g.target ? Math.min(g.current / g.target, 1) : 0;
        const tagCls = g.visibility === "private" ? "private" : "shared";
        return `<button class="card" data-goal="${g.id}" style="text-align:left;width:100%">
          <div style="display:flex;align-items:center;gap:8px"><span class="grow" style="font-size:15px;font-weight:700">${esc(g.title)}</span><span class="tag ${tagCls}">${g.visibility === "private" ? "Private" : "Shared"}</span></div>
          ${g.target ? `<div class="bar" style="margin-top:10px"><i style="width:${(pct * 100).toFixed(0)}%;background:${g.kind === "weight" ? "#e0a92e" : "var(--teal)"}"></i></div>` : ""}
          <div class="split small muted" style="margin-top:8px"><span>${g.target ? `${g.current} of ${g.target} ${esc(g.unit ?? "")}` : "Tap to set a target"}</span><span>${g.due ? `by ${esc(g.due)}` : ""}</span></div>
        </button>`;
      })
      .join("")}
      <button class="btn" id="new-goal">+ New goal</button>
      <p class="fine" style="margin:0 6px">Your crew sees goals marked Shared. Weight goals stay private.</p>`;
  }
  const share = p && !p.shared && crew && crew.owner_id === state.profile!.id ? `<button class="card mint" id="share-plan" style="text-align:left;width:100%"><b>Share this plan with ${esc(crew.name)}</b><br><span class="small muted">Everyone trains on the same days</span></button>` : "";
  return `
    <div class="topbar"><h1 class="h1 grow">Plan</h1>${p?.shared ? `<span class="tag shared">Shared with ${esc(crew?.name ?? "crew")}</span>` : ""}</div>
    <div class="scroll">${seg}${body}${tab === "routine" ? share : ""}</div>`;
}

export function bindPlan(root: HTMLElement, d: PlanData): void {
  $$(root, "[data-tab]").forEach((b) => b.addEventListener("click", () => ((tab = b.dataset.tab as typeof tab), refresh())));
  $$(root, "[data-day]").forEach((b) => b.addEventListener("click", () => ((picked = Number(b.dataset.day)), refresh())));
  $(root, "#new-plan")?.addEventListener("click", () => open("newplan"));
  $(root, "#share-plan")?.addEventListener("click", (e) =>
    busy(e.currentTarget as HTMLButtonElement, async () => {
      const crew = currentCrew()!;
      await updateCrew(crew.id, { plan: state.profile!.plan });
      crew.plan = state.profile!.plan;
      toast(`Shared with ${crew.name}`);
      await refresh();
    }, words),
  );
  $$(root, "[data-dose]").forEach((b) =>
    b.addEventListener("click", () =>
      busy(b as HTMLButtonElement, async () => {
        const p = activePlan()!;
        const i = Number(b.dataset.dose);
        const move = d.week![picked].moves[i];
        const plan: PlanRef = structuredClone(p.plan);
        plan.overrides = plan.overrides ?? {};
        plan.overrides[String(picked)] = { ...(plan.overrides[String(picked)] ?? {}), [String(i)]: stepDose(move.dose, Number(b.dataset.dir) as 1 | -1) };
        await savePlan(plan, p.shared);
        await refresh();
      }, words),
    ),
  );
  $(root, "#new-goal")?.addEventListener("click", () => goalSheet());
  $$(root, "[data-goal]").forEach((b) => b.addEventListener("click", () => goalSheet(d.goals.find((g) => g.id === b.dataset.goal))));
}

async function savePlan(plan: PlanRef, shared: boolean): Promise<void> {
  const crew = currentCrew();
  if (shared && crew) {
    await updateCrew(crew.id, { plan });
    crew.plan = plan;
  } else {
    await saveProfile({ plan });
    track("plan_chosen");
    state.profile!.plan = plan;
  }
}

function goalSheet(g?: Goal): void {
  const goal: Goal = g ? { ...g } : { title: "", kind: "custom", target: null, current: 0, unit: null, due: null, visibility: "shared" };
  sheet(
    `<h2 class="h1" style="font-size:22px">${g ? "Your goal" : "New goal"}</h2>
     <label class="field"><span>Goal</span><input class="input" id="g-title" maxlength="80" value="${esc(goal.title)}" placeholder="Run 10 km in under an hour"></label>
     <div class="box3">
       <label class="stat"><span>Now</span><input id="g-cur" inputmode="decimal" value="${goal.current ?? 0}"></label>
       <label class="stat"><span>Target</span><input id="g-target" inputmode="decimal" value="${goal.target ?? ""}" placeholder="–"></label>
       <label class="stat"><span>Unit</span><input id="g-unit" maxlength="12" value="${esc(goal.unit ?? "")}" placeholder="km"></label>
     </div>
     <label class="field"><span>By (optional)</span><input class="input" id="g-due" type="date" value="${esc(goal.due ?? "")}"></label>
     <label class="card" style="display:flex;align-items:center;gap:12px"><span class="grow"><b>Share with my crew</b><br><span class="small muted">${goal.kind === "weight" ? "Weight goals always stay private" : "Crew mates see the title and progress"}</span></span><button class="switch" id="g-share" role="switch" aria-checked="${goal.visibility === "shared"}" ${goal.kind === "weight" ? "disabled" : ""}></button></label>
     <button class="btn" id="g-save">Save</button>
     ${g ? `<button class="btn danger" id="g-del">Delete goal</button>` : ""}`,
    (el, done) => {
      const sw = $(el, "#g-share");
      sw.addEventListener("click", () => sw.setAttribute("aria-checked", String(sw.getAttribute("aria-checked") !== "true")));
      $(el, "#g-save").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          goal.title = $<HTMLInputElement>(el, "#g-title").value.trim();
          if (!goal.title) return toast("Name your goal");
          goal.current = parseFloat($<HTMLInputElement>(el, "#g-cur").value) || 0;
          const t = parseFloat($<HTMLInputElement>(el, "#g-target").value);
          goal.target = t > 0 ? t : null;
          goal.unit = $<HTMLInputElement>(el, "#g-unit").value.trim() || null;
          goal.due = $<HTMLInputElement>(el, "#g-due").value || null;
          goal.visibility = goal.kind === "weight" || sw.getAttribute("aria-checked") !== "true" ? "private" : "shared";
          await saveGoal(goal);
          done();
          await refresh();
        }, words),
      );
      $(el, "#g-del")?.addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          await deleteGoal(g!.id!);
          done();
          await refresh();
        }, words),
      );
    },
  );
}

// ---- start a plan ----------------------------------------------------------------------
register("newplan", () => {
  let filter = "all";
  let pick = activePlan()?.plan.templateId ?? "custom";
  let list: Template[] = [];
  const tints: Record<string, string> = { run: "#fff3d6", strength: "#e3f3f0", low: "#ece8ff", mobility: "#e3f3f0" };
  const icons: Record<string, string> = {
    run: "M13 4a2 2 0 1 0 0 .1M8 21l3-6 3 2v4M6 12l3-3h4l2 4h3",
    strength: "M4 10v4M20 10v4M7 8v8M17 8v8M7 12h10",
    low: "M12 3c-2 4-2 8 0 10s2 6 0 8M9 13h6",
    mobility: "M12 3v18M8 7h8M7 12h10M8 17h8",
  };
  return {
    async render() {
      list = await templates();
      const crew = currentCrew();
      const shown = list.filter((t) => filter === "all" || t.category === filter);
      return `
        <div class="topbar"><button class="icon-btn back" data-close aria-label="Close">${icon.close}</button><span class="grow"></span>${crew ? `<span class="small" style="font-weight:600;color:var(--muted)">For ${esc(crew.name)}</span>` : ""}</div>
        <div class="scroll">
          <h1 class="h1 big" style="margin:0 4px">Start a plan</h1>
          <p class="muted small" style="margin:0 4px">Every move is fitted to each person's health profile.</p>
          <div class="chips">${[["all", "All"], ["run", "Running"], ["strength", "Strength"], ["low", "Low impact"], ["mobility", "Mobility"]].map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${filter === k}">${l}</button>`).join("")}</div>
          ${filter === "all" ? `<button class="plan-opt" data-t="custom" aria-checked="${pick === "custom"}" style="border-width:2px">
                <span style="width:52px;height:52px;flex-shrink:0;border-radius:16px;background:var(--sun-soft);display:grid;place-items:center">${icon.target}</span>
                <span class="grow"><span style="display:block;font-size:16px;font-weight:800">Your personal plan</span><span class="small muted" style="display:block;margin-top:3px">Built from your goals: ${state.health?.daysPerWeek ?? 3} days a week, ${state.health?.minutes ?? 30} min, warm-up to cool-down</span></span>
                <span class="tag shared" style="font-size:11px">For you</span></button>` : ""}
          ${shown
            .map(
              (t) => `<button class="plan-opt" data-t="${t.id}" aria-checked="${pick === t.id}" style="border-width:2px">
                <span style="width:52px;height:52px;flex-shrink:0;border-radius:16px;background:${tints[t.category]};display:grid;place-items:center"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#16302e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[t.category]}"/></svg></span>
                <span class="grow"><span style="display:block;font-size:16px;font-weight:800">${esc(t.name)}</span><span class="small muted" style="display:block;margin-top:3px">${esc(t.summary)}</span></span>
                <span class="tag private" style="font-size:11px">${esc(t.level)}</span></button>`,
            )
            .join("")}
          <button class="btn" id="go" style="margin-top:6px">Start ${esc(pick === "custom" ? "your personal plan" : list.find((t) => t.id === pick)?.name ?? "")}</button>
        </div>`;
    },
    bind(r) {
      $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
      $$(r, "[data-f]").forEach((b) => b.addEventListener("click", () => ((filter = b.dataset.f!), refresh())));
      $$(r, "[data-t]").forEach((b) => b.addEventListener("click", () => ((pick = b.dataset.t!), refresh())));
      $(r, "#go").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          const d = today();
          const start = weekday(d) >= 4 ? addDays(monday(d), 7) : monday(d);
          let plan: PlanRef;
          if (pick === "custom") plan = await personalPlan(state.health ?? blankHealth());
          else {
            const t = list.find((x) => x.id === pick)!;
            plan = { templateId: t.id, name: t.name, startDate: start, weeks: t.weeks };
          }
          const crew = currentCrew();
          if (crew && crew.owner_id === state.profile!.id) {
            await updateCrew(crew.id, { plan });
            crew.plan = plan;
          }
          await saveProfile({ plan });
          track("plan_chosen");
          state.profile!.plan = plan;
          close();
          toast(`${plan.name} starts ${plan.startDate === monday(d) ? "this week" : "next Monday"}`);
        }, words),
      );
    },
  };
});
