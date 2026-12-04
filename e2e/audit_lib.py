import os,sys,threading,http.server,socketserver,functools,json
from playwright.sync_api import sync_playwright
BACKUP=os.environ.get('BACKUP','')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
def serve(root):
    h=functools.partial(Q,directory=root)
    socketserver.TCPServer.allow_reuse_address=True
    srv=socketserver.TCPServer(('127.0.0.1',0),h)
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    return srv,srv.server_address[1]
def boot(p,port,w,h,mobile=True,scale=1):
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':w,'height':h},is_mobile=mobile,has_touch=mobile,service_workers='block',device_scale_factor=scale)
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
    pg.on('console',lambda m: errs.append('console:'+m.text[:200]) if m.type=='error' else None)
    pg.on('dialog',lambda d:d.accept())
    pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_function("typeof D==='object'&&typeof showPage==='function'")
    pg.evaluate("()=>{localStorage.setItem('kw_setup','1')}")
    pg.set_input_files('#restoreFileInput',BACKUP); pg.wait_for_timeout(3500)
    pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_timeout(2500)
    return b,pg,errs
