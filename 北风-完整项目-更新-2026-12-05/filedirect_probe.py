#!/usr/bin/env python3
"""北风「能不能甩掉转发器 / file:// 能不能直接用」现场探测。
只读本机浏览器行为与各服务商 CORS 头，不改程序、不写任何密钥。
用法: python3 filedirect_probe.py
"""
import subprocess, time, json, urllib.request, websocket, tempfile, os, sys

PROBE = """<!doctype html><html><body><pre id="o">PENDING</pre><script>
(function(){var o=document.getElementById('o');o.textContent='';
var log=function(k,v){o.textContent+=k+' :: '+v+'\\n';};
log('origin',location.origin); log('isSecureContext',window.isSecureContext);
try{indexedDB.open('__p',1).onsuccess=function(){log('IndexedDB','OK (可持久化)')}}catch(e){log('IndexedDB','FAIL '+e.name)}
try{navigator.storage.getDirectory().then(function(){log('OPFS','OK')}).catch(function(e){log('OPFS','FAIL '+e.name)})}catch(e){log('OPFS','NO')}
log('showDirectoryPicker',typeof window.showDirectoryPicker);
log('ServiceWorker', ('serviceWorker' in navigator)?'API在但file://注册必失败':'NO');
var eps=[['讯飞 spark','https://spark-api-open.xf-yun.com/v1/chat/completions'],
['硅基流动','https://api.siliconflow.cn/v1/chat/completions'],
['智谱 GLM','https://open.bigmodel.cn/api/paas/v4/chat/completions']];
eps.forEach(function(e){fetch(e[1],{method:'POST',headers:{'content-type':'application/json','authorization':'Bearer invalid'},body:'{}'})
.then(function(r){log(e[0]+' 直连','HTTP '+r.status+' (CORS通过)')})
.catch(function(err){log(e[0]+' 直连','FAIL '+err.name+' (被CORS挡)')})});
})();</script></body></html>"""

def main():
    f = os.path.join(tempfile.gettempdir(), 'bf_filedirect_probe.html')
    open(f, 'w').write(PROBE)
    port = 9377
    p = subprocess.Popen(['chromium','--headless=new','--no-sandbox','--disable-gpu',
        '--remote-debugging-port=%d'%port,'--user-data-dir='+tempfile.mkdtemp(),'about:blank'],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        tabs = None
        for _ in range(40):
            try: tabs=json.load(urllib.request.urlopen('http://127.0.0.1:%d/json'%port,timeout=1));break
            except Exception: time.sleep(0.25)
        ws=websocket.create_connection([t for t in tabs if t['type']=='page'][0]['webSocketDebuggerUrl'],timeout=20)
        i=[0]
        def send(m,pa=None):
            i[0]+=1;ws.send(json.dumps({'id':i[0],'method':m,'params':pa or {}}))
            while True:
                x=json.loads(ws.recv())
                if x.get('id')==i[0]:return x
        send('Page.enable');send('Page.navigate',{'url':'file://'+f});time.sleep(5)
        print(send('Runtime.evaluate',{'expression':"document.getElementById('o').textContent",'returnByValue':True})['result']['result'].get('value','<empty>'))
        ws.close()
    finally: p.terminate()

if __name__=='__main__': main()
