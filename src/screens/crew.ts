// Crew: progress together, invites (username, email, code), joining, starting a crew.
import { JOIN_PAGE } from "../config";
import { shareText } from "../native";
import { close, currentCrew, isPro, open, refresh, register, root, state } from "../state";
import {
  cheer,
  createCrew,
  crewFeed,
  crewLogs,
  crewGoalTotal,
  crewInvites,
  crewPreview,
  crewToday,
  crewWeek,
  inviteEmail,
  invitesForMe,
  inviteUser,
  joinByCode,
  respondInvite,
  searchUsers,
  updateCrew,
  words,
  type Crew,
  type CrewLog,
  type Invite,
  type MemberDay,
} from "../supa";
import { $, $$, avatar, busy, esc, icon, monday, sheet, shortDate, today, toast } from "../ui";
import { loadAll } from "../flow";

export interface CrewData {
  crew: Crew | null;
  today: MemberDay[];
  week: Map<string, number[]>;
  total: number;
  feed: Awaited<ReturnType<typeof crewFeed>>;
  logs: CrewLog[];
}

let view: "today" | "week" = "today";

export async function loadCrew(): Promise<CrewData> {
  const crew = currentCrew();
  if (!crew) return { crew: null, today: [], week: new Map(), total: 0, feed: [], logs: [] };
  const d = today();
  const [members, week, totals, feed, logs] = await Promise.all([
    crewToday(crew.id, d),
    crewWeek(crew.id, monday(d)),
    crew.goal_target ? crewGoalTotal(crew.id) : Promise.resolve([]),
    crewFeed(crew.id).catch(() => []),
    crewLogs(crew.id, d).catch(() => [] as CrewLog[]),
  ]);
  const w = new Map<string, number[]>();
  for (const row of week.sort((a, b) => a.day.localeCompare(b.day))) {
    w.set(row.user_id, [...(w.get(row.user_id) ?? []), row.state]);
  }
  return { crew, today: members, week: w, total: totals.reduce((a, t) => a + Number(t.total), 0), feed, logs };
}

/** What a crew mate shared from their submitted daily log, as short chips. */
export function logChips(m: Record<string, unknown>): string[] {
  const imperial = (state.profile?.units ?? "imperial") === "imperial";
  const n = (v: unknown) => Number(v).toLocaleString("en-US");
  const out: string[] = [];
  if (m.workout_done) out.push(`Workout done${m.workout_name ? `: ${m.workout_name}` : ""}`);
  if (m.rest_day) out.push("Rest day");
  if (m.steps) out.push(`${n(m.steps)} steps`);
  if (m.walked_km) out.push(imperial ? `${Math.round(Number(m.walked_km) * 0.621371 * 10) / 10} mi walked` : `${Number(m.walked_km)} km walked`);
  if (m.calories_in) out.push(`${n(m.calories_in)} cal eaten`);
  if (m.calories_burned) out.push(`${n(m.calories_burned)} cal burned`);
  if (m.protein_g || m.carbs_g || m.fat_g) out.push(`P ${n(m.protein_g ?? 0)} g · C ${n(m.carbs_g ?? 0)} g · F ${n(m.fat_g ?? 0)} g`);
  const meals = m.meals as Record<string, { done?: boolean; kcal?: number }> | undefined;
  if (meals) {
    const names: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", snack: "Snacks", dinner: "Dinner" };
    const eaten = Object.entries(meals).filter(([, v]) => v?.done).map(([k, v]) => `${names[k] ?? k}${v.kcal ? ` ${n(v.kcal)}` : ""}`);
    if (eaten.length) out.push(`Ate: ${eaten.join(", ")}`);
  }
  if (m.energy) out.push(`Energy: ${({ low: "low", ok: "okay", good: "good", great: "great" } as Record<string, string>)[String(m.energy)] ?? m.energy}`);
  if (m.weight_kg) out.push(imperial ? `${Math.round(Number(m.weight_kg) * 2.20462)} lb` : `${Number(m.weight_kg)} kg`);
  if (m.sleep_hours) out.push(`${Number(m.sleep_hours)} h sleep`);
  if (m.fasted_hours) out.push(`${Number(m.fasted_hours)} h fasted`);
  if (m.water_ml) out.push(`${Number(m.water_ml) / 1000} L water`);
  for (const [k, v] of Object.entries((m.custom as Record<string, unknown>) ?? {})) {
    if (v === null || v === undefined || v === "") continue;
    out.push(`${k}: ${v === true ? "✓" : v === false ? "–" : v}`);
  }
  return out;
}

function crewLogsCard(c: CrewData): string {
  if (!c.logs.length) return "";
  const me = state.profile!.id;
  const rows = c.logs
    .map((l) => {
      const m = l.metrics ?? {};
      const chips = logChips(m);
      const words2 = [m.accomplishment ? `<p class="small" style="margin:6px 0 0;line-height:1.4">🏅 ${esc(m.accomplishment)}</p>` : "", m.notes ? `<p class="small muted" style="margin:4px 0 0;line-height:1.4">${esc(m.notes)}</p>` : ""].join("");
      return `<div class="row" style="align-items:flex-start;padding:10px 0;min-height:0">
        ${avatar(l.name, l.color)}
        <div class="grow"><div class="row-title">${l.user_id === me ? "You" : esc(l.name)}</div>
          ${l.submitted ? (chips.length || words2 ? `<div class="crew-log">${chips.map((x) => `<span>${esc(x)}</span>`).join("")}</div>${words2}` : `<div class="row-sub">Submitted, keeps the details private</div>`) : `<div class="row-sub">Hasn't submitted today's log yet</div>`}
          ${l.user_id === me && l.submitted ? `<div class="tiny muted" style="margin-top:4px">This is what your crew sees.</div>` : ""}
        </div></div>`;
    })
    .join("");
  return `<h2 class="h2" style="margin:4px 4px 0">Daily logs</h2><div class="card list">${rows}</div>`;
}

export function renderCrew(c: CrewData): string {
  if (!c.crew) {
    return `
      <div class="topbar"><h1 class="h1 grow">Crew</h1></div>
      <div class="scroll">
        <div class="card empty">
          <svg width="120" height="64" viewBox="0 0 120 64" aria-hidden="true"><circle cx="30" cy="32" r="22" fill="#ff8a66"/><circle cx="60" cy="32" r="22" fill="#ffd166"/><circle cx="90" cy="32" r="22" fill="#8fe3c6"/></svg>
          <h2 class="display" style="font-size:22px">Better together</h2>
          <p class="muted small" style="line-height:1.5">Start a crew, share a plan and see each other's progress every day. Health details always stay private.</p>
          <button class="btn" id="new-crew">Start a crew</button>
          <button class="btn outline" id="join">Join with a code${state.pendingInvites ? ` · ${state.pendingInvites} invite${state.pendingInvites > 1 ? "s" : ""}` : ""}</button>
        </div>
      </div>`;
  }
  const crew = c.crew;
  const me = state.profile!.id;
  const doneOrder = [...c.today].sort((a, b) => Number(!!b.workout_done) - Number(!!a.workout_done));
  const unit = crew.goal_unit === "km" ? "km" : crew.goal_unit === "minutes" ? "min" : "workouts";
  const pct = crew.goal_target ? Math.min(c.total / crew.goal_target, 1) : 0;
  const rows = doneOrder
    .map((m) => {
      const isMe = m.user_id === me;
      const status = !m.shares
        ? "Keeps progress private"
        : m.workout_done
          ? `${m.workout_name ?? "Workout"}${m.workout_minutes ? ` · ${m.workout_minutes} min` : ""}`
          : m.rest_day
            ? "Rest day"
            : m.workout_minutes
              ? `${m.workout_name ?? "Workout"} · in progress`
              : "Not started yet";
      const label = !m.shares ? "" : m.workout_done ? "Done" : m.rest_day ? "Rest" : m.workout_minutes ? `${Math.min(99, Math.round(((m.workout_minutes ?? 0) / 35) * 100))}%` : "";
      const squares = (c.week.get(m.user_id) ?? []).map((s) => `<i class="s${s}"></i>`).join("");
      return `<div class="row" style="min-height:62px">
        ${avatar(m.name, m.color)}
        <div class="grow"><div class="row-title">${isMe ? "You" : esc(m.name)}${m.role === "owner" ? ` <span class="tag private" style="padding:2px 6px;font-size:10px">owner</span>` : ""}</div>
          ${view === "today" ? `<div class="row-sub">${esc(status)}</div>` : `<div class="squares">${squares}</div>`}</div>
        ${view === "today" ? `<span style="font-size:14px;font-weight:800;color:${label === "Done" ? "var(--teal-dark)" : "var(--muted)"}">${label}</span>` : `<span class="small muted" style="font-weight:700">${(c.week.get(m.user_id) ?? []).filter((s) => s === 2).length}/7</span>`}
        ${isMe ? `<span style="width:44px"></span>` : `<button class="icon-btn" data-cheer="${m.user_id}" aria-pressed="${m.cheered_by_me}" aria-label="Cheer ${esc(m.name)}" style="background:${m.cheered_by_me ? "var(--coral-soft)" : "var(--sand)"};color:${m.cheered_by_me ? "#d1502f" : "var(--muted)"}">${icon.heart(m.cheered_by_me)}</button>`}
      </div>`;
    })
    .join("");
  const latest = c.feed.find((f) => f.user_id !== me) ?? c.feed[0];
  return `
    <div class="topbar">
      <div class="grow">
        <button id="switch" style="display:inline-flex;align-items:center;gap:6px;padding:0;border:0;background:none" class="h1">${esc(crew.name)}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
        <div class="small muted">${c.today.length} member${c.today.length === 1 ? "" : "s"}${crew.plan ? ` · ${esc(crew.plan.name)}` : ""}</div>
      </div>
      <button class="pill-btn" id="invite">${icon.plus}Invite</button>
    </div>
    <div class="scroll">
      ${
        crew.goal_target
          ? `<button class="card teal" id="goal" style="text-align:left;width:100%">
              <div class="small" style="color:var(--on-teal);font-weight:600">Crew goal · ${esc(crew.goal_title ?? "")}${crew.goal_end ? ` by ${esc(shortDate(crew.goal_end))}` : ""}</div>
              <div style="display:flex;align-items:baseline;gap:6px;margin-top:4px"><span class="display" style="font-size:40px;letter-spacing:-1px">${Math.round(c.total)}</span><span style="color:var(--on-teal)">of ${crew.goal_target} ${unit}</span><span style="flex:1"></span><span class="small" style="color:var(--sun);font-weight:700">${Math.round(pct * 100)}%</span></div>
              <div style="height:12px;border-radius:6px;background:var(--teal-2);margin-top:10px;overflow:hidden"><div style="height:100%;width:${(pct * 100).toFixed(1)}%;background:var(--sun);border-radius:6px"></div></div>
            </button>`
          : crew.owner_id === me
            ? `<button class="card mint" id="goal" style="display:flex;align-items:center;gap:12px;text-align:left;width:100%"><span class="grow"><b>Set a crew goal</b><br><span class="small muted">Like "run 500 km together by March"</span></span>${icon.next}</button>`
            : ""
      }
      <div class="seg" role="group" aria-label="View"><button data-view="today" aria-pressed="${view === "today"}">Today</button><button data-view="week" aria-pressed="${view === "week"}">This week</button></div>
      <div class="card list">${rows}</div>
      ${view === "today" ? crewLogsCard(c) : ""}
      ${latest ? `<div class="card coral" style="display:flex;align-items:center;gap:12px;padding:12px 14px">${avatar(latest.name, latest.color)}<span class="grow small" style="font-size:14px;line-height:1.35"><b>${latest.user_id === me ? "You" : esc(latest.name.split(" ")[0])}</b> finished ${esc(latest.workout_name ?? "a workout")}${Number(latest.distance_km) > 0 ? `, ${Number(latest.distance_km)} km` : ""}</span><span class="small" style="font-weight:700;color:var(--coral-ink);display:inline-flex;align-items:center;gap:4px">${icon.heart(true)}${latest.cheers}</span></div>` : ""}
    </div>`;
}

export function bindCrew(root: HTMLElement, c: CrewData): void {
  $(root, "#new-crew")?.addEventListener("click", () => open("newcrew"));
  $(root, "#join")?.addEventListener("click", () => open("join"));
  $(root, "#invite")?.addEventListener("click", () => open("invite"));
  $(root, "#goal")?.addEventListener("click", () => {
    if (c.crew && c.crew.owner_id === state.profile!.id) crewGoalSheet(c.crew);
  });
  $$(root, "[data-view]").forEach((b) =>
    b.addEventListener("click", () => {
      view = b.dataset.view as "today" | "week";
      void refresh();
    }),
  );
  $$(root, "[data-cheer]").forEach((b) =>
    b.addEventListener("click", () =>
      busy(b as HTMLButtonElement, async () => {
        const on = b.getAttribute("aria-pressed") !== "true";
        await cheer(c.crew!.id, b.dataset.cheer!, today(), on);
        await refresh();
      }, words),
    ),
  );
  $(root, "#switch")?.addEventListener("click", () => {
    sheet(
      `<h2 class="h1" style="font-size:22px">Your crews</h2>
       <div class="card list">${state.crews.map((x) => `<button class="row" data-crew="${x.id}"><span class="grow row-title">${esc(x.name)}</span>${x.id === c.crew?.id ? icon.check : ""}</button>`).join("")}</div>
       <button class="btn outline" id="sw-new">Start another crew${isPro() ? "" : " (Pro)"}</button>
       <button class="btn outline" id="sw-join">Join with a code</button>`,
      (el, done) => {
        $$(el, "[data-crew]").forEach((b) =>
          b.addEventListener("click", () => {
            state.crewId = b.dataset.crew!;
            done();
            void refresh();
          }),
        );
        $(el, "#sw-new").addEventListener("click", () => (done(), open(isPro() ? "newcrew" : "pro")));
        $(el, "#sw-join").addEventListener("click", () => (done(), open("join")));
      },
    );
  });
}

function crewGoalSheet(crew: Crew): void {
  sheet(
    `<h2 class="h1" style="font-size:22px">Crew goal</h2>
     <label class="field"><span>Goal</span><input class="input" id="g-title" maxlength="60" value="${esc(crew.goal_title ?? "Run 500 km together")}"></label>
     <div class="box3" style="grid-template-columns:1fr 1fr">
       <label class="stat"><span>Target</span><input id="g-target" inputmode="decimal" value="${crew.goal_target ?? 500}"></label>
       <label class="stat"><span>Counted in</span><select id="g-unit" style="border:0;background:none;font-size:18px;font-weight:700"><option value="km">km</option><option value="workouts">workouts</option><option value="minutes">minutes</option></select></label>
     </div>
     <label class="field"><span>By</span><input class="input" id="g-end" type="date" value="${esc(crew.goal_end ?? "")}"></label>
     <button class="btn" id="g-save">Save goal</button>`,
    (el, done) => {
      $<HTMLSelectElement>(el, "#g-unit").value = crew.goal_unit ?? "km";
      $(el, "#g-save").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          const target = parseFloat($<HTMLInputElement>(el, "#g-target").value);
          if (!(target > 0)) return toast("Set a target above zero");
          const patch = {
            goal_title: $<HTMLInputElement>(el, "#g-title").value.trim() || "Crew goal",
            goal_target: target,
            goal_unit: $<HTMLSelectElement>(el, "#g-unit").value as Crew["goal_unit"],
            goal_start: crew.goal_start ?? today(),
            goal_end: $<HTMLInputElement>(el, "#g-end").value || null,
          };
          await updateCrew(crew.id, patch);
          Object.assign(crew, patch);
          done();
          await refresh();
        }, words),
      );
    },
  );
}

// ---- start a crew ----------------------------------------------------------------------
register("newcrew", () => ({
  render: () => `
    <div class="topbar"><button class="icon-btn back" data-close aria-label="Close">${icon.close}</button></div>
    <div class="scroll pad">
      <h1 class="h1 big">Start a crew</h1>
      <p class="muted small" style="line-height:1.45">A small group that trains on the same plan and cheers each other on. You can invite people next.</p>
      <label class="field"><span>Crew name</span><input class="input" id="name" maxlength="40" placeholder="Morning Movers"></label>
      <label style="display:flex;align-items:center;gap:12px" class="card"><span class="grow"><b>Share my plan with the crew</b><br><span class="small muted">${state.profile?.plan ? esc(state.profile.plan.name) : "Pick one later"}</span></span><button class="switch" id="share-plan" role="switch" aria-checked="${!!state.profile?.plan}"></button></label>
      <div style="flex:1"></div>
      <button class="btn" id="go">Create crew</button>
    </div>`,
  bind(r) {
    $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
    const sw = $(r, "#share-plan");
    sw.addEventListener("click", () => sw.setAttribute("aria-checked", String(sw.getAttribute("aria-checked") !== "true")));
    $(r, "#go").addEventListener("click", (e) =>
      busy(e.currentTarget as HTMLButtonElement, async () => {
        const name = $<HTMLInputElement>(r, "#name").value.trim();
        if (!name) return toast("Give your crew a name");
        const crew = await createCrew(name);
        if (sw.getAttribute("aria-checked") === "true" && state.profile?.plan) {
          await updateCrew(crew.id, { plan: state.profile.plan });
          crew.plan = state.profile.plan;
        }
        state.crews.push(crew);
        state.crewId = crew.id;
        await root("tabs", { tab: "crew" });
        await open("invite");
      }, words),
    );
  },
}));

// ---- invite ----------------------------------------------------------------------------
register("invite", () => {
  const crew = currentCrew()!;
  let results: Awaited<ReturnType<typeof searchUsers>> = [];
  const sent = new Set<string>();
  let q = "";
  return {
    async render() {
      const invites = await crewInvites(crew.id).catch(() => [] as Invite[]);
      return `
        <div class="topbar"><button class="icon-btn back" data-close aria-label="Close">${icon.close}</button><span class="grow"></span><span class="small" style="font-weight:600;color:var(--muted)">${esc(crew.name)}</span></div>
        <div class="scroll">
          <h1 class="h1" style="margin:0 4px">Invite your people</h1>
          <label style="display:flex;align-items:center;gap:10px;height:52px;padding:0 14px;border-radius:16px;background:#fff;border:2px solid var(--teal)">${icon.search}<input id="q" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Email or @username" value="${esc(q)}" style="flex:1;border:0;outline:0;font-size:16px;background:transparent"></label>
          <div id="results"></div>
          ${
            invites.length
              ? `<h2 class="h2" style="margin:4px 4px 0">Invited</h2><div class="card list">${invites
                  .slice(0, 8)
                  .map((i) => `<div class="row" style="min-height:56px"><div class="grow"><div class="row-title" style="font-size:14px">${esc(i.email ?? "A FitTogether member")}</div><div class="row-sub">${i.status === "accepted" ? "Joined" : i.status === "declined" ? "Said no thanks" : `Invited ${esc(shortDate(i.created_at.slice(0, 10)))}`}</div></div>${i.status === "accepted" ? `<span class="small" style="color:var(--teal-dark);font-weight:700">Joined</span>` : ""}</div>`)
                  .join("")}</div>`
              : ""
          }
          <div class="card mint">
            <b>Or share a link</b>
            <div style="display:flex;align-items:center;gap:8px;margin-top:10px"><span style="flex:1;height:44px;display:flex;align-items:center;padding:0 12px;border-radius:12px;background:#fff;font-weight:700;letter-spacing:1px">${esc(crew.invite_code)}</span><button class="pill-btn" id="share" style="height:44px;border-radius:12px">${icon.share}Share</button></div>
          </div>
          <p class="fine" style="display:flex;gap:8px;margin:0 6px">${icon.lock}<span>People you invite see the plan, shared goals and daily progress. Never your health details.</span></p>
        </div>`;
    },
    bind(r) {
      $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
      const input = $<HTMLInputElement>(r, "#q");
      const box = $(r, "#results");
      const draw = () => {
        const isEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(q.trim());
        box.innerHTML =
          !q.trim()
            ? ""
            : `<div class="card list">
          ${results.length ? `<div class="section-label" style="padding:10px 0 2px">On FitTogether</div>` : ""}
          ${results
            .map(
              (u) => `<div class="row" style="min-height:60px">${avatar(u.display_name || u.username, u.color)}<div class="grow"><div class="row-title">${esc(u.display_name || u.username)}</div><div class="row-sub">@${esc(u.username)}</div></div>
                <button class="pill-btn ${sent.has(u.id) ? "light" : ""}" data-user="${u.id}" ${sent.has(u.id) ? "disabled" : ""}>${sent.has(u.id) ? "Invited" : "Invite"}</button></div>`,
            )
            .join("")}
          ${
            isEmail
              ? `<div class="row" style="min-height:58px"><span class="avatar" style="background:var(--chip)">${icon.mail}</span><div class="grow"><div class="row-title" style="font-size:14px">${esc(q.trim())}</div><div class="row-sub">Send an email invite</div></div><button class="pill-btn" id="send-email" ${sent.has(q.trim()) ? "disabled" : ""}>${sent.has(q.trim()) ? "Sent" : "Send"}</button></div>`
              : results.length
                ? ""
                : `<div class="row" style="min-height:58px"><span class="avatar" style="background:var(--chip)">${icon.mail}</span><div class="grow small">Not here yet? Type their email and we'll send an invite.</div></div>`
          }</div>`;
        $$(box, "[data-user]").forEach((b) =>
          b.addEventListener("click", () =>
            busy(b as HTMLButtonElement, async () => {
              await inviteUser(crew.id, b.dataset.user!);
              sent.add(b.dataset.user!);
              draw();
              toast("Invite sent");
            }, words),
          ),
        );
        $(box, "#send-email")?.addEventListener("click", (e) =>
          busy(e.currentTarget as HTMLButtonElement, async () => {
            const email = q.trim().toLowerCase();
            const res = await inviteEmail(crew.id, email);
            sent.add(q.trim());
            draw();
            toast(res.existing ? "They're on FitTogether: the invite is waiting in their app" : "Invite emailed");
          }, words),
        );
      };
      let timer = 0;
      input.addEventListener("input", () => {
        q = input.value;
        clearTimeout(timer);
        timer = window.setTimeout(async () => {
          const term = q.trim().replace(/^@/, "");
          results = term.length >= 2 && !term.includes("@") ? await searchUsers(term).catch(() => []) : [];
          draw();
        }, 250);
        draw();
      });
      draw();
      $(r, "#share").addEventListener("click", () =>
        shareText(`Join my crew "${crew.name}" on FitTogether: open the app, tap Join with a code and enter ${crew.invite_code}. ${JOIN_PAGE}?code=${encodeURIComponent(crew.invite_code)}`, "Invite to FitTogether").then((shared) => {
          if (!shared) toast("Invite copied");
        }),
      );
    },
  };
});

// ---- join ------------------------------------------------------------------------------
register("join", () => ({
  async render() {
    const invites = await invitesForMe().catch(() => [] as Invite[]);
    state.pendingInvites = invites.length;
    return `
      <div class="topbar"><button class="icon-btn back" data-close aria-label="Close">${icon.close}</button></div>
      <div class="scroll pad">
        <h1 class="h1 big">Join a crew</h1>
        ${
          invites.length
            ? `<h2 class="h2">Invites for you</h2><div class="card list">${invites
                .map((i) => `<div class="row" style="min-height:64px"><div class="grow"><div class="row-title">${esc(i.crews?.name ?? "A crew")}</div><div class="row-sub">Invited ${esc(shortDate(i.created_at.slice(0, 10)))}</div></div><button class="pill-btn light" data-no="${i.id}">No thanks</button><button class="pill-btn" data-yes="${i.id}">Join</button></div>`)
                .join("")}</div>`
            : ""
        }
        <h2 class="h2">Have a code?</h2>
        <input class="input" id="code" autocapitalize="characters" maxlength="9" placeholder="MORN-4821" style="letter-spacing:2px;font-weight:700;text-transform:uppercase">
        <div id="preview"></div>
        <button class="btn" id="go">Find crew</button>
        <p class="fine">Your crew will see your daily progress and the goals you share, never your health details.</p>
      </div>`;
  },
  bind(r) {
    $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
    const afterJoin = async (crewId: string) => {
      await loadAll();
      state.crewId = crewId;
      await root("tabs", { tab: "crew" });
      toast("You're in! Say hi with a cheer.");
    };
    $$(r, "[data-yes]").forEach((b) => b.addEventListener("click", () => busy(b as HTMLButtonElement, async () => afterJoin(await respondInvite(b.dataset.yes!, true)), words)));
    $$(r, "[data-no]").forEach((b) =>
      b.addEventListener("click", () =>
        busy(b as HTMLButtonElement, async () => {
          await respondInvite(b.dataset.no!, false);
          await refresh();
        }, words),
      ),
    );
    const code = $<HTMLInputElement>(r, "#code");
    const go = $<HTMLButtonElement>(r, "#go");
    let found: string | null = null;
    code.addEventListener("input", () => {
      code.value = code.value.toUpperCase().replace(/[^A-Z0-9-]/g, "");
      if (code.value.length === 4 && !code.value.includes("-")) code.value += "-";
      found = null;
      go.textContent = "Find crew";
      $(r, "#preview").innerHTML = "";
    });
    go.addEventListener("click", () =>
      busy(go, async () => {
        const c = code.value.trim();
        if (!/^[A-Z]{4}-\d{4}$/.test(c)) return toast("Codes look like MORN-4821");
        if (found) return afterJoin(await joinByCode(c));
        const p = await crewPreview(c);
        if (!p) return toast("No crew has that code. Check it and try again.");
        found = p.id;
        $(r, "#preview").innerHTML = `<div class="card teal" style="display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center">
          <div style="display:flex">${p.faces.map((f, i) => `<span style="margin-left:${i ? -12 : 0}px;border:3px solid var(--teal);border-radius:50%">${avatar(f.name ?? "", f.color)}</span>`).join("")}</div>
          <div class="display" style="font-size:26px">${esc(p.name)}</div><div class="small" style="color:var(--on-teal)">${p.members} member${p.members === 1 ? "" : "s"}${p.plan_name ? ` · ${esc(p.plan_name)}` : ""}</div></div>`;
        go.textContent = `Join ${p.name}`;
      }, words),
    );
  },
}));
