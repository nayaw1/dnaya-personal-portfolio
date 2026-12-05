import json, subprocess, time, base64, urllib.request, os, sys, threading, http.server, functools
import websocket
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..'))
OUT=os.path.dirname(os.path.abspath(__file__))
h=functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT)
h.log_message=lambda *a:None
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8765),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
chrome=subprocess.Popen(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--remote-debugging-port=9333','--user-data-dir=/tmp/wnc-prof','--hide-scrollbars','--no-first-run','about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(3)
tab=[t for t in json.load(urllib.request.urlopen('http://127.0.0.1:9333/json')) if t['type']=='page'][0]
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
    cmd('Page.navigate',url='http://127.0.0.1:8765/index.html'+hash_)
    for _ in range(80):
        time.sleep(.25)
        if ev("document.readyState==='complete' && !document.getElementById('preloader')"): break
    time.sleep(1.5)
PLATES={'Half-drawn face':'plate-digital-illustration','Creative personal portfolio (desktop & mobile)':'plate-interactive-portfolio','Calculator':'plate-cloud-calculator'}
fails=[]
def chk(c,msg):
    print(('PASS ' if c else 'FAIL ')+msg)
    if not c: fails.append(msg)
CHECK_JS="""(()=>{const r=e=>e.getBoundingClientRect();const d=document.documentElement;
const cm=r(document.querySelector('.contact-main')),cl=r(document.querySelector('.project-checklist'));
const ov=!(cm.right<=cl.left+1||cl.right<=cm.left+1||cm.bottom<=cl.top+1||cl.bottom<=cm.top+1);
const face=document.querySelector('#page-contact .page-face');
const items=[...document.querySelectorAll('.checklist li')].map(r);
const inside=items.every(i=>i.right<=window.innerWidth+1&&i.left>=0);
return {hov:d.scrollWidth>d.clientWidth||document.body.scrollWidth>d.clientWidth,ov,faceScroll:face.scrollHeight-face.clientHeight,inside,
 cl:[cl.left,cl.top,cl.right,cl.bottom].map(Math.round),cm:[cm.left,cm.top,cm.right,cm.bottom].map(Math.round),vh:innerHeight}})()"""
for w,hh in [(1280,650),(1440,900),(1920,1080),(2560,1440),(390,844)]:
    load(w,hh,'#contact')
    mob=w<=1200
    if not mob: chk(ev('__book.current')==3,f'{w}: deep link lands on What\'s Next')
    else: ev("document.getElementById('contact').scrollIntoView()"); time.sleep(.5)
    res=ev(CHECK_JS); print(w,res)
    if not mob: print('  baseline w/o checklist:',ev("(()=>{const c=document.querySelector('.project-checklist');c.style.display='none';const f=document.querySelector('#page-contact .page-face');const v=f.scrollHeight-f.clientHeight;c.style.display='';return v})()"))
    chk(not res['hov'],f'{w}: no horizontal overflow'); chk(not res['ov'],f'{w}: checklist does not overlap contact'); chk(res['inside'],f'{w}: items inside viewport')
    if not mob: print('  scroll needed px:',res['faceScroll'])
    shot(f'whats-next-{w}x{hh}.png')
    if not mob:
        chk(res['faceScroll']<=2,f'{w}: What\'s Next fits without scrolling')
    # links
    for txt,pid in PLATES.items():
        load(w,hh,'#contact')
        if mob: ev("document.getElementById('contact').scrollIntoView()")
        ev(f"[...document.querySelectorAll('.checklist a')].find(a=>a.textContent.trim().startsWith({json.dumps(txt.split(' (')[0])})).click()")
        time.sleep(2.2 if not mob else 1)
        info=ev(f"""(()=>{{const p=document.getElementById('{pid}').getBoundingClientRect();const f=document.querySelector('#page-deployments .page-face');const fr=f.getBoundingClientRect();
 return {{cur:window.__book&&__book.current,top:p.top,bottom:p.bottom,ftop:fr.top,fbot:fr.bottom,vh:innerHeight}}}})()""")
        if mob: ok=info['top']<info['vh'] and info['bottom']>0
        else: ok=info['cur']==2 and info['top']>=info['ftop']-1 and info['top']<info['fbot']-100
        chk(ok,f'{w}: link "{txt}" -> {pid} {info}')
        if txt.startswith('Creative') or txt.startswith('Half'): shot(f'link-{pid}-{w}.png')
    if not mob:
        # keyboard: tab to link and press Enter
        load(w,hh,'#contact')
        ev("document.querySelector('.checklist a').focus()")
        cmd('Input.dispatchKeyEvent',type='keyDown',key='Enter',code='Enter',windowsVirtualKeyCode=13,text='\r'); cmd('Input.dispatchKeyEvent',type='keyUp',key='Enter',code='Enter',windowsVirtualKeyCode=13)
        time.sleep(2.2); chk(ev('__book.current')==2,f'{w}: keyboard Enter on link turns to What I Build')
        # page turns still work
        ev('__book.goTo(0)'); time.sleep(2.5); a=ev('__book.current')
        ev('__book.goTo(3)'); time.sleep(3); b=ev('__book.current')
        chk(a==0 and b==3,f'{w}: page turns work ({a},{b})')
        ev('document.querySelector("#desktopNav .navLinks a[href=\'#deployments\']").click()'); time.sleep(2); chk(ev('__book.current')==2,f'{w}: nav link turn')
print('FAILS:',fails)
chrome.kill()
