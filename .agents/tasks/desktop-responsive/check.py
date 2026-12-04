# usage: python3 check.py <outprefix> [W H ...]  (needs `python3 -m http.server 8765` at repo root)
import sys, json, time, base64, subprocess, urllib.request, websocket, os
C = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SIZES = [(1280,720),(1366,768),(1440,900),(1440,790),(1512,982),(1536,864),(1680,1050),(1728,1117),(1920,1080),(2560,1440),(1280,650),(1263,650),(390,844)]
if len(sys.argv) > 3: SIZES = [(int(sys.argv[i]), int(sys.argv[i+1])) for i in range(2, len(sys.argv), 2)]
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
CHECK = r"""(()=>{const R=s=>{const e=document.querySelector(s);if(!e||!e.offsetParent&&getComputedStyle(e).position!=='fixed')return null;const b=e.getBoundingClientRect();return {l:b.left,t:b.top,r:b.right,b:b.bottom}};
const o={sw:document.documentElement.scrollWidth,iw:innerWidth,bsw:document.body.scrollWidth,mode:document.documentElement.dataset.mode};
const f=document.querySelector('.page:not(.is-turned) .page-face');if(f){o.faceScroll=f.scrollHeight-f.clientHeight;o.faceFit=[f.scrollHeight,f.clientHeight]}
const names=['title','port','stage','canvas','noteL','noteR','cap'];const sel=['#desktopTitle','#hero .hero-portrait','#hero .sketch-stage','#hero .sketch-stage canvas','#hero .legend-row:first-child','#hero .legend-row:last-child','#hero .sketch-note'];
const rs={};names.forEach((n,i)=>rs[n]=R(sel[i]));o.rects=rs;
// text-tight rects for notes and title
const tight=(el)=>{if(!el)return null;const g=document.createRange();g.selectNodeContents(el);const b=g.getBoundingClientRect();return {l:b.left,t:b.top,r:b.right,b:b.bottom}};
const tt=tight(document.querySelector('#desktopTitle'));
const nl=document.querySelector('#hero .legend-row:first-child'),nr=document.querySelector('#hero .legend-row:last-child'),cp=document.querySelector('#hero .sketch-note');
const tl=tight(nl),tr=tight(nr),tc=tight(cp);
const mode=o.mode==='creator'?'stage':'port';const P=rs[mode];
const ov=(a,b)=>a&&b&&a.l<b.r-0.5&&a.r>b.l+0.5&&a.t<b.b-0.5&&a.b>b.t+0.5;
o.overlaps=[];const items={title:tt,noteL:tl,noteR:tr,cap:tc,port:P};const ks=Object.keys(items);
for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++){if(ov(items[ks[i]],items[ks[j]]))o.overlaps.push(ks[i]+'x'+ks[j])}
const sp=document.getElementById('spiral');const sb=sp&&sp.getBoundingClientRect();
const pg=document.querySelector('.page:not(.is-turned) .page-face');const pb=pg.getBoundingClientRect();
o.spiralBottom=sb&&sb.bottom;o.pageTop=pb.top;o.pageBottom=pb.bottom;
o.topClear=P? +(P.t-(sb?sb.bottom:0)).toFixed(1):null; o.items=items;o.portBottomGap=P?+(pb.bottom-P.b).toFixed(1):null;
if(tt&&sb&&tt.t<sb.bottom)o.overlaps.push('titlexspiral');
o.hscroll=o.sw>o.iw;
const w=document.getElementById('walker');if(w){const b=w.getBoundingClientRect();o.walker=[b.left+b.width/2,b.top+b.height/2];}
const ls=[...document.querySelectorAll('#desktopNav .navLinks a')].map(a=>{const b=a.getBoundingClientRect();return [b.left,b.right]});o.links=ls;
return JSON.stringify(o)})()"""
p = subprocess.Popen([C,"--headless=new","--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--hide-scrollbars","--remote-allow-origins=*","--remote-debugging-port=9334","--window-size=1280,720","about:blank"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(3)
tab=[t for t in json.load(urllib.request.urlopen("http://localhost:9334/json")) if t["type"]=="page"][0]
ws=websocket.create_connection(tab["webSocketDebuggerUrl"],timeout=90); n=0
def cmd(m,**a):
    global n; n+=1; ws.send(json.dumps({"id":n,"method":m,"params":a}))
    while True:
        r=json.loads(ws.recv())
        if r.get("id")==n: return r.get("result",{})
def ev(js): return cmd("Runtime.evaluate",expression=js,returnByValue=True,awaitPromise=True).get("result",{}).get("value")
def shot(name): open(f"{out}/{name}.png","wb").write(base64.b64decode(cmd("Page.captureScreenshot",format="png")["data"]))
for W,H in SIZES:
    cmd("Emulation.setDeviceMetricsOverride",width=W,height=H,deviceScaleFactor=1,mobile=W<600)
    cmd("Page.navigate",url="http://localhost:8765/index.html"); time.sleep(2)
    ev("localStorage.removeItem('dw_mode')"); cmd("Page.navigate",url="http://localhost:8765/index.html"); time.sleep(6)
    ev("document.getElementById('preloader')?.remove()"); time.sleep(1)
    print(f"== {W}x{H}")
    if W<600:
        print(" mobile sw",ev("document.documentElement.scrollWidth")); shot(f"mobile-{W}"); continue
    for i,name in enumerate(["hero","who-i-am","what-i-build","whats-next"]):
        if i: ev(f"__book.goTo({i})"); time.sleep(1.8)
        r=json.loads(ev(CHECK)); shot(f"{W}x{H}-creator-{name}")
        if i==0:
            print(" hero", json.dumps({k:r[k] for k in ['hscroll','overlaps','topClear','portBottomGap','faceScroll','spiralBottom']}), "port",r['rects']['port'])
            print("  walker",r.get('walker'),"expected-rest-x",r['links'][0][0]-32,"nav-right-gap")
        else: print(" ",name,"hscroll",r['hscroll'],"faceScroll",r['faceScroll'],r['faceFit'])
ws.close(); p.terminate()
