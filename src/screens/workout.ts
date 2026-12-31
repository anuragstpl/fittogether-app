// The workout player: warm-up, workout and cool-down, move by move.
import { type AdaptedMove } from "../core";
import { keepAwake, setBars } from "../native";
import { track } from "../analytics";
import { close, currentCrew, mySession, register, state } from "../state";
import { crewToday, saveLog, words } from "../supa";
import { $, esc, icon, ring, today, toast } from "../ui";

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
            <div class="small" style="color:var(--on-teal);font-weight:600">${m.part ? `${{ warmup: "Warm-up", main: "Workout", cooldown: "Cool-down" }[m.part]} · ` : ""}Move ${idx + 1} of ${moves.length}${sets > 1 ? ` · set ${set} of ${sets}` : ""}</div>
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
