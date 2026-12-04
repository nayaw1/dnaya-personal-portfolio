import json,time,subprocess,urllib.request,websocket
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
p=subprocess.Popen([C,"--headless=new","--no-sandbox","--remote-allow-origins=*","--remote-debugging-port=9335","--window-size=1440,900","about:blank"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(3)
tab=[t for t in json.load(urllib.request.urlopen("http://localhost:9335/json")) if t["type"]=="page"][0]
ws=websocket.create_connection(tab["webSocketDebuggerUrl"]);n=0
def cmd(m,**a):
    global n;n+=1;ws.send(json.dumps({"id":n,"method":m,"params":a}))
    while True:
        r=json.loads(ws.recv())
        if r.get("id")==n:return r.get("result",{})
        if r.get("method")=="Runtime.exceptionThrown":print("EXC",r["params"]["exceptionDetails"].get("exception",{}).get("description"))
def ev(j):return cmd("Runtime.evaluate",expression=j,returnByValue=True).get("result",{}).get("value")
cmd("Runtime.enable");cmd("Page.navigate",url="http://localhost:8765/index.html");time.sleep(2)
ev("localStorage.setItem('dw_mode','creator')");cmd("Page.navigate",url="http://localhost:8765/index.html?mode=creator#hero");time.sleep(7)
print(ev("JSON.stringify({mode:document.documentElement.dataset.mode,btn:!!document.getElementById('modeToggle'),canvas:!!document.querySelector('.sketch-stage canvas'),ls:localStorage.dw_mode})"))
ws.close();p.terminate()
