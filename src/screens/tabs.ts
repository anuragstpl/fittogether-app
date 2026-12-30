// The four main tabs with the bottom navigation.
import { register, state } from "../state";
import { screenView } from "../analytics";
import { $$, icon } from "../ui";
import { bindCrew, loadCrew, renderCrew } from "./crew";
import { bindForYou, loadForYou, renderForYou } from "./foryou";
import { bindPlan, loadPlan, renderPlan } from "./plan";
import { bindToday, loadToday, renderToday } from "./today";

type Tab = "today" | "crew" | "plan" | "foryou";
let tab: Tab = "today";

const NAV: [Tab, string, string][] = [
  ["today", "Today", icon.today],
  ["crew", "Crew", icon.crew],
  ["plan", "Plan", icon.plan],
  ["foryou", "For you", icon.foryou],
];

register("tabs", (arg) => {
  const want = (arg as { tab?: Tab } | undefined)?.tab;
  if (want) tab = want;
  let bindBody: (root: HTMLElement) => void = () => {};
  let go: (t: string) => void = () => {};
  return {
    async render() {
      let body = "";
      if (tab === "today") {
        const d = await loadToday();
        body = await renderToday(d);
        bindBody = (r) => bindToday(r, d, (t) => go(t));
      } else if (tab === "crew") {
        const d = await loadCrew();
        body = renderCrew(d);
        bindBody = (r) => bindCrew(r, d);
      } else if (tab === "plan") {
        const d = await loadPlan();
        body = renderPlan(d);
        bindBody = (r) => bindPlan(r, d);
      } else {
        const d = await loadForYou();
        body = renderForYou(d);
        bindBody = (r) => bindForYou(r);
      }
      return `<div style="flex:1;display:flex;flex-direction:column;min-height:0" class="with-nav">${body}</div>
        <nav class="nav" aria-label="Main">${NAV.map(([k, l, ic]) => `<button data-nav="${k}" ${k === tab ? 'aria-current="page"' : ""}>${ic}${l}${k === "crew" && state.pendingInvites ? `<span style="position:absolute;margin:-30px 0 0 22px;width:9px;height:9px;border-radius:5px;background:var(--coral)"></span>` : ""}</button>`).join("")}</nav>`;
    },
    bind(r) {
      const self = this;
      go = async (t: string) => {
        if (t === tab) return;
        tab = t as Tab;
        r.innerHTML = await self.render();
        self.bind!(r);
      };
      bindBody(r);
      screenView(tab);
      $$(r, "[data-nav]").forEach((b) => b.addEventListener("click", () => go(b.dataset.nav!)));
    },
  };
});
