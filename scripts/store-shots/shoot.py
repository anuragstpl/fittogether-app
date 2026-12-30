#!/usr/bin/env python3
"""Store screenshots of FitTogether's real screens with a made-up crew.

The screens come from `vite build --mode demo` (src/demo-supa.ts instead of Supabase); the
engine is the real one, run through crates/fittogether-core/examples/bridge.rs. A small
stand-in for Tauri's bridge answers the native calls (safe areas, steps).

  npx vite build --mode demo --outDir dist-demo
  cargo build --release --example bridge --manifest-path crates/fittogether-core/Cargo.toml
  python3 scripts/store-shots/shoot.py            # raw shots in store-shots/out/raw
"""
import http.server, json, os, socketserver, subprocess, sys, threading
from functools import partial
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "scripts", "store-shots", "out", "raw")
os.makedirs(OUT, exist_ok=True)

bridge = subprocess.Popen([os.path.join(ROOT, "crates/fittogether-core/target/release/examples/bridge")],
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
lock = threading.Lock()

def engine(cmd, args):
    with lock:
        bridge.stdin.write(f"{cmd}\t{json.dumps(args)}\n")
        bridge.stdin.flush()
        return bridge.stdout.readline()

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

srv = socketserver.TCPServer(("127.0.0.1", 0), partial(Quiet, directory=os.path.join(ROOT, "dist-demo")))
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

SHIM = """
(() => {
  let next = 1;
  const callbacks = {};
  window.isTauri = true;
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
    transformCallback(cb, once) { const id = next++; callbacks[id] = cb; window['_' + id] = cb; return id; },
    unregisterCallback(id) { delete callbacks[id]; },
    convertFileSrc: (p) => p,
    async invoke(cmd, args) {
      if (cmd.startsWith('plugin:')) {
        if (cmd === 'plugin:mobilekit|get_layout') return { top: 62, bottom: 34, banner: 0 };
        if (cmd === 'plugin:mobilekit|steps_today') return { steps: 6420, available: true };
        if (cmd.startsWith('plugin:notification|is_permission_granted')) return true;
        if (cmd.startsWith('plugin:notification|request_permission')) return 'granted';
        return null;
      }
      const r = await fetch('http://engine.local/' + cmd, { method: 'POST', body: JSON.stringify(args || {}) });
      const j = await r.json();
      if ('error' in j) throw j.error;
      return j.ok;
    },
  };
  localStorage.setItem('ft-minutes', '30');
})();
"""

shots = []

def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={"width": 440, "height": 956}, device_scale_factor=3, is_mobile=True, has_touch=True,
                            user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148")
        ctx.add_init_script(SHIM)
        def route(r):
            cmd = r.request.url.rsplit("/", 1)[1]
            r.fulfill(status=200, content_type="application/json", body=engine(cmd, json.loads(r.request.post_data or "{}")),
                      headers={"Access-Control-Allow-Origin": "*"})
        ctx.route("http://engine.local/**", route)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))

        def shot(name):
            page.wait_for_timeout(900)
            page.screenshot(path=os.path.join(OUT, f"{name}.png"))
            shots.append(name)

        page.goto(f"http://127.0.0.1:{port}/")
        page.wait_for_selector("nav.nav", timeout=15000)
        shot("1-today")
        page.click("[data-nav=crew]"); page.wait_for_timeout(600); shot("2-crew")
        page.click("[data-nav=plan]"); page.wait_for_timeout(600); shot("3-plan")
        page.click("[data-nav=foryou]"); page.wait_for_timeout(600); shot("4-foryou")
        page.click("[data-nav=today]"); page.wait_for_timeout(600)
        page.click("#start"); page.wait_for_timeout(1200)
        shot("5-workout")
        page.goto(f"http://127.0.0.1:{port}/"); page.wait_for_selector("nav.nav")
        page.click("#rings"); page.wait_for_timeout(1000)
        page.click("[data-r=month]"); page.wait_for_timeout(800); shot("6-progress")
        page.goto(f"http://127.0.0.1:{port}/"); page.wait_for_selector("nav.nav")
        page.click("[data-nav=crew]"); page.wait_for_timeout(600)
        inv = page.query_selector("#invite")
        if inv: inv.click(); page.wait_for_timeout(800); shot("7-invite")
        print(json.dumps({"shots": shots, "errors": errors[:10]}))
        b.close()

try:
    main()
finally:
    bridge.kill(); srv.shutdown()
