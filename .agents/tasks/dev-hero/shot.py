# usage: python3 shot.py <width> <height> <prefix>  (needs `python3 -m http.server 8765` at repo root)
import sys, json, time, base64, subprocess, urllib.request, websocket
W, H, pre = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
C = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
p = subprocess.Popen([C, "--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--hide-scrollbars", "--remote-allow-origins=*", "--remote-debugging-port=9333", f"--window-size={W},{H}", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(3)
tab = [t for t in json.load(urllib.request.urlopen("http://localhost:9333/json")) if t["type"] == "page"][0]
ws = websocket.create_connection(tab["webSocketDebuggerUrl"], timeout=60); n = 0
def cmd(m, **a):
    global n; n += 1; ws.send(json.dumps({"id": n, "method": m, "params": a}))
    while True:
        r = json.loads(ws.recv())
        if r.get("id") == n: return r.get("result", {})
def ev(js): return cmd("Runtime.evaluate", expression=js, returnByValue=True, awaitPromise=True).get("result", {}).get("value")
cmd("Emulation.setDeviceMetricsOverride", width=W, height=H, deviceScaleFactor=1, mobile=W < 600)
cmd("Page.navigate", url="http://localhost:8765/index.html"); time.sleep(3)
ev("localStorage.removeItem('dw_mode')"); cmd("Page.navigate", url="http://localhost:8765/index.html"); time.sleep(7)
ev("document.getElementById('preloader')?.remove()")
BOX = """(()=>{const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {disp:getComputedStyle(e).display,box:[b.left,b.top,b.right,b.bottom].map(x=>+x.toFixed(1))}};
const o={mode:document.documentElement.dataset.mode,webgl:!!document.querySelector('.sketch-stage.is-webgl')};
for(const s of ['#desktopTitle','#hero .hero-portrait','#hero .sketch-stage','#hero .sketch-stage canvas','#hero .legend-row:first-child','#hero .legend-row:last-child','#hero .sketch-note','#mobileHero .hero-portrait','#mobileHero .sketch-stage','#mobileHero .sketch-stage canvas'])o[s]=r(s);return JSON.stringify(o)})()"""
for i, name in enumerate(["creator", "developer"]):
    if i: ev("document.getElementById('modeToggle').click()"); time.sleep(5)
    print(name, ev(BOX))
    open(f"{pre}-{name}-{W}.png", "wb").write(base64.b64decode(cmd("Page.captureScreenshot", format="png")["data"]))
ws.close(); p.terminate()
