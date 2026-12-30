// The workout player and "Log today".
import { advice, type AdaptedMove } from "../core";
import { keepAwake, setBars } from "../native";
import { track } from "../analytics";
import { blankHealth, close, currentCrew, mySession, register, state } from "../state";
import { crewToday, saveLog, saveWeight, words } from "../supa";
import { $, $$, busy, esc, icon, ring, shortDate, today, toast } from "../ui";

/** Seconds in a dose like "30 s", "3 × 30 s", "5 min"; null for reps or distance. */
export function doseSeconds(dose: string): { sets: number; secs: number } | null {
  const m = dose.match(/^(?:(\d+)\s*×\s*)?(\d+(?:\.\d+)?)\s*(s|min)\b/);
  if (!m) return null;
  const sets = m[1] ? parseInt(m[1], 10) : 1;
  const n = parseFloat(m[2]);
  return { sets, secs: Math.round(m[3] === "min" ? n * 60 : n) };
}
export function doseSets(dose: string): number {
  const m = dose.match(/^(\d+)\s*×/);
  return m ? parseInt(m[1], 10) : 1;
}
export function doseKm(dose: string): number {
  const m = dose.match(/(\d+(?:\.\d+)?)\s*km/);
  return m ? parseFloat(m[1]) : 0;
}

register("workout", () => {
  let moves: AdaptedMove[] = [];
  let title = "";
  let planned = 0;
  let idx = 0;
  let set = 1;
  let left = 0;
  let running = false;
  let tick = 0;
  let started = Date.now();
  track("workout_start");
  let partner = "";
  const log = state.log!;

  const cur = () => moves[idx];
  const resetMove = () => {
    set = 1;
    const t = doseSeconds(cur().dose);
    left = t ? t.secs : 0;
    running = !!t;
  };

  return {
    teal: true,
    async render() {
      if (!moves.length) {
        const s = await mySession();
        if (!s) return `<div class="center"><p>No workout today.</p></div>`;
        moves = s.moves;
        title = s.session.title;
        planned = s.session.minutes;
        idx = Math.max(0, moves.findIndex((m) => !log.moves_done.includes(m.name)));
        if (idx < 0) idx = 0;
        resetMove();
        started = Date.now();
        const crew = currentCrew();
        if (crew) {
          const others = await crewToday(crew.id, today()).catch(() => []);
          const busyMate = others.find((o) => o.user_id !== state.profile!.id && (o.workout_minutes ?? 0) > 0 && !o.workout_done);
          partner = busyMate ? busyMate.name.split(" ")[0] : "";
        }
      }
      const m = cur();
      const t = doseSeconds(m.dose);
      const sets = t ? t.sets : doseSets(m.dose);
      const total = t?.secs ?? 1;
      return `
        <div class="topbar" style="color:#fff">
          <button class="icon-btn back" id="end" aria-label="End workout">${icon.close}</button>
          <div class="grow" style="display:grid;grid-template-columns:repeat(${moves.length},minmax(0,1fr));gap:4px">${moves.map((mm, i) => `<span style="height:5px;border-radius:3px;background:${log.moves_done.includes(mm.name) ? "var(--sun)" : i === idx ? "#fff" : "var(--teal-2)"}"></span>`).join("")}</div>
          <span class="small" style="color:var(--on-teal);font-weight:600">${esc(title)}</span>
        </div>
        <div class="scroll" style="align-items:stretch;padding:0 20px calc(20px + var(--bottom));color:#fff">
          ${partner ? `<div style="display:flex;justify-content:center"><span style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:var(--teal-2);font-size:12px;font-weight:700"><span class="dot" style="width:8px;height:8px;background:#8fe3c6"></span>${esc(partner)} is working out too</span></div>` : ""}
          <div style="text-align:center;margin-top:8px">
            <div class="small" style="color:var(--on-teal);font-weight:600">Move ${idx + 1} of ${moves.length}${sets > 1 ? ` · set ${set} of ${sets}` : ""}</div>
            <h1 class="display" style="font-size:36px;line-height:1.05;letter-spacing:-1px;margin-top:4px">${esc(m.name)}</h1>
          </div>
          ${
            t
              ? `<div class="timer"><svg width="236" height="236" viewBox="0 0 236 236" role="img" aria-label="${left} seconds left">${ring(236, 104, 18, left / total, "#ffd166", "#1f7c77")}</svg>
                  <div class="label"><div class="big" id="clock">${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}</div><div class="small" style="color:var(--on-teal);margin-top:6px">${running ? "keep going" : "paused"}</div></div></div>`
              : `<div class="timer" style="display:grid;place-items:center"><div style="text-align:center"><div class="big display" style="font-size:64px">${esc(m.dose.replace(/^\d+\s*×\s*/, ""))}</div><div class="small" style="color:var(--on-teal)">${doseKm(m.dose) ? "at an easy pace" : "reps"}</div></div></div>`
          }
          ${
            m.how.length || m.swappedFrom
              ? `<div style="padding:14px;border-radius:20px;background:var(--teal-2)">
                  ${m.how.map((h) => `<div style="display:flex;gap:10px;font-size:14px;line-height:1.4;padding:3px 0"><span class="dot" style="width:6px;height:6px;margin-top:7px;background:var(--sun)"></span>${esc(h)}</div>`).join("")}
                  ${m.swappedFrom ? `<div class="tiny" style="margin-top:8px;font-weight:700;color:var(--sun)">In place of ${esc(m.swappedFrom.toLowerCase())}, for your ${esc(m.because)}</div>` : ""}
                </div>`
              : ""
          }
          <div style="flex:1"></div>
          <div style="display:flex;align-items:center;justify-content:center;gap:28px">
            <button class="round" id="prev" aria-label="Previous move" ${idx === 0 ? "disabled" : ""}>${icon.prev}</button>
            ${t ? `<button class="round main" id="toggle" aria-label="${running ? "Pause" : "Resume"}">${running ? icon.pause : icon.play}</button>` : `<button class="round main" id="done-set" aria-label="Set done">${icon.check.replace('width="14" height="14"', 'width="32" height="32"')}</button>`}
            <button class="round" id="next" aria-label="Next move">${icon.skip}</button>
          </div>
          ${moves[idx + 1] ? `<div style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:18px;background:var(--bg);color:var(--ink)"><span class="tiny" style="font-weight:700;color:var(--muted)">UP NEXT</span><span class="grow" style="font-size:14px;font-weight:700">${esc(moves[idx + 1].name)}</span><span class="small muted">${esc(moves[idx + 1].dose)}</span></div>` : ""}
        </div>`;
    },
    bind(r) {
      setBars(true);
      keepAwake(true);
      const rerender = async () => {
        r.innerHTML = await this.render();
        this.bind!(r);
      };
      const finishMove = async () => {
        if (!log.moves_done.includes(cur().name)) log.moves_done = [...log.moves_done, cur().name];
        const km = doseKm(cur().dose);
        if (km) log.distance_km = Math.round((Number(log.distance_km) + km) * 100) / 100;
        log.workout_minutes = Math.max(log.workout_minutes, Math.round((Date.now() - started) / 60000));
        const all = moves.every((mm) => log.moves_done.includes(mm.name));
        if (all) {
          log.workout_done = true;
          log.workout_name = title;
          log.workout_minutes = Math.max(log.workout_minutes, Math.round(planned * 0.8));
        }
        await saveLog(log).catch((e) => toast(words(e)));
        if (all) {
          track("workout_complete");
          clearInterval(tick);
          close();
          toast("Workout done. Your crew can cheer you now!", 3500);
          return;
        }
        idx = Math.min(idx + 1, moves.length - 1);
        resetMove();
        void rerender();
      };
      clearInterval(tick);
      if (running) {
        tick = window.setInterval(() => {
          left -= 1;
          const clock = $(r, "#clock");
          if (left <= 0) {
            clearInterval(tick);
            const t = doseSeconds(cur().dose)!;
            if (set < t.sets) {
              set += 1;
              left = t.secs;
              toast("Rest a moment, then the next set", 2000);
              running = false;
              void rerender();
            } else void finishMove();
            return;
          }
          if (clock) clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
          const arc = r.querySelectorAll(".timer circle")[1] as SVGCircleElement | undefined;
          if (arc) {
            const c = 2 * Math.PI * 104;
            arc.setAttribute("stroke-dasharray", `${((left / doseSeconds(cur().dose)!.secs) * c).toFixed(1)} ${c.toFixed(1)}`);
          }
        }, 1000);
      }
      $(r, "#toggle")?.addEventListener("click", () => ((running = !running), rerender()));
      $(r, "#done-set")?.addEventListener("click", () => {
        if (set < doseSets(cur().dose)) {
          set += 1;
          void rerender();
        } else void finishMove();
      });
      $(r, "#next")?.addEventListener("click", () => void finishMove());
      $(r, "#prev")?.addEventListener("click", () => {
        idx = Math.max(0, idx - 1);
        resetMove();
        void rerender();
      });
      $(r, "#end").addEventListener("click", async () => {
        log.workout_minutes = Math.max(log.workout_minutes, Math.round((Date.now() - started) / 60000));
        await saveLog(log).catch(() => {});
        close();
      });
    },
    leave() {
      clearInterval(tick);
      keepAwake(false);
      setBars(false);
    },
  };
});

register("log", () => {
  const log = state.log!;
  let weight = "";
  return {
    async render() {
      const a = await advice(state.health ?? blankHealth(), today());
      const glasses = Math.max(6, Math.min(14, Math.round(state.waterGoal / 250)));
      const full = Math.round(log.water_ml / 250);
      const units = state.profile?.units ?? "metric";
      return `
        <div class="topbar"><button class="icon-btn back" data-close aria-label="Close">${icon.close}</button><span class="grow"></span><span class="small" style="font-weight:600;color:var(--muted)">${esc(shortDate(today()))}</span></div>
        <div class="scroll">
          <h1 class="h1 big" style="margin:0 4px">Log today</h1>
          <section class="card">
            <div class="split"><h2 class="h2">Water</h2><span class="small" style="font-weight:700;color:var(--teal-dark)">${(log.water_ml / 1000).toFixed(2).replace(/0$/, "")} of ${state.waterGoal / 1000} L</span></div>
            <div style="display:flex;align-items:center;gap:8px;margin-top:10px">
              <button class="icon-btn" id="less" aria-label="One glass less" style="background:var(--sand);width:40px;height:40px;border-radius:20px">−</button>
              <div class="glasses" style="grid-template-columns:repeat(${glasses},minmax(0,1fr))">${Array.from({ length: glasses }, (_, i) => `<i class="${i < full ? "full" : ""}"></i>`).join("")}</div>
              <button class="icon-btn" id="more" aria-label="One glass more" style="background:var(--teal);color:#fff;width:40px;height:40px;border-radius:20px">+</button>
            </div>
          </section>
          <section class="card list">
            ${a.meals
              .map(
                (m) => `<button class="row" data-meal="${m.slot}" aria-pressed="${!!log.meals[m.slot]}" style="min-height:48px">
                <span class="check ${log.meals[m.slot] ? "on" : ""}" style="color:#fff">${log.meals[m.slot] ? icon.check : ""}</span>
                <span style="width:74px;font-size:14px;font-weight:700">${esc(m.when)}</span><span class="grow small muted">Suggested: ${esc(m.name)}</span></button>`,
              )
              .join("")}
          </section>
          <section class="card">
            <h2 class="h2" style="margin-bottom:10px">How's your energy?</h2>
            <div class="nums">${[["low", "Low"], ["ok", "Okay"], ["good", "Good"], ["great", "Great"]].map(([k, l]) => `<button data-energy="${k}" aria-pressed="${log.energy === k}" style="font-size:13px">${l}</button>`).join("")}</div>
          </section>
          <section class="card" style="display:flex;align-items:center;gap:12px">
            <span class="grow"><b>Weight</b><br><span class="tiny muted" style="display:inline-flex;gap:4px;align-items:center">${icon.lock}Only you see this</span></span>
            <input id="weight" inputmode="decimal" value="${esc(weight)}" placeholder="–" style="width:76px;height:42px;border-radius:12px;border:1.5px solid #e5ddd0;text-align:center;font-size:17px;font-weight:700;background:var(--bg)">
            <span class="small muted">${units === "metric" ? "kg" : "lb"}</span>
          </section>
          <section class="card" style="display:flex;align-items:center;gap:12px">
            <span class="grow"><b>Steps</b><br><span class="tiny muted">From your phone, or type them</span></span>
            <input id="steps" inputmode="numeric" value="${log.steps || ""}" placeholder="0" style="width:96px;height:42px;border-radius:12px;border:1.5px solid #e5ddd0;text-align:center;font-size:17px;font-weight:700;background:var(--bg)">
          </section>
          <section class="card" style="display:flex;align-items:center;gap:12px"><span class="grow"><b>Rest day</b><br><span class="tiny muted">Counts towards your streak</span></span><button class="switch" id="rest" role="switch" aria-checked="${log.rest_day}"></button></section>
          <p class="fine" style="margin:0 6px">Your crew sees that you logged water and meals, not what you ate or weigh.</p>
          <button class="btn" id="save">Save</button>
        </div>`;
    },
    bind(r) {
      const rerender = async () => {
        weight = ($<HTMLInputElement>(r, "#weight")?.value ?? weight).trim();
        r.innerHTML = await this.render();
        this.bind!(r);
      };
      $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
      $(r, "#less").addEventListener("click", () => ((log.water_ml = Math.max(0, log.water_ml - 250)), rerender()));
      $(r, "#more").addEventListener("click", () => ((log.water_ml = Math.min(20000, log.water_ml + 250)), rerender()));
      $$(r, "[data-meal]").forEach((b) => b.addEventListener("click", () => ((log.meals = { ...log.meals, [b.dataset.meal!]: !log.meals[b.dataset.meal!] }), rerender())));
      $$(r, "[data-energy]").forEach((b) => b.addEventListener("click", () => ((log.energy = b.dataset.energy as typeof log.energy), rerender())));
      $(r, "#rest").addEventListener("click", () => ((log.rest_day = !log.rest_day), rerender()));
      $(r, "#save").addEventListener("click", (e) =>
        busy(e.currentTarget as HTMLButtonElement, async () => {
          const st = parseInt($<HTMLInputElement>(r, "#steps").value, 10);
          if (st >= 0 && st <= 200000) log.steps = st;
          await saveLog(log);
          track("log_saved");
          const w = parseFloat($<HTMLInputElement>(r, "#weight").value);
          if (w > 0) {
            const kg = (state.profile?.units ?? "metric") === "metric" ? w : w / 2.20462;
            if (kg < 20 || kg > 400) return toast("Check the weight");
            await saveWeight(today(), kg);
          }
          close();
          toast("Saved");
        }, words),
      );
    },
  };
});
