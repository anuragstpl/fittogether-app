// Thin wrappers around the Rust commands and the mobilekit plugin, so the screens also run
// in a plain browser (npm run dev) for design work.
import { addPluginListener, invoke, isTauri } from "@tauri-apps/api/core";

export const inApp = isTauri();
const ua = navigator.userAgent;
export const platform: "android" | "ios" | "desktop" = /Android/i.test(ua) ? "android" : /iPhone|iPad|iPod/i.test(ua) ? "ios" : "desktop";
export const onMobile = inApp && platform !== "desktop";

export interface Layout {
  top: number;
  bottom: number;
  banner: number;
}

export function call<T = void>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(cmd, args);
}

export function kit<T = void>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!onMobile) return Promise.reject(new Error("mobile only"));
  return invoke<T>(`plugin:mobilekit|${cmd}`, args);
}

/** Keep CSS variables in step with the status and navigation bars (and the keyboard on Android). */
export async function setupChrome(): Promise<void> {
  const apply = (l: Layout) => {
    const s = document.documentElement.style;
    s.setProperty("--top", `${l.top}px`);
    s.setProperty("--bottom", `${l.bottom}px`);
  };
  if (!onMobile) {
    document.documentElement.classList.add("browser");
    return;
  }
  await addPluginListener<Layout>("mobilekit", "layout", apply).catch((e) => console.warn("layout listener", e));
  apply(await kit<Layout>("get_layout").catch(() => ({ top: 0, bottom: 0, banner: 0 })));
  await kit("set_system_bars", { dark: false }).catch(() => {});
}

export function setBars(dark: boolean): void {
  kit("set_system_bars", { dark }).catch(() => {});
}

export function keepAwake(on: boolean): void {
  kit("keep_awake", { on }).catch(() => {});
}

export function requestReview(): void {
  kit("request_review").catch(() => {});
}

export async function shareText(text: string, title = ""): Promise<boolean> {
  if (onMobile) {
    await kit("share_text", { text, title });
    return true;
  }
  if (navigator.share) {
    await navigator.share({ text, title });
    return true;
  }
  await navigator.clipboard?.writeText(text);
  return false;
}

export function openSettings(): void {
  kit("open_settings").catch(() => {});
}

export interface Steps {
  steps: number;
  available: boolean;
  denied?: boolean;
}
export function stepsToday(): Promise<Steps> {
  return kit<Steps>("steps_today");
}
