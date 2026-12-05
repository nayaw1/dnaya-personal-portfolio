import json, subprocess, time, base64, urllib.request, os, sys, threading, http.server, functools
import websocket
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..'))
OUT=os.path.dirname(os.path.abspath(__file__))
h=functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT)
h.log_message=lambda *a:None
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8766),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
chrome=subprocess.Popen(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--remote-debugging-port=9334','--user-data-dir=/tmp/cm-prof','--hide-scrollbars','--no-first-run','about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(3)
tab=[t for t in json.load(urllib.request.urlopen('http://127.0.0.1:9334/json')) if t['type']=='page'][0]
ws=websocket.create_connection(tab['webSocketDebuggerUrl'],max_size=None)
n=0
def cmd(m,**p):
    global n; n+=1; ws.send(json.dumps({'id':n,'method':m,'params':p}))
    while True:
        r=json.loads(ws.recv())
        if r.get('id')==n: return r.get('result',{})
def ev(js):
    r=cmd('Runtime.evaluate',expression=js,returnByValue=True,awaitPromise=True)
    if 'exceptionDetails' in r: raise Exception(r['exceptionDetails'])
    return r['result'].get('value')
def shot(name):
    d=cmd('Page.captureScreenshot',format='png')['data']; open(os.path.join(OUT,name),'wb').write(base64.b64decode(d))
def load(w,hh,hash_):
    mobile=w<=500
    cmd('Emulation.setDeviceMetricsOverride',width=w,height=hh,deviceScaleFactor=1,mobile=mobile)
    cmd('Page.navigate',url='http://127.0.0.1:8766/index.html'+hash_)
    for _ in range(80):
        time.sleep(.25)
        if ev("document.readyState==='complete' && !document.getElementById('preloader')"): break
    time.sleep(1.5)
PLATES={'Half-drawn face':'plate-digital-illustration','Creative personal portfolio (desktop & mobile)':'plate-interactive-portfolio','Calculator':'plate-cloud-calculator'}
fails=[]
def chk(c,msg):
    print(('PASS ' if c else 'FAIL ')+msg)
    if not c: fails.append(msg)
OV="""(()=>{const d=document.documentElement;const r=e=>e.getBoundingClientRect();
const sel=%s;const els=[...document.querySelectorAll(sel)].filter(e=>e.offsetParent);
let ov=[];for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){const a=els[i],b=els[j];if(a.contains(b)||b.contains(a))continue;const x=r(a),y=r(b);
if(x.width&&y.width&&x.left<y.right-2&&y.left<x.right-2&&x.top<y.bottom-2&&y.top<x.bottom-2)ov.push(a.className+'|'+b.className)}
const f=document.querySelector('%s');const fr=r(f);const out=els.filter(e=>{const q=r(e);return q.right>innerWidth+1||q.left<-1}).length;
return {hov:d.scrollWidth>d.clientWidth,ov,out,scroll:f.scrollHeight-f.clientHeight,vh:innerHeight}})()"""
WHO=OV%(json.dumps('#page-about .resume-intro-title,#page-about .resume-item,#page-about .skill-category,#page-about .learning-note,#page-about .project-checklist,#page-about .resume-edu-block'),'#page-about .page-face')
NXT=OV%(json.dumps('#page-contact .contact-info,#page-contact .contact-methods,#page-contact .cta-button,#page-contact .section-title'),'#page-contact .page-face')
BOT="""(()=>{const f=document.querySelector('#page-about .page-face');const fr=f.getBoundingClientRect();let m=0;f.querySelectorAll('.resume-edu,.resume-timeline,.skill-category,.project-checklist').forEach(e=>m=Math.max(m,e.getBoundingClientRect().bottom));return {contentBottom:Math.round(m),faceBottom:Math.round(fr.bottom),vh:innerHeight}})()"""
for w,hh in [(1280,650),(1440,790),(1440,900),(1920,1080),(2560,1440),(390,844)]:
    mob=w<=1200
    load(w,hh,'#about')
    if mob: ev("document.getElementById('about').scrollIntoView()"); time.sleep(.5)
    else: chk(ev('__book.current')==1,f'{w}: who-i-am current')
    r=ev(WHO); print(w,'WHO',r,ev(BOT) if not mob else '')
    chk(not r['hov'] and not r['ov'] and r['out']==0,f'{w}x{hh}: who no overflow/overlap')
    if not mob: print('  scroll',r['scroll'])
    shot(f'who-{w}x{hh}.png')
    if mob:
        ev("document.querySelector('.project-checklist').scrollIntoView()");time.sleep(.5);shot(f'who-checklist-{w}x{hh}.png')
    load(w,hh,'#contact')
    if mob: ev("document.getElementById('contact').scrollIntoView()"); time.sleep(.5)
    else: chk(ev('__book.current')==3,f'{w}: next current')
    r=ev(NXT); print(w,'NEXT',r)
    chk(not r['hov'] and not r['ov'] and r['out']==0 and r['scroll']<=2,f'{w}x{hh}: next no overflow/overlap/scroll')
    time.sleep(2); shot(f'next-{w}x{hh}.png')
    for txt,pid in PLATES.items():
        load(w,hh,'#about')
        if mob: ev("document.getElementById('about').scrollIntoView()")
        ev(f"[...document.querySelectorAll('.checklist a')].find(a=>a.textContent.trim().startsWith({json.dumps(txt.split(' (')[0])})).click()")
        time.sleep(2.2 if not mob else 1)
        info=ev(f"""(()=>{{const p=document.getElementById('{pid}').getBoundingClientRect();const f=document.querySelector('#page-deployments .page-face');const fr=f.getBoundingClientRect();
 return {{cur:window.__book&&__book.current,top:p.top,bottom:p.bottom,ftop:fr.top,fbot:fr.bottom,vh:innerHeight}}}})()""")
        ok=(info['top']<info['vh'] and info['bottom']>0) if mob else (info['cur']==2 and info['top']>=info['ftop']-1 and info['top']<info['fbot']-100)
        chk(ok,f'{w}: link "{txt}" -> {pid} {info}')
        if txt.startswith('Creative'): shot(f'link-{pid}-{w}.png')
    if not mob:
        load(w,hh,'#about')
        ev("document.querySelector('.checklist a').focus()")
        cmd('Input.dispatchKeyEvent',type='keyDown',key='Enter',code='Enter',windowsVirtualKeyCode=13,text='\r'); cmd('Input.dispatchKeyEvent',type='keyUp',key='Enter',code='Enter',windowsVirtualKeyCode=13)
        time.sleep(2.2); chk(ev('__book.current')==2,f'{w}: keyboard Enter on link')
        ev('__book.goTo(0)'); time.sleep(2.5); a=ev('__book.current')
        ev('__book.goTo(3)'); time.sleep(3); b=ev('__book.current')
        chk(a==0 and b==3,f'{w}: page turns ({a},{b})')
        ev('document.querySelector("#desktopNav .navLinks a[href=\'#deployments\']").click()'); time.sleep(2); chk(ev('__book.current')==2,f'{w}: nav turn')
        ev("document.getElementById('openContact')&&0")
print('FAILS:',fails)
chrome.kill()
