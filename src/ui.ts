// Small helpers shared by every screen: escaping, icons, toasts, sheets and the screen stack.

export const esc = (s: unknown): string =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string): T => root.querySelector(sel) as T;
export const $$ = <T extends Element = HTMLElement>(root: ParentNode, sel: string): T[] => [...root.querySelectorAll(sel)] as T[];

const P = (d: string, w = 2) =>
  `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

export const icon = {
  back: P("M15 5l-7 7 7 7", 2.2),
  close: P("M6 6l12 12M18 6L6 18", 2.2),
  next: P("M9 5l7 7-7 7", 2.2),
  arrow: P("M5 12h14M13 6l6 6-6 6", 2.4),
  plus: P("M12 5v14M5 12h14", 2.6),
  check: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>`,
  bell: P("M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"),
  lock: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`,
  heart: (filled: boolean) =>
    `<svg width="20" height="20" viewBox="0 0 24 24" fill="${filled ? "#ff8a66" : "none"}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/></svg>`,
  today: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/></svg>`,
  crew: P("M3 19c0-3 3-5 6-5s6 2 6 5M15 15c3 0 5 1.5 5 4M9 12.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM17 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"),
  plan: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>`,
  foryou: P("M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"),
  bowl: P("M4 11h16a8 8 0 0 1-16 0zM9 4c0 2 2 2 2 4M14 4c0 2 2 2 2 4"),
  mail: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>`,
  search: P("M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4 4", 2.2),
  flame: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#c77d00" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2.5-5 .5 1.5 1.5 2 2.5 2-1-3 0-5 0-7z"/></svg>`,
  warn: P("M12 4l9 16H3zM12 10v4M12 17h.01", 2.2),
  play: `<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`,
  pause: `<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>`,
  prev: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h2v14H7zM20 5v14L10 12z"/></svg>`,
  skip: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15 5h2v14h-2zM4 5v14l10-7z"/></svg>`,
  share: P("M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6", 2.2),
  /** The Log button: three rings, like the FitTogether mark. */
  target: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/></svg>`,
  bulb: P("M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z", 2.1),
  tag: P("M3 12V4h8l10 10-8 8L3 12zM7.5 7.5h.01", 2.1),
  link: P("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1", 2.1),
};

/** Warm-up, workout and cool-down, as the labels between the moves. */
export const PART_LABEL: Record<string, string> = { warmup: "WARM-UP", main: "WORKOUT", cooldown: "COOL-DOWN" };

export const logo = `<svg width="30" height="22" viewBox="0 0 30 22" aria-hidden="true"><circle cx="11" cy="11" r="8" fill="none" stroke="#ffd166" stroke-width="4"/><circle cx="19" cy="11" r="8" fill="none" stroke="#ff8a66" stroke-width="4"/></svg>`;

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function avatar(name: string, color: string, cls = ""): string {
  return `<span class="avatar ${cls}" style="background:${esc(color)}">${esc(initials(name))}</span>`;
}

/** One ring as SVG: radius, stroke, fraction 0..1, colours. */
export function ring(size: number, r: number, stroke: number, frac: number, color: string, track: string): string {
  const c = 2 * Math.PI * r;
  const mid = size / 2;
  return `<circle cx="${mid}" cy="${mid}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
    <circle cx="${mid}" cy="${mid}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${(Math.max(frac, 0.001) * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${mid} ${mid})"/>`;
}

// ---- toast and sheet --------------------------------------------------------------------

let toastTimer = 0;
export function toast(msg: string, ms = 2800): void {
  let t = document.getElementById("toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast";
    t.className = "toast";
    t.setAttribute("role", "status");
    document.getElementById("app")!.appendChild(t);
  }
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t!.hidden = true), ms);
}

export function sheet(html: string, bind: (el: HTMLElement, close: () => void) => void): () => void {
  const app = document.getElementById("app")!;
  const scrim = document.createElement("div");
  scrim.className = "scrim";
  const el = document.createElement("div");
  el.className = "sheet";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.innerHTML = html;
  app.append(scrim, el);
  const close = () => {
    scrim.remove();
    el.remove();
  };
  scrim.addEventListener("click", close);
  bind(el, close);
  (el.querySelector("input, button") as HTMLElement | null)?.focus();
  return close;
}

export function confirmSheet(title: string, body: string, yes: string, danger = false): Promise<boolean> {
  return new Promise((resolve) => {
    sheet(
      `<h2 class="h1" style="font-size:22px">${esc(title)}</h2><p class="muted" style="line-height:1.5">${esc(body)}</p>
       <button class="btn ${danger ? "" : ""}" data-yes style="${danger ? "background:#b23c1f" : ""}">${esc(yes)}</button>
       <button class="btn ghost" data-no>Cancel</button>`,
      (el, close) => {
        el.querySelector("[data-yes]")!.addEventListener("click", () => (close(), resolve(true)));
        el.querySelector("[data-no]")!.addEventListener("click", () => (close(), resolve(false)));
      },
    );
  });
}

/** Disable a button while an action runs; show errors as a toast. */
export async function busy<T>(btn: HTMLButtonElement | null, fn: () => Promise<T>, errorWords: (e: unknown) => string): Promise<T | undefined> {
  if (btn) btn.disabled = true;
  try {
    return await fn();
  } catch (e) {
    console.warn(e);
    toast(errorWords(e), 4000);
    return undefined;
  } finally {
    if (btn) btn.disabled = false;
  }
}

// ---- dates (the phone's own calendar day) ------------------------------------------------

export function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function parseDay(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(s: string, n: number): string {
  const d = parseDay(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}
export function daysBetween(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000);
}
export const today = (): string => iso(new Date());
/** 0 = Monday … 6 = Sunday */
export const weekday = (s: string): number => (parseDay(s).getDay() + 6) % 7;
export const monday = (s: string): string => addDays(s, -weekday(s));
export const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function longDate(s: string): string {
  const d = parseDay(s);
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}
export function shortDate(s: string): string {
  const d = parseDay(s);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
