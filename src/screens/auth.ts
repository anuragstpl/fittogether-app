// Welcome, the 6-digit email code, password sign-in, and Google / Apple.
import { SIGN_IN } from "../config";
import { addPluginListener } from "@tauri-apps/api/core";
import { kit, onMobile, platform } from "../native";
import { state, open, register } from "../state";
import { appleSignIn, googleSignIn, passwordSignIn, passwordSignUp, sendCode, verifyCode, words } from "../supa";
import { $, $$, busy, esc, icon, logo, sheet, toast } from "../ui";
import { afterSignIn } from "../flow";

const validEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim());

register("welcome", () => ({
  render: () => `
    <div class="hero">
      <div class="brand">${logo}<span>FitTogether</span></div>
      <svg width="300" height="207" viewBox="0 0 342 236" role="img" aria-label="Progress rings with friends around them" style="display:block;margin:8px auto 0">
        <circle cx="171" cy="118" r="92" fill="none" stroke="#1f7c77" stroke-width="16"/><circle cx="171" cy="118" r="70" fill="none" stroke="#1f7c77" stroke-width="16"/><circle cx="171" cy="118" r="48" fill="none" stroke="#1f7c77" stroke-width="16"/>
        <circle cx="171" cy="118" r="92" fill="none" stroke="#ffd166" stroke-width="16" stroke-linecap="round" stroke-dasharray="450 578" transform="rotate(-90 171 118)"/>
        <circle cx="171" cy="118" r="70" fill="none" stroke="#ff7a59" stroke-width="16" stroke-linecap="round" stroke-dasharray="300 440" transform="rotate(-90 171 118)"/>
        <circle cx="171" cy="118" r="48" fill="none" stroke="#8fe3c6" stroke-width="16" stroke-linecap="round" stroke-dasharray="240 302" transform="rotate(-90 171 118)"/>
        <circle cx="40" cy="52" r="22" fill="#ff7a59"/><circle cx="304" cy="44" r="22" fill="#7cc4ff"/><circle cx="28" cy="184" r="22" fill="#ffc94d"/><circle cx="312" cy="178" r="22" fill="#b3a6ff"/>
        <path d="M62 60 Q 100 80 112 92M282 52 Q 248 70 236 86M50 178 Q 84 166 100 156M290 172 Q 256 164 242 154" fill="none" stroke="#6fb3ad" stroke-width="2" stroke-dasharray="3 5"/>
      </svg>
      <h1 class="display" style="font-size:40px;line-height:1.02;letter-spacing:-1.2px;margin-top:10px">Get fit,<br><span style="color:var(--sun)">together.</span></h1>
      <p style="margin-top:10px;font-size:15px;line-height:1.45;color:var(--on-teal)">Plan workouts with friends, see each other's progress every day, and get meals that fit your health.</p>
    </div>
    <div class="scroll" style="padding:20px 24px calc(18px + var(--bottom))">
      <form id="email-form" class="field" novalidate>
        <span>Email</span>
        <input id="email" class="input" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" value="${esc(state.email)}">
        <button class="btn" type="submit" id="send">Email me a 6-digit code ${icon.arrow}</button>
      </form>
      ${
        SIGN_IN.google || (SIGN_IN.apple && platform === "ios")
          ? `<div style="display:flex;align-items:center;gap:12px;color:var(--muted2);font-size:13px;margin:4px 0"><span style="flex:1;height:1px;background:#e5ddd0"></span>or continue with<span style="flex:1;height:1px;background:#e5ddd0"></span></div>
             <div style="display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:10px">
               ${SIGN_IN.apple && platform === "ios" ? `<div id="apple" style="height:50px;border-radius:14px" aria-label="Continue with Apple"></div>` : ""}
               ${SIGN_IN.google ? `<button class="btn outline" id="google" style="height:50px">Google</button>` : ""}
             </div>`
          : ""
      }
      ${SIGN_IN.password ? `<button class="link" id="pw">Sign in with a password instead</button>` : ""}
      <div style="flex:1"></div>
      <p class="fine" style="text-align:center;margin:0 8px">By continuing you agree to the <a href="https://anuragstpl.github.io/fittogether/terms/">Terms</a> and <a href="https://anuragstpl.github.io/fittogether/privacy/">Privacy Policy</a>. Your health details are only ever visible to you.</p>
    </div>`,
  bind(root) {
    const email = $<HTMLInputElement>(root, "#email");
    $(root, "#email-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = email.value.trim().toLowerCase();
      if (!validEmail(v)) return toast("Enter your email address");
      state.email = v;
      const ok = await busy($(root, "#send"), () => sendCode(v), words);
      if (ok !== undefined) void open("verify");
    });
    $(root, "#google")?.addEventListener("click", (e) => busy(e.currentTarget as HTMLButtonElement, async () => {
      await googleSignIn();
      await afterSignIn();
    }, words));
    const slot = root.querySelector<HTMLElement>("#apple");
    if (slot && onMobile) placeAppleButton(slot);
    $(root, "#pw")?.addEventListener("click", () => passwordSheet(email.value.trim()));
  },
}));

/** Apple's own button (drawn by iOS) sits over the empty slot on the welcome screen. It hides
 *  while the keyboard or a sheet is up and goes away when the screen does. */
function placeAppleButton(slot: HTMLElement): void {
  let shown = false;
  let signingIn = false;
  const app = document.getElementById("app")!;
  const place = () => {
    if (!document.contains(slot)) {
      stop();
      return;
    }
    const covered = !!app.querySelector(".sheet") || document.activeElement?.tagName === "INPUT" || signingIn;
    const r = slot.getBoundingClientRect();
    const show = !covered && r.width > 0 && r.bottom > 0 && r.top < innerHeight;
    if (!show && !shown) return;
    shown = show;
    kit("apple_button", show ? { show, x: r.left, y: r.top, width: r.width, height: r.height, radius: 14 } : { show: false }).catch(() => {});
  };
  const observer = new MutationObserver(() => requestAnimationFrame(place));
  observer.observe(app, { childList: true, subtree: true });
  const onFocus = () => setTimeout(place, 50);
  addEventListener("resize", place);
  document.addEventListener("focusin", onFocus);
  document.addEventListener("focusout", onFocus);
  slot.closest(".scroll")?.addEventListener("scroll", place, { passive: true });
  let unlisten: (() => void) | null = null;
  void addPluginListener("mobilekit", "appleButton", async () => {
    if (signingIn) return;
    signingIn = true;
    place();
    try {
      const r = await appleSignIn();
      await afterSignIn(r.givenName);
    } catch (e) {
      if (!String(e).includes("cancelled")) toast(words(e));
    } finally {
      signingIn = false;
      place();
    }
  }).then((l) => (unlisten = () => void l.unregister()));
  function stop() {
    observer.disconnect();
    removeEventListener("resize", place);
    document.removeEventListener("focusin", onFocus);
    document.removeEventListener("focusout", onFocus);
    unlisten?.();
    if (shown) kit("apple_button", { show: false }).catch(() => {});
    shown = false;
  }
  setTimeout(place, 120);
}

function passwordSheet(prefill: string): void {
  let mode: "in" | "up" = "in";
  sheet(
    `<h2 class="h1" style="font-size:24px" id="pw-title">Sign in</h2>
     <label class="field"><span>Email</span><input class="input" id="pw-email" type="email" autocomplete="email" value="${esc(prefill)}"></label>
     <label class="field"><span>Password</span><input class="input" id="pw-pass" type="password" autocomplete="current-password" minlength="8"></label>
     <button class="btn" id="pw-go">Sign in</button>
     <div style="display:flex;justify-content:space-between"><button class="link" id="pw-mode" style="padding:8px 0">New here? Create an account</button><button class="link" id="pw-forgot" style="padding:8px 0">Forgot?</button></div>`,
    (el, close) => {
      const title = $(el, "#pw-title");
      const go = $<HTMLButtonElement>(el, "#pw-go");
      const pass = $<HTMLInputElement>(el, "#pw-pass");
      $(el, "#pw-mode").addEventListener("click", () => {
        mode = mode === "in" ? "up" : "in";
        title.textContent = mode === "in" ? "Sign in" : "Create an account";
        go.textContent = mode === "in" ? "Sign in" : "Create account";
        pass.autocomplete = mode === "in" ? "current-password" : "new-password";
        $(el, "#pw-mode").textContent = mode === "in" ? "New here? Create an account" : "Have an account? Sign in";
      });
      // Forgot: sign in with an emailed code instead, then set a new password in Profile.
      $(el, "#pw-forgot").addEventListener("click", async () => {
        const v = $<HTMLInputElement>(el, "#pw-email").value.trim().toLowerCase();
        if (!validEmail(v)) return toast("Enter your email first");
        state.email = v;
        const ok = await busy(null, () => sendCode(v), words);
        if (ok === undefined) return;
        close();
        toast("We emailed you a code. After signing in, set a new password in Profile.", 4500);
        void open("verify");
      });
      go.addEventListener("click", async () => {
        const v = $<HTMLInputElement>(el, "#pw-email").value.trim().toLowerCase();
        if (!validEmail(v)) return toast("Enter your email address");
        if (pass.value.length < 8) return toast("Passwords need at least 8 characters");
        state.email = v;
        await busy(go, async () => {
          if (mode === "in") await passwordSignIn(v, pass.value);
          else if (!(await passwordSignUp(v, pass.value))) {
            // Supabase emailed a code to confirm the address first.
            close();
            void open("verify");
            return;
          }
          close();
          await afterSignIn();
        }, words);
      });
    },
  );
}

register("verify", () => ({
  render: () => `
    <div class="topbar"><button class="icon-btn back" data-back aria-label="Back">${icon.back}</button></div>
    <div class="scroll pad" style="align-items:stretch">
      <div style="width:132px;height:132px;margin:10px auto 0;border-radius:40px;background:var(--teal);display:grid;place-items:center">
        <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true"><rect x="14" y="26" width="68" height="48" rx="10" fill="#fff"/><path d="M16 30l32 24 32-24" fill="none" stroke="#0e6b66" stroke-width="4" stroke-linejoin="round"/><circle cx="74" cy="26" r="13" fill="#ffd166"/><path d="M68 26l4 4 8-8" fill="none" stroke="#16302e" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </div>
      <h1 class="h1 big" style="text-align:center;margin-top:18px">Check your email</h1>
      <p class="muted" style="text-align:center;line-height:1.5">We sent a 6-digit code to<br><b style="color:var(--ink)">${esc(state.email)}</b></p>
      <div class="code-boxes" role="group" aria-label="Six-digit code" style="margin-top:18px">
        ${[0, 1, 2, 3, 4, 5].map((i) => `<input inputmode="numeric" autocomplete="${i === 0 ? "one-time-code" : "off"}" maxlength="${i === 0 ? 6 : 1}" aria-label="Digit ${i + 1}" data-i="${i}">`).join("")}
      </div>
      <div style="display:flex;justify-content:center;gap:6px;font-size:14px;color:var(--muted)"><span>Didn't get it?</span><button class="link" id="resend" style="padding:0;text-decoration:none">Send again</button></div>
      <div style="flex:1"></div>
      <button class="btn" id="go">Verify and continue</button>
      <button class="link" data-back>Use a different email</button>
    </div>`,
  bind(root) {
    const boxes = $$<HTMLInputElement>(root, ".code-boxes input");
    const code = () => boxes.map((b) => b.value).join("");
    const go = $<HTMLButtonElement>(root, "#go");
    const submit = () => {
      if (code().length !== 6) return toast("Enter all 6 digits");
      void busy(go, async () => {
        await verifyCode(state.email, code());
        await afterSignIn();
      }, words);
    };
    boxes.forEach((b, i) => {
      b.addEventListener("input", () => {
        const digits = b.value.replace(/\D/g, "");
        if (digits.length > 1) {
          // pasted or autofilled: spread over the boxes
          digits.slice(0, 6).split("").forEach((d, k) => (boxes[k].value = d));
          boxes[Math.min(digits.length, 5)].focus();
          if (digits.length >= 6) submit();
          return;
        }
        b.value = digits;
        if (digits && i < 5) boxes[i + 1].focus();
        if (code().length === 6) submit();
      });
      b.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !b.value && i > 0) boxes[i - 1].focus();
      });
    });
    setTimeout(() => boxes[0].focus(), 250);
    go.addEventListener("click", submit);
    $(root, "#resend").addEventListener("click", (e) => busy(e.currentTarget as HTMLButtonElement, async () => {
      await sendCode(state.email);
      toast("New code sent");
    }, words));
    $$(root, "[data-back]").forEach((b) => b.addEventListener("click", () => history.back()));
  },
}));
