// For you: meals and movement advice built from the health profile (general guidance).
import { advice, type Advice, type MealPick } from "../core";
import { call, inApp } from "../native";
import { blankHealth, isPro, open, refresh, state } from "../state";
import { $, $$, addDays, esc, icon, shortDate, sheet, today } from "../ui";

let tab: "meals" | "move" = "meals";

export async function loadForYou(): Promise<Advice> {
  return advice(state.health ?? blankHealth(), today());
}

const tints: Record<string, string> = { breakfast: "#fff3d6", lunch: "#e3f3f0", snack: "#ffe9e2", dinner: "#ece8ff" };

function mealCard(m: MealPick): string {
  return `<div class="card" style="display:flex;gap:12px;padding:12px;border-radius:18px">
    <span style="width:44px;height:44px;flex-shrink:0;border-radius:14px;background:${tints[m.slot]};display:grid;place-items:center">${icon.bowl}</span>
    <div class="grow" style="min-width:0">
      <div class="split"><span class="tiny" style="font-weight:700;color:var(--muted)">${esc(m.when)}</span><span class="tiny muted">${m.kcal} kcal</span></div>
      <div style="font-size:15px;font-weight:700;margin-top:2px">${esc(m.name)}</div>
      <div class="tiny" style="color:var(--teal-dark);margin-top:3px">${esc(m.why)}</div>
    </div></div>`;
}

export function renderForYou(a: Advice): string {
  const chips = a.plannedAround.length
    ? `<div class="chips" style="gap:6px;align-items:center"><span class="tiny" style="font-weight:600;color:var(--muted2)">Planned around</span>${a.plannedAround.map((c) => `<span class="tag ${c.kind}">${esc(c.label)}</span>`).join("")}</div>`
    : `<p class="small muted">Add health details in your profile to tailor this.</p>`;
  const meals = `
    <div class="box3">${a.targets
      .map((t, i) => `<div class="stat" style="${i === 0 ? "background:var(--teal);border-color:var(--teal);color:#fff" : ""}"><span style="${i === 0 ? "color:var(--on-teal)" : ""}">${esc(t.label)}</span><b style="font-size:15px">${esc(t.value)}</b></div>`)
      .join("")}</div>
    ${a.meals.map(mealCard).join("")}`;
  const move = a.movement
    .map(
      (g) => `<div class="card">
        <h2 class="h2" style="font-size:16px;margin-bottom:6px">${esc(g.title)}</h2>
        ${g.swaps.map((s) => `<div class="row" style="min-height:40px;font-size:14px;gap:8px"><span class="grow muted" style="text-decoration:line-through">${esc(s.from)}</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0e6b66" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg><span class="grow" style="font-weight:700;text-align:right">${esc(s.to)}</span></div>`).join("")}
        ${g.tips.map((t) => `<div style="display:flex;gap:10px;padding:5px 0;font-size:14px;line-height:1.4"><span class="dot" style="width:8px;height:8px;margin-top:6px;background:var(--teal)"></span><span>${esc(t)}</span></div>`).join("")}
      </div>`,
    )
    .join("");
  return `
    <div class="topbar"><h1 class="h1 grow">For you</h1><button class="link" id="edit" style="padding:10px 4px;text-decoration:none">Edit profile</button></div>
    <div class="scroll">
      ${chips}
      <div class="seg" role="group" aria-label="Section"><button data-tab="meals" aria-pressed="${tab === "meals"}">Meals today</button><button data-tab="move" aria-pressed="${tab === "move"}">Movement</button></div>
      ${tab === "meals" ? meals : move}
      <div class="card coral" style="display:flex;gap:10px;font-size:13px;line-height:1.45;color:#5c2516">${icon.warn}<span>${esc(a.warning)}</span></div>
      <button class="card sun" id="week" style="display:flex;align-items:center;gap:12px;text-align:left;width:100%;padding:12px 14px">${isPro() ? "" : `<span class="tag pro">PRO</span>`}<span class="grow small" style="font-weight:600;font-size:14px">Full 7-day meal plan and shopping list</span>${icon.next}</button>
      <p class="fine" style="margin:0 4px">${esc(a.disclaimer)}</p>
    </div>`;
}

export function bindForYou(root: HTMLElement): void {
  $$(root, "[data-tab]").forEach((b) => b.addEventListener("click", () => ((tab = b.dataset.tab as typeof tab), refresh())));
  $(root, "#edit").addEventListener("click", () => open("health"));
  $(root, "#week").addEventListener("click", async () => {
    if (!isPro()) return open("pro");
    const start = today();
    const week: [string, MealPick[]][] = inApp ? await call("week_meals", { profile: state.health ?? blankHealth(), start }) : [];
    const shopping = [...new Set(week.flatMap(([, ms]) => ms.map((m) => m.name)))];
    sheet(
      `<h2 class="h1" style="font-size:22px">Your week of meals</h2>
       ${week.map(([d, ms]) => `<div class="card"><b>${esc(d === start ? "Today" : shortDate(d))}</b>${ms.map((m) => `<div class="small" style="margin-top:6px"><span class="muted">${esc(m.when)}:</span> ${esc(m.name)}</div>`).join("")}</div>`).join("")}
       <h2 class="h2">Dishes to shop for</h2><div class="card small" style="line-height:1.6">${shopping.map(esc).join("<br>")}</div>
       <p class="fine">From ${esc(shortDate(start))} to ${esc(shortDate(addDays(start, 6)))}.</p>`,
      () => {},
    );
  });
}
