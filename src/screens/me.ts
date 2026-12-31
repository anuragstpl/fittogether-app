// Your progress, profile & privacy, and FitTogether Pro.
import { isPermissionGranted, requestPermission, Schedule, sendNotification, cancel } from "@tauri-apps/plugin-notification";
import { PRO_PLANS, PRO_PRODUCT, IOS_PRO_IDS, FREE_LIMITS, PRO_ON_SALE } from "../config";
import { streak, totals, weeklyMinutes, type DayLog } from "../core";
import { kit, onMobile, platform, shareText } from "../native";
import { setUsageStats, usageStatsOn } from "../analytics";
import { close, isPro, open, refresh, register, root, state } from "../state";
import { deleteAccount, exportMyData, myGoals, myLogs, saveProfile, saveSettings, sb, setPassword, signOut, weights, words, type Log } from "../supa";
import { trackSheet } from "./log";
import { scheduleTips } from "../tips";
import { tracked, isShared, metricLabel } from "../metrics";
import { $, $$, addDays, avatar, busy, confirmSheet, esc, icon, monday, sheet, shortDate, today, toast } from "../ui";

const toDayLog = (l: Log): DayLog => ({
  day: l.day,
  workoutMinutes: l.workout_minutes,
  workoutDone: l.workout_done,
  workoutName: l.workout_name,
  steps: l.steps,
  waterMl: l.water_ml,
  mealsLogged: Object.values(l.meals ?? {}).filter(Boolean).length,
  restDay: l.rest_day,
});

// ---- progress --------------------------------------------------------------------------
register("progress", () => {
  let range: "week" | "month" | "q" = "week";
  return {
    async render() {
      const d = today();
      const historyDays = isPro() ? 3650 : FREE_LIMITS.historyDays;
      const from = addDays(d, -Math.min(historyDays, 91));
      const [logs, ws, goals] = await Promise.all([myLogs(from, d), weights(addDays(d, -Math.min(historyDays, 180))).catch(() => []), myGoals().catch(() => [])]);
      const dl = logs.map(toDayLog);
      const mon = monday(d);
      let bars: { label: string; v: number }[];
      let goal: number;
      let goalLabel: string;
      let t;
      if (range === "week") {
        bars = ["M", "T", "W", "T", "F", "S", "S"].map((label, i) => ({ label, v: dl.find((l) => l.day === addDays(mon, i))?.workoutMinutes ?? 0 }));
        goal = 30;
        goalLabel = "30 min a day";
        t = await totals(dl, mon, addDays(mon, 6));
      } else {
        const weeks = range === "month" ? 4 : 12;
        const mins = await weeklyMinutes(dl, mon, weeks);
        bars = mins.map((v, i) => ({ label: range === "month" ? `W${i + 1}` : i % 4 === 0 ? shortDate(addDays(mon, -7 * (weeks - 1 - i))).split(" ")[1] ?? "" : "", v }));
        goal = 150;
        goalLabel = "150 min a week";
        t = await totals(dl, addDays(mon, -7 * (weeks - 1)), addDays(mon, 6));
      }
      const st = await streak(dl, d);
      const max = Math.max(goal * 1.6, ...bars.map((b) => b.v), 1);
      const units = state.profile?.units ?? "metric";
      const w0 = ws[0];
      const w1 = ws[ws.length - 1];
      const fmtW = (kg: number) => (units === "metric" ? `${Math.round(kg * 10) / 10} kg` : `${Math.round(kg * 2.20462)} lb`);
      return `
        <div class="topbar"><button class="icon-btn back" data-close aria-label="Back">${icon.back}</button><h1 class="h1 grow" style="font-size:26px">Your progress</h1></div>
        <div class="scroll">
          <div class="seg" role="group" aria-label="Range">${[["week", "Week"], ["month", "Month"], ["q", "3 months"]].map(([k, l]) => `<button data-r="${k}" aria-pressed="${range === k}">${l}</button>`).join("")}</div>
          <div class="box3">
            <div class="stat" style="background:var(--teal);border-color:var(--teal);color:#fff"><span style="color:var(--on-teal)">Workouts</span><b class="display" style="font-size:28px">${t.workouts}</b></div>
            <div class="stat"><span>Active min</span><b class="display" style="font-size:28px">${t.minutes}</b></div>
            <div class="stat" style="background:var(--sun-soft);border-color:var(--sun-soft)"><span>Streak</span><b class="display" style="font-size:28px">${st}<span style="font-family:Inter Variable,Inter;font-size:14px"> day${st === 1 ? "" : "s"}</span></b></div>
          </div>
          <section class="card">
            <div class="split"><h2 class="h2">Active minutes</h2><span class="tiny muted">goal line: ${goalLabel}</span></div>
            <div class="chart" role="img" aria-label="Active minutes, against a goal of ${goalLabel}">
              <span class="goal-line" style="bottom:${((goal / max) * 136).toFixed(0)}px;min-height:0;flex:none"></span>
              ${bars.map((b) => `<span style="height:${Math.max(b.v ? 6 : 3, Math.round((b.v / max) * 136))}px;background:${b.v >= goal ? "var(--teal)" : b.v ? "#8fd0c8" : "var(--chip)"}"></span>`).join("")}
            </div>
            <div class="chart-labels">${bars.map((b) => `<span>${esc(b.label)}</span>`).join("")}</div>
          </section>
          ${goals.filter((g) => g.target).length ? `<section class="card"><h2 class="h2" style="margin-bottom:6px">Goals</h2>${goals.filter((g) => g.target).map((g) => `<div style="padding:8px 0"><div class="split small"><b>${esc(g.title)}</b><span class="muted">${g.current}/${g.target} ${esc(g.unit ?? "")}</span></div><div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, (g.current / g.target!) * 100).toFixed(0)}%"></i></div></div>`).join("")}</section>` : ""}
          ${w0 && w1 ? `<div class="card" style="display:flex;align-items:center;gap:12px;background:var(--sand);border-color:var(--sand)">${icon.lock}<span class="grow"><b>Weight</b> ${fmtW(w0.weight_kg)} → ${fmtW(w1.weight_kg)}</span><span class="tiny muted">only you</span></div>` : ""}
          ${isPro() ? "" : `<button class="card sun" id="pro" style="display:flex;align-items:center;gap:12px;text-align:left;width:100%"><span class="tag pro">PRO</span><span class="grow small" style="font-weight:600">Free accounts keep ${FREE_LIMITS.historyDays} days of history. Pro keeps everything.</span>${icon.next}</button>`}
        </div>`;
    },
    bind(r) {
      $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
      $$(r, "[data-r]").forEach((b) => b.addEventListener("click", () => ((range = b.dataset.r as typeof range), refresh())));
      $(r, "#pro")?.addEventListener("click", () => open("pro"));
    },
  };
});

// ---- profile & privacy -----------------------------------------------------------------
const REMINDER_ID = 4101;

async function scheduleReminder(time: string | null): Promise<void> {
  if (!onMobile) return;
  await cancel([REMINDER_ID]).catch(() => {});
  if (!time) return;
  let ok = await isPermissionGranted();
  if (!ok) ok = (await requestPermission()) === "granted";
  if (!ok) throw new Error("Allow notifications for FitTogether in your phone's settings");
  const [hour, minute] = time.split(":").map(Number);
  sendNotification({ id: REMINDER_ID, title: "FitTogether", body: "Time to move. Your crew is counting on you!", schedule: Schedule.interval({ hour, minute }, true) });
}

register("profile", () => ({
  async render() {
    const p = state.profile!;
    const u = (await sb.auth.getUser()).data.user;
    const h = state.health;
    const healthLine = h ? [h.conditions.length ? `${h.conditions.length} condition${h.conditions.length > 1 ? "s" : ""}` : "no conditions", (h.diets?.length ?? 0) || h.diet !== "everything" ? `${Math.max(h.diets?.length ?? 0, 1)} food choice${(h.diets?.length ?? 0) > 1 ? "s" : ""}` : "", h.allergies.length || h.allergiesOther ? "allergies" : ""].filter(Boolean).join(" · ") : "Not set up";
    const tr = tracked(state.settings.log, h);
    const shared = tr.filter((k) => isShared(state.settings.log, k)).map((k) => metricLabel(k, state.settings.log));
    const tips = state.settings.tips;
    const navRow = (id: string, title: string, sub = "") =>
      `<button class="row" id="${id}" style="min-height:${sub ? 56 : 52}px"><span class="grow"><span class="row-title" style="font-weight:600">${title}</span>${sub ? `<span class="row-sub" style="display:block">${esc(sub)}</span>` : ""}</span>${icon.next}</button>`;
    return `
      <div class="topbar"><button class="icon-btn back" data-close aria-label="Back">${icon.back}</button></div>
      <div class="scroll">
        <div style="display:flex;align-items:center;gap:14px;margin-top:-6px">
          ${avatar(p.display_name, p.color, "lg")}
          <div class="grow"><h1 class="h1" style="font-size:24px">${esc(p.display_name)}</h1><div class="small muted">@${esc(p.username ?? "")}${PRO_ON_SALE ? ` · ${isPro() ? "Pro" : "Free plan"}` : ""}</div></div>
          ${isPro() ? "" : `<button class="pill-btn sun" id="pro">Go Pro</button>`}
        </div>
        <section class="card list">
          <div class="section-label" style="padding:10px 0 2px">What your crews see</div>
          <div class="row"><span class="grow"><span class="row-title" style="font-weight:600">Workout progress</span><span class="row-sub" style="display:block">Your rings and when you finish a workout</span></span><button class="switch" role="switch" data-share="share_progress" aria-checked="${p.share_progress}" aria-label="Share workout progress"></button></div>
          ${navRow("log-share", "From your daily log", shared.length ? shared.join(", ") : "Nothing shared")}
          <div class="row"><span class="grow" style="font-size:15px;font-weight:600">Health details</span><span class="small muted" style="display:inline-flex;gap:5px;align-items:center;font-weight:700">${icon.lock}Never shared</span></div>
        </section>
        <section class="card list">
          <div class="section-label" style="padding:10px 0 2px">Your plan</div>
          ${navRow("about", "About you", h?.weightKg ? "Body, activity and target" : "Add your details")}
          ${navRow("health", "Food & health", healthLine)}
          ${navRow("goals", "Goals & workouts", h?.goals?.length ? `${h.goals.length} goal${h.goals.length > 1 ? "s" : ""} · ${h.daysPerWeek ?? 3} a week · ${h.minutes ?? 30} min` : "Pick your goals")}
          ${navRow("calories", "Calorie plan")}
          ${navRow("track", "Daily log", `Tracking ${tr.length} thing${tr.length === 1 ? "" : "s"}`)}
        </section>
        <section class="card list">
          <div class="section-label" style="padding:10px 0 2px">Health tips</div>
          <div class="row"><span class="grow"><span class="row-title" style="font-weight:600">Daily tip notification</span></span>${tips.notify ? `<input type="time" id="tip-time" value="${esc(tips.time ?? "09:00")}" style="border:0;background:none;font-size:15px;color:var(--muted)">` : ""}<button class="switch" role="switch" id="tip-notify" aria-checked="${!!tips.notify}" aria-label="Daily tip notification"></button></div>
          <div class="row"><span class="grow"><span class="row-title" style="font-weight:600">Tips now and then in the app</span></span><button class="switch" role="switch" id="tip-pop" aria-checked="${tips.popups !== false}" aria-label="Occasional tip pop-ups"></button></div>
          <p class="fine" style="padding:2px 0 10px;margin:0">The lightbulb on Today always shows today's tip.</p>
        </section>
        <section class="card list">
          ${navRow("resources", "Recommended resources", "Products we recommend")}
        </section>
        <section class="card list">
          <button class="row" id="you"><span class="grow" style="font-size:15px;font-weight:600">Name, username & colour</span>${icon.next}</button>
          <button class="row" id="password"><span class="grow" style="font-size:15px;font-weight:600">Set a password</span>${icon.next}</button>
          <div class="row"><span class="grow" style="font-size:15px;font-weight:600">Workout reminder</span><input type="time" id="remind" value="${esc(p.reminder_time?.slice(0, 5) ?? "")}" style="border:0;background:none;font-size:15px;color:var(--muted)"></div>
          <button class="row" id="steps"><span class="grow" style="font-size:15px;font-weight:600">Steps from my phone</span><span class="small" style="color:var(--teal-dark);font-weight:700">${onMobile ? "Check" : "On your phone"}</span></button>
        </section>
        ${onMobile ? `<section class="card list">
          <div class="row"><span class="grow"><span class="row-title" style="font-weight:600">Share usage stats</span><span class="row-sub" style="display:block">Which screens and features get used, without your name or health details. Helps us improve FitTogether.</span></span><button class="switch" role="switch" id="usage" aria-checked="${usageStatsOn()}" aria-label="Share usage stats"></button></div>
        </section>` : ""}
        <section class="card list">
          <button class="row" id="export"><span class="grow" style="font-size:15px;font-weight:600">Download my data</span></button>
          <button class="row" id="delete"><span class="grow" style="font-size:15px;font-weight:700;color:#b23c1f">Delete my account</span></button>
        </section>
        <p class="fine" style="text-align:center">Signed in as ${esc(u?.email ?? "")}</p>
        <button class="link" id="out">Sign out</button>
      </div>`;
  },
  bind(r) {
    const p = state.profile!;
    $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
    $(r, "#pro")?.addEventListener("click", () => open("pro"));
    $(r, "#about").addEventListener("click", () => open("about", { edit: true }));
    $(r, "#health").addEventListener("click", () => open("food", { edit: true }));
    $(r, "#goals").addEventListener("click", () => open("goals", { edit: true }));
    $(r, "#calories").addEventListener("click", () => open("yourplan", { edit: true }));
    $(r, "#track").addEventListener("click", () => trackSheet(false));
    $(r, "#log-share").addEventListener("click", () => trackSheet(false));
    $(r, "#resources").addEventListener("click", () => open("resources"));
    const tipSave = async () => {
      const t = state.settings.tips;
      await scheduleTips(!!t.notify, t.time ?? "09:00");
      await saveSettings(state.settings);
    };
    $(r, "#tip-notify").addEventListener("click", (e) =>
      busy(e.currentTarget as HTMLButtonElement, async () => {
        const t = state.settings.tips;
        t.notify = !t.notify;
        t.time = t.time ?? "09:00";
        await tipSave();
        toast(t.notify ? `Daily tip at ${t.time}` : "Tip notifications off");
        await refresh();
      }, words),
    );
    r.querySelector<HTMLInputElement>("#tip-time")?.addEventListener("change", (e) =>
      busy(null, async () => {
        state.settings.tips.time = (e.target as HTMLInputElement).value || "09:00";
        await tipSave();
        toast(`Daily tip at ${state.settings.tips.time}`);
      }, words),
    );
    $(r, "#tip-pop").addEventListener("click", (e) =>
      busy(e.currentTarget as HTMLButtonElement, async () => {
        const t = state.settings.tips;
        t.popups = t.popups === false;
        await saveSettings(state.settings);
        (e.currentTarget as HTMLElement).setAttribute("aria-checked", String(t.popups));
      }, words),
    );
    $(r, "#you").addEventListener("click", () => open("you-edit"));
    $(r, "#password").addEventListener("click", () =>
      sheet(
        `<h2 class="h1" style="font-size:22px">Set a password</h2>
         <p class="small muted">Then you can sign in with your email and password, as well as with a code.</p>
         <label class="field"><span>New password</span><input class="input" id="np" type="password" autocomplete="new-password" minlength="8"></label>
         <button class="btn" id="np-save">Save password</button>`,
        (el, closeSheet) => {
          $(el, "#np-save").addEventListener("click", (e) =>
            busy(e.currentTarget as HTMLButtonElement, async () => {
              const v = $<HTMLInputElement>(el, "#np").value;
              if (v.length < 8) return toast("Passwords need at least 8 characters");
              await setPassword(v);
              closeSheet();
              toast("Password saved");
            }, words),
          );
        },
      ),
    );
    $$(r, "[data-share]").forEach((b) =>
      b.addEventListener("click", () =>
        busy(b as HTMLButtonElement, async () => {
          const k = b.dataset.share as "share_progress";
          const v = !p[k];
          await saveProfile({ [k]: v });
          p[k] = v;
          b.setAttribute("aria-checked", String(v));
        }, words),
      ),
    );
    r.querySelector("#usage")?.addEventListener("click", (e) => {
      const b = e.currentTarget as HTMLButtonElement;
      const v = b.getAttribute("aria-checked") !== "true";
      b.setAttribute("aria-checked", String(v));
      void setUsageStats(v);
      toast(v ? "Thanks, usage stats are on" : "Usage stats are off");
    });
    $<HTMLInputElement>(r, "#remind").addEventListener("change", (e) =>
      busy(null, async () => {
        const v = (e.target as HTMLInputElement).value || null;
        await scheduleReminder(v);
        await saveProfile({ reminder_time: v });
        p.reminder_time = v;
        toast(v ? `Reminder set for ${v}` : "Reminder off");
      }, words),
    );
    $(r, "#steps").addEventListener("click", () =>
      busy(null, async () => {
        if (!onMobile) return toast("Steps come from your phone in the app");
        const s = await kit<{ steps: number; available: boolean; denied?: boolean }>("steps_today");
        if (s.denied) toast("Allow physical activity for FitTogether in your phone's settings", 4000);
        else if (!s.available) toast("This phone doesn't count steps. You can type them in Log today.", 4000);
        else toast(`${s.steps.toLocaleString()} steps today`);
      }, words),
    );
    $(r, "#export").addEventListener("click", () =>
      busy(null, async () => {
        const data = await exportMyData();
        await shareText(JSON.stringify(data, null, 2), "My FitTogether data");
      }, words),
    );
    $(r, "#delete").addEventListener("click", async () => {
      const ok = await confirmSheet("Delete your account?", "This removes your account, health profile, history, goals and crew memberships for good. Crews you run pass to their longest-standing member.", "Delete my account", true);
      if (!ok) return;
      await busy(null, async () => {
        await deleteAccount();
        await root("welcome");
        toast("Your account is deleted");
      }, words);
    });
    $(r, "#out").addEventListener("click", async () => {
      await signOut();
      state.profile = null;
      await root("welcome");
    });
  },
}));

register("you-edit", () => ({
  render: () => `<div class="topbar"><button class="icon-btn back" data-close aria-label="Back">${icon.back}</button></div>
    <div class="scroll pad"><h1 class="h1 big">Your name</h1>
      <label class="field"><span>Name</span><input class="input" id="name" maxlength="40" value="${esc(state.profile!.display_name)}"></label>
      <label class="field"><span>Username</span><input class="input" id="user" maxlength="20" autocapitalize="none" value="${esc(state.profile!.username ?? "")}"></label>
      <button class="btn" id="save">Save</button></div>`,
  bind(r) {
    $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
    $(r, "#save").addEventListener("click", (e) =>
      busy(e.currentTarget as HTMLButtonElement, async () => {
        const n = $<HTMLInputElement>(r, "#name").value.trim();
        const u = $<HTMLInputElement>(r, "#user").value.trim().toLowerCase();
        if (!n) return toast("Add your name");
        if (!/^[a-z0-9._]{3,20}$/.test(u)) return toast("Usernames are 3 to 20 letters, numbers, dots or underscores");
        await saveProfile({ display_name: n, username: u });
        Object.assign(state.profile!, { display_name: n, username: u });
        close();
      }, words),
    );
  },
}));

// ---- Pro -------------------------------------------------------------------------------
interface Offer {
  id: string;
  basePlan: string;
  price: string;
  period: string;
  trial: string;
}

register("pro", () => {
  let choice: "yearly" | "monthly" = "yearly";
  let offers: Offer[] = [];
  return {
    async render() {
      if (onMobile && !offers.length) {
        offers = await kit<{ plans: Offer[] }>("billing_products", { ids: platform === "ios" ? Object.values(IOS_PRO_IDS) : [PRO_PRODUCT] })
          .then((r) => r.plans)
          .catch(() => []);
      }
      const price = (k: "yearly" | "monthly") => {
        const o = offers.find((x) => (platform === "ios" ? x.id === IOS_PRO_IDS[k] : x.basePlan === PRO_PLANS[k]));
        return o ? `${o.price} a ${k === "yearly" ? "year" : "month"}${o.trial ? " · free trial" : ""}` : "Price shown at checkout";
      };
      const row = (f: string, free: string, pro: string) => `<tr><th scope="row">${f}</th><td class="muted">${free}</td><td class="pro">${pro}</td></tr>`;
      return `
        <div style="background:var(--teal);color:#fff;border-radius:0 0 28px 28px;padding:8px 20px 20px;margin-top:calc(-1 * var(--top));padding-top:calc(8px + var(--top))">
          <div class="split" style="align-items:center"><span class="tag pro">PRO</span><button class="icon-btn" data-close aria-label="Close" style="margin-right:-10px">${icon.close}</button></div>
          <h1 class="display" style="font-size:32px;line-height:1.05;letter-spacing:-0.8px">Go further, <span style="color:var(--sun)">together</span></h1>
          <p class="small" style="color:var(--on-teal);margin-top:8px">More crews, full meal plans and your whole history.</p>
        </div>
        <div class="scroll" style="padding-top:14px">
          <table class="t"><thead><tr><th scope="col" style="width:44%"><br></th><th scope="col" style="width:24%">Free</th><th scope="col" class="pro" style="width:32%">Pro</th></tr></thead><tbody>
            ${row("Crews you run", "1", "Unlimited")}${row("People per crew", "5", "20")}${row("Meals for you", "Today", "7 days")}${row("Progress history", "30 days", "All time")}
          </tbody></table>
          ${(["yearly", "monthly"] as const)
            .map((k) => `<button class="plan-opt" role="radio" data-k="${k}" aria-checked="${choice === k}"><span class="radio"></span><span class="grow"><b style="display:block;font-size:15px">${k === "yearly" ? "Yearly" : "Monthly"}</b><span class="small muted">${esc(price(k))}</span></span>${k === "yearly" ? `<span class="tag pro" style="font-size:11px">BEST VALUE</span>` : ""}</button>`)
            .join("")}
          <div class="card mint small" style="display:flex;gap:10px;line-height:1.45;color:var(--teal-dark)">${icon.crew}<span>Pro is per person. Friends you invite join your crews for free.</span></div>
          <button class="btn" id="buy">${isPro() ? "You're on Pro" : `Continue with ${choice}`}</button>
          <div class="split tiny muted"><span>Cancel anytime in ${platform === "ios" ? "the App Store" : "Google Play"}.</span><button class="link" id="restore" style="padding:6px 0;font-size:12px">Restore</button></div>
        </div>`;
    },
    bind(r) {
      $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
      $$(r, "[data-k]").forEach((b) => b.addEventListener("click", () => ((choice = b.dataset.k as typeof choice), refresh())));
      const finish = async (receipt: unknown) => {
        const { data, error } = await sb.functions.invoke("verify-purchase", { body: { platform, receipt } });
        if (error) throw error;
        const res = data as { pro_until: string | null; pending?: boolean; problems?: string[] };
        state.profile!.pro_until = res.pro_until;
        if (res.pro_until) {
          toast("Welcome to Pro!");
          close();
        } else if (res.problems?.length) toast(res.problems[0], 4000);
        else if (res.pending) toast("Thanks! Pro turns on once the store confirms your purchase. Tap Restore in a few minutes.", 4500);
        else toast("We couldn't confirm the purchase yet. Tap Restore in a minute.");
      };
      $(r, "#buy").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          if (isPro()) return close();
          if (!onMobile) return toast("Subscribe in the FitTogether app on your phone");
          const res = await kit<{ purchases: unknown[] }>("billing_purchase", platform === "ios" ? { id: IOS_PRO_IDS[choice], account: state.profile!.id } : { id: PRO_PRODUCT, basePlan: PRO_PLANS[choice], account: state.profile!.id });
          await finish(res);
        }, (err) => (String(err).includes("cancelled") ? "Purchase cancelled" : words(err))),
      );
      $(r, "#restore").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          if (!onMobile) return toast("Restore in the app on your phone");
          const res = await kit<{ purchases: unknown[] }>("billing_restore");
          if (!res.purchases.length) return toast("No subscription found on this account");
          await finish(res);
        }, words),
      );
    },
  };
});

