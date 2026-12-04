# resize + page-turn + walker position checks (needs http.server 8765)
import json,time,subprocess,urllib.request,websocket
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
p=subprocess.Popen([C,"--headless=new","--no-sandbox","--remote-allow-origins=*","--remote-debugging-port=9337","--window-size=1280,720","about:blank"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(3)
tab=[t for t in json.load(urllib.request.urlopen("http://localhost:9337/json")) if t["type"]=="page"][0]
ws=websocket.create_connection(tab["webSocketDebuggerUrl"]);n=0
def cmd(m,**a):
    global n;n+=1;ws.send(json.dumps({"id":n,"method":m,"params":a}))
    while True:
        r=json.loads(ws.recv())
        if r.get("id")==n:return r.get("result",{})
def ev(j):return cmd("Runtime.evaluate",expression=j,returnByValue=True).get("result",{}).get("value")
def size(w,h):cmd("Emulation.setDeviceMetricsOverride",width=w,height=h,deviceScaleFactor=1,mobile=False)
size(1280,720);cmd("Page.navigate",url="http://localhost:8765/index.html");time.sleep(7);ev("document.getElementById('preloader')?.remove()");time.sleep(1)
Q="""(()=>{const w=document.getElementById('walker').getBoundingClientRect();const L=[...document.querySelectorAll('#desktopNav .navLinks a')].map(a=>a.getBoundingClientRect());return JSON.stringify({wx:+(w.left+w.width/2).toFixed(1),l0:+(L[0].left-32).toFixed(1),l1:+(L[1].left-16).toFixed(1),l2r:+(L[2].right+32).toFixed(1),page:window.__book.current})})()"""
for w,h in [(1280,720),(1920,1080),(1366,768),(2560,1440),(1280,650)]:
    size(w,h);time.sleep(1);print("rest",w,h,ev(Q))
# hover link 2 then resize
size(1280,720);time.sleep(1)
ev("document.querySelectorAll('#desktopNav .navLinks a')[1].dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))");time.sleep(2.5)
print("hover1 @1280",ev(Q));size(1920,1080);time.sleep(1);print("hover1 after resize @1920 (expect wx==l1)",ev(Q))
ev("document.querySelector('#desktopNav').dispatchEvent(new MouseEvent('mouseleave'))");time.sleep(2.5);print("left",ev(Q))
for i in (1,2,3,0):
    ev(f"__book.goTo({i})");time.sleep(1.8);print("page",i,ev("window.__book.current"))
ws.close();p.terminate()
