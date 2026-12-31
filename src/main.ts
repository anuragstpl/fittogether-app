import "@fontsource-variable/inter";
import "@fontsource-variable/bricolage-grotesque";
import "./styles.css";
import { setupChrome } from "./native";
import { initAnalytics } from "./analytics";
import { boot, loadAll, syncSteps } from "./flow";
import { refresh, state, topName } from "./state";
import { sb } from "./supa";
import "./screens/auth";
import "./screens/onboard";
import "./screens/tabs";
import "./screens/crew";
import "./screens/plan";
import "./screens/workout";
import "./screens/me";
import "./screens/resources";
import { resetLogDay } from "./screens/log";

async function start(): Promise<void> {
  await setupChrome();
  initAnalytics();
  document.getElementById("app")!.innerHTML = `<div class="center" style="position:absolute;inset:0"><div class="spinner" aria-label="Loading"></div></div>`;
  await boot();
  document.querySelector("#app > .center")?.remove();

  sb.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") state.profile = null;
  });

  // Coming back to the app: a new day, new steps, crew updates.
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || !state.profile?.onboarded) return;
    const day = new Date().toISOString().slice(0, 10);
    if (state.log && state.log.day !== day) {
      await loadAll().catch(() => {});
      resetLogDay();
    }
    await syncSteps();
    if (topName() === "tabs") void refresh("tabs");
  });
}

void start();
