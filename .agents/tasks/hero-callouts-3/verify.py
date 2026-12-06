# usage: python3 verify.py  (needs `python3 -m http.server 8765` at repo root)
import json,time,base64,subprocess,urllib.request,websocket,os
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
out=os.path.join(os.path.dirname(__file__),"shots");os.makedirs(out,exist_ok=True)
SIZES=[(1280,650),(1440,790),(1440,900),(1512,982),(1920,1080),(2560,1440),(390,844)]
JS=r"""(async()=>{
const R=e=>{const b=e.getBoundingClientRect();return {l:b.left,t:b.top,r:b.right,b:b.bottom}};
const ov=(a,b)=>a.l<b.r-.5&&a.r>b.l+.5&&a.t<b.b-.5&&a.b>b.t+.5;
const tight=e=>{const g=document.createRange();g.selectNodeContents(e);return R(g)};
const port=document.querySelector('#desktopHero .hero-portrait'),img=port.querySelector('img'),pr=R(port),ir=R(img);
const im=new Image();im.src=img.src;await im.decode();
const cv=document.createElement('canvas');cv.width=im.naturalWidth;cv.height=im.naturalHeight;const cx=cv.getContext('2d');cx.drawImage(im,0,0);
const alphaAt=(x,y)=>{const u=Math.round((x-ir.l)/(ir.r-ir.l)*cv.width),v=Math.round((y-ir.t)/(ir.b-ir.t)*cv.height);if(u<0||v<0||u>=cv.width||v>=cv.height)return 0;return cx.getImageData(u,v,1,1).data[3]};
const id=cx.getImageData(0,0,cv.width,cv.height).data;
const sx=cv.width/(ir.r-ir.l),sy=cv.height/(ir.b-ir.t);
const opaque=(x,y)=>{const u=Math.round((x-ir.l)*sx),v=Math.round((y-ir.t)*sy);if(u<0||v<0||u>=cv.width||v>=cv.height)return false;return id[(v*cv.width+u)*4+3]>40};
const dist=(x,y,R)=>{let best=1e9;for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const d=Math.hypot(dx,dy);if(d<best&&opaque(x+dx,y+dy))best=d}return best};
const o={sw:document.documentElement.scrollWidth,iw:innerWidth,port:pr,arrows:{}};
const rows=[...document.querySelectorAll('#desktopHero .legend-row')];
const notes={coder:tight(rows[0]),creator:tight(rows[1])};
const title=tight(document.querySelector('#desktopTitle')),cap=tight(document.querySelector('#desktopHero .sketch-note'));
const boxes={title,cap,noteCoder:notes.coder,noteCreator:notes.creator};
const ph=pr.b-pr.t;o.ph=ph;o.scale=ph/480;
for(const k of ['coder','creator']){
 const svg=document.querySelector('.callout-arrow-'+k),m=svg.getScreenCTM();
 const p=svg.querySelector('path'),L=p.getTotalLength();
 const q0=p.getPointAtLength(L);const tip={x:m.a*q0.x+m.e,y:m.d*q0.y+m.f};
 let l=1e9,t=1e9,r=-1e9,b=-1e9,minD=1e9,inside=false;
 for(const q of svg.querySelectorAll('path')){const n=q.getTotalLength();for(let i=0;i<=60;i++){const w=q.getPointAtLength(n*i/60);const X=m.a*w.x+m.e,Y=m.d*w.y+m.f;l=Math.min(l,X);r=Math.max(r,X);t=Math.min(t,Y);b=Math.max(b,Y);if(opaque(X,Y))inside=true;minD=Math.min(minD,dist(X,Y,70))}}
 const fx=(tip.x-pr.l)/(pr.r-pr.l);
 o.arrows[k]={tip,tipGap:dist(tip.x,tip.y,70),minGap:minD,overlapsOpaque:inside,correctHalf:k==='coder'?fx<.5:fx>.5,tipFrac:[+fx.toFixed(3),+((tip.y-pr.t)/ph).toFixed(3)]};
 boxes['arrow'+k]={l,t,r,b};
 const w0=p.getPointAtLength(0);const tail={x:m.a*w0.x+m.e,y:m.d*w0.y+m.f};
 const dd=document.querySelector(k==='coder'?'.heroP':'.heroP2');const tn=k==='coder'?dd.querySelector('button'):[...dd.childNodes].filter(n=>n.nodeType===3).pop();
 const rg=document.createRange();rg.selectNodeContents(tn);const rr=rg.getBoundingClientRect();
 o.arrows[k].tailDx=+(tail.x-(k==='coder'?rr.right:rr.left)).toFixed(1);o.arrows[k].tailDy=+(tail.y-rr.bottom).toFixed(1);o.arrows[k].tailInText=tail.y>=rr.bottom-2&&tail.y<=rr.bottom+14;
}
o.overlaps=[];const ks=Object.keys(boxes);
for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++){
 // an arrow starts under its own note; allow only own note/arrow adjacency via 1px tolerance already
 if(ks[i].startsWith('note')&&ks[j]==='arrow'+ks[i].slice(4).toLowerCase())continue;
 if(ov(boxes[ks[i]],boxes[ks[j]]))o.overlaps.push(ks[i]+'x'+ks[j])}
o.boxes=boxes;return JSON.stringify(o)})()"""
p=subprocess.Popen([C,"--headless=new","--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--hide-scrollbars","--remote-allow-origins=*","--remote-debugging-port=9344","--window-size=1280,720","about:blank"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(3)
tab=[t for t in json.load(urllib.request.urlopen("http://localhost:9344/json")) if t["type"]=="page"][0]
ws=websocket.create_connection(tab["webSocketDebuggerUrl"],timeout=90);n=0
def cmd(m,**a):
    global n;n+=1;ws.send(json.dumps({"id":n,"method":m,"params":a}))
    while True:
        r=json.loads(ws.recv())
        if r.get("id")==n:return r.get("result",{})
def ev(j):return cmd("Runtime.evaluate",expression=j,returnByValue=True,awaitPromise=True).get("result",{}).get("value")
for W,H in SIZES:
    cmd("Emulation.setDeviceMetricsOverride",width=W,height=H,deviceScaleFactor=1,mobile=W<600)
    cmd("Page.navigate",url="http://localhost:8765/index.html");time.sleep(2)
    ev("localStorage.removeItem('dw_mode')");cmd("Page.navigate",url="http://localhost:8765/index.html");time.sleep(7)
    ev("document.getElementById('preloader')?.remove()");time.sleep(4)
    print(f"== {W}x{H}")
    if W<600:
        print(" mobile hscroll",ev("document.documentElement.scrollWidth>innerWidth"))
    else:
        r=json.loads(ev(JS))
        print(" hscroll",r['sw']>r['iw'],"overlaps",r['overlaps'])
        sc=r['scale'];print(" scale %.3f gap range %.1f-%.1f"%(sc,8*sc,16*sc))
        for k,v in r['arrows'].items():print(" ",k,"tailDx",v["tailDx"],"tailDy",v["tailDy"],"inText",v["tailInText"],"tipFrac",v['tipFrac'],"tipGap %.1f minGap %.1f"%(v['tipGap'],v['minGap']),"overlapsOpaque",v['overlapsOpaque'],"half",v['correctHalf'])
    open(f"{out}/{W}x{H}.png","wb").write(base64.b64decode(cmd("Page.captureScreenshot",format="png")["data"]))
ws.close();p.terminate()
