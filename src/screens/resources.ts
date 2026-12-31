// Recommended resources: products picked on the admin page (some with affiliate links and
// discount codes), grouped by category, with a clear disclosure. Opened from Settings and
// from tips that point to a product.
import { kit, onMobile } from "../native";
import { close, refresh, register } from "../state";
import { track } from "../analytics";
import { resources, type Resource } from "../supa";
import { $$, esc, icon, toast } from "../ui";

export const CATEGORIES: [string, string][] = [
  ["hydration", "Electrolytes & hydration"],
  ["protein", "Protein powders"],
  ["supplements", "Vitamins & supplements"],
  ["equipment", "Fitness equipment"],
  ["food", "Healthy food"],
  ["gut_health", "Gut health"],
  ["accessories", "Accessories"],
];

export async function openLink(url: string): Promise<void> {
  if (!/^https:\/\//.test(url)) return toast("That link can't be opened");
  if (onMobile) await kit("open_url", { url }).catch(() => toast("Couldn't open the link"));
  else window.open(url, "_blank", "noopener");
}

register("resources", (arg) => {
  const want = arg as { category?: string | null; id?: string | null } | undefined;
  let filter = want?.category ?? "all";
  let list: Resource[] | null = null;
  return {
    async render() {
      if (!list) list = await resources().catch(() => []);
      const cats = CATEGORIES.filter(([k]) => list!.some((r) => r.category === k));
      if (filter !== "all" && !cats.some(([k]) => k === filter)) filter = "all";
      const shown = list.filter((r) => filter === "all" || r.category === filter).sort((a, b) => Number(b.id === want?.id) - Number(a.id === want?.id));
      return `
        <div class="topbar"><button class="icon-btn back" data-close aria-label="Back">${icon.back}</button><h1 class="h1 grow" style="font-size:26px">Recommended</h1></div>
        <div class="scroll">
          <p class="small muted" style="line-height:1.45;margin:0 4px">Products we think can help with your health and fitness. Some links are affiliate links: FitTogether may earn a commission if you buy, at no extra cost to you.</p>
          ${cats.length > 1 ? `<div class="chips">${[["all", "All"], ...cats].map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${filter === k}">${esc(l)}</button>`).join("")}</div>` : ""}
          ${
            shown.length
              ? shown
                  .map(
                    (r) => `<section class="card resource">
                      ${r.image_url ? `<img src="${esc(r.image_url)}" alt="" loading="lazy">` : `<span class="ph"></span>`}
                      <div class="grow" style="min-width:0">
                        <div class="tiny muted" style="font-weight:700">${esc(CATEGORIES.find(([k]) => k === r.category)?.[1] ?? "")}</div>
                        <div style="font-size:16px;font-weight:800;margin-top:2px">${esc(r.name)}</div>
                        ${r.description ? `<p class="small muted" style="line-height:1.4;margin:4px 0 0">${esc(r.description)}</p>` : ""}
                        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px">
                          ${r.affiliate_url ? `<button class="pill-btn" data-go="${esc(r.id)}">View product</button>` : ""}
                          ${r.discount_code ? `<button class="code-btn" data-code="${esc(r.discount_code)}" aria-label="Copy code ${esc(r.discount_code)}">Code: ${esc(r.discount_code)}</button>` : ""}
                        </div>
                      </div>
                    </section>`,
                  )
                  .join("")
              : `<div class="card empty"><h2 class="display" style="font-size:20px">Coming soon</h2><p class="muted small">We're picking products we can stand behind. Check back soon.</p></div>`
          }
          <p class="fine" style="margin:0 6px">Recommendations are general information, not medical advice. Check with your doctor before taking supplements.</p>
        </div>`;
    },
    bind(r) {
      $$(r, "[data-close]").forEach((b) => b.addEventListener("click", close));
      $$(r, "[data-f]").forEach((b) =>
        b.addEventListener("click", () => {
          filter = b.dataset.f!;
          void refresh();
        }),
      );
      $$(r, "[data-go]").forEach((b) =>
        b.addEventListener("click", () => {
          const item = list?.find((x) => x.id === b.dataset.go);
          if (!item?.affiliate_url) return;
          track("resource_open", { category: item.category });
          void openLink(item.affiliate_url);
        }),
      );
      $$(r, "[data-code]").forEach((b) =>
        b.addEventListener("click", async () => {
          await navigator.clipboard?.writeText(b.dataset.code!).catch(() => {});
          toast(`Copied ${b.dataset.code}`);
        }),
      );
    },
  };
});
