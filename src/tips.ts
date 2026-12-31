// "Did you know?" health tips: from the tip library (edited on the admin page), picked to
// fit the person's goals and food choices, one a day. The lightbulb on Today always opens
// one; an occasional pop-up and a daily notification can be turned off in Settings.
import { isPermissionGranted, requestPermission, Schedule, sendNotification, cancel } from "@tauri-apps/plugin-notification";
import { onMobile } from "./native";
import { open, state } from "./state";
import { healthTips, type Tip } from "./supa";
import { $, esc, icon, sheet, today } from "./ui";
import { track } from "./analytics";

/** The starting library, used until the online one loads (and if it can't). */
const BUILT_IN: Omit<Tip, "id">[] = [
  ["Eating more fiber can help stabilize your blood sugar and reduce blood sugar spikes after meals.", ["blood_sugar"], []],
  ["Sugar-free, calorie-free electrolytes can help maintain hydration during intermittent fasting.", [], ["intermittent_fasting"]],
  ["Building muscle can improve insulin sensitivity and help regulate blood sugar.", ["build_muscle", "blood_sugar"], []],
  ["Getting 7–9 hours of quality sleep can support healthy fat loss, appetite regulation and metabolism.", [], []],
  ["Walking for 10–15 minutes after eating can help reduce blood sugar spikes.", ["blood_sugar"], []],
  ["Eating enough protein helps preserve muscle while losing weight.", ["lose", "burn_fat"], []],
  ["Eating protein and fiber can help you feel fuller for longer.", ["lose"], []],
  ["Strength training can help preserve muscle during weight loss.", ["lose", "toned"], []],
  ["Dehydration can contribute to fatigue and reduced workout performance.", [], []],
  ["Daily weight fluctuations are often caused by water retention rather than fat gain.", ["lose"], []],
  ["Rest days allow your muscles to recover and rebuild.", ["build_muscle"], []],
  ["Your weekly weight trend is more meaningful than a single day's weight.", ["lose"], []],
  ["Movement throughout the day contributes to your calorie expenditure, even when you're not working out.", ["move"], []],
  ["Consistent, sustainable habits are more effective for long-term weight management than extreme short-term diets.", [], []],
].map(([body, goals, diets]) => ({ body: body as string, topics: [], goals: goals as string[], diets: diets as string[], resource_id: null, resource_category: null, resource_label: null }));

let library: Tip[] | null = null;

export async function loadTips(): Promise<Tip[]> {
  if (library) return library;
  const online = await healthTips().catch(() => [] as Tip[]);
  library = online.length ? online : BUILT_IN.map((t, i) => ({ ...t, id: `b${i}` }));
  return library;
}

/** Tips that fit the person first, then the rest; the same tip all day. */
export function ordered(tips: Tip[]): Tip[] {
  const g = new Set(state.health?.goals ?? []);
  const d = new Set<string>(state.health?.diets ?? []);
  const fits = (t: Tip) => t.goals.some((x) => g.has(x)) || t.diets.some((x) => d.has(x));
  // Diet-specific tips (fasting) only for people who follow that diet.
  const ok = tips.filter((t) => !t.diets.length || t.diets.some((x) => d.has(x)));
  return [...ok.filter(fits), ...ok.filter((t) => !fits(t))];
}

function dayNumber(): number {
  return Math.floor(new Date(today() + "T12:00:00").getTime() / 864e5);
}

export async function tipOfTheDay(offset = 0): Promise<Tip | null> {
  const list = ordered(await loadTips());
  if (!list.length) return null;
  // Lean towards the tips that fit: every other day comes from the first half.
  const n = dayNumber() + offset;
  const fitCount = Math.max(1, Math.ceil(list.length / 2));
  return n % 2 === 0 ? list[(n / 2) % fitCount] : list[n % list.length];
}

/** The small "Did you know?" pop-up, with "Another tip" and an optional recommended resource. */
export async function showTip(auto = false): Promise<void> {
  let offset = 0;
  let tip = await tipOfTheDay();
  if (!tip) return;
  track(auto ? "tip_auto" : "tip_open");
  const body = (t: Tip) => `
    <div class="tip-card">
      <div class="kicker" style="display:flex;align-items:center;gap:6px">${icon.bulb.replace('width="22" height="22"', 'width="18" height="18"')}Tip of the day</div>
      <h2 class="display" style="font-size:26px;line-height:1.1">Did you know?</h2>
      <p style="font-size:17px;line-height:1.45;margin:0">${esc(t.body)}</p>
      ${t.resource_category || t.resource_id ? `<button class="card" id="tip-res" style="display:flex;align-items:center;gap:10px;text-align:left;width:100%;padding:10px 12px">${icon.tag}<span class="grow small"><b>Recommended resource:</b> ${esc(t.resource_label || "See what we recommend")}</span>${icon.next}</button><p class="tiny muted" style="margin:-4px 2px 0">Recommended resources may include affiliate links.</p>` : ""}
    </div>
    <div style="display:flex;gap:10px"><button class="btn outline" id="tip-more" style="flex:1">Another tip</button><button class="btn" id="tip-ok" style="flex:1">Got it</button></div>
    <p class="fine" style="text-align:center">General health information, not medical advice.</p>`;
  sheet(`<div id="tip-body">${body(tip)}</div>`, (el, done) => {
    const bind = () => {
      $(el, "#tip-ok").addEventListener("click", done);
      $(el, "#tip-more").addEventListener("click", async () => {
        offset += 1;
        tip = (await tipOfTheDay(offset)) ?? tip;
        $(el, "#tip-body").innerHTML = body(tip!);
        bind();
      });
      el.querySelector("#tip-res")?.addEventListener("click", () => {
        done();
        void open("resources", { category: tip!.resource_category, id: tip!.resource_id });
      });
    };
    bind();
  });
}

/** Now and then (at most every 3 days, never on the first day), unless turned off. */
export function maybeAutoTip(): void {
  if (state.settings.tips.popups === false) return;
  const key = `ft-tip-auto-${state.profile?.id ?? ""}`;
  const first = `ft-first-day-${state.profile?.id ?? ""}`;
  const t = today();
  if (!localStorage.getItem(first)) {
    localStorage.setItem(first, t);
    return;
  }
  if (localStorage.getItem(first) === t) return;
  const last = localStorage.getItem(key);
  if (last && (new Date(t).getTime() - new Date(last).getTime()) / 864e5 < 3) return;
  localStorage.setItem(key, t);
  window.setTimeout(() => void showTip(true), 1800);
}

const TIP_ID = 4102;

/** The daily tip notification at the chosen time (or none). */
export async function scheduleTips(on: boolean, time: string): Promise<void> {
  if (!onMobile) return;
  await cancel([TIP_ID]).catch(() => {});
  if (!on) return;
  let ok = await isPermissionGranted();
  if (!ok) ok = (await requestPermission()) === "granted";
  if (!ok) throw new Error("Allow notifications for FitTogether in your phone's settings");
  const [hour, minute] = time.split(":").map(Number);
  sendNotification({ id: TIP_ID, title: "Did you know?", body: "Your health tip of the day is ready in FitTogether.", schedule: Schedule.interval({ hour, minute }, true) });
}
