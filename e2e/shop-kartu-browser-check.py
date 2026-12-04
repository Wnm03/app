# S3099 — cek layout kartu Shop di Chromium (Playwright python), opt-in. Pakai: BACKUP=/path/backup.json ROOT=. python3 e2e/shop-kartu-browser-check.py
# Mengukur kartu yang keluar viewport / terpotong di 9 tab Shop pada lebar 320 & 390. Backup dibaca dari env, tidak ditulis ke mana pun.
import os,sys,threading,http.server,socketserver,functools,json
from playwright.sync_api import sync_playwright
BACKUP=os.environ.get('BACKUP'); ROOT=os.environ.get('ROOT','.')
STRESS=os.environ.get('STRESS')=='1'
if not BACKUP or not os.path.exists(BACKUP):
    print('SKIP: set BACKUP=/path/backup.json'); sys.exit(0)
TABS=['kasir','jual','etalase','kulak','produsen','riwayat','pelanggan','laporan','bi']
JS_MEASURE='''(tab)=>{
 const root=document.getElementById('shopTab-'+tab); if(!root) return {missing:true};
 const vw=document.documentElement.clientWidth; const out=[];
 const cards=root.querySelectorAll('.shop-product-card,.tx-item,.findash-card,.setting-item,.kasir-tile,.customer-card,.card,.pc-row,.shop-stat,tr');
 let n=0;
 cards.forEach(c=>{ if(!c.offsetParent) return; n++;
   const r=c.getBoundingClientRect();
   let bad=[];
   if(r.right>vw+1||r.left<-1) bad.push('card-out-of-viewport');
   if(c.scrollWidth>c.clientWidth+1 && getComputedStyle(c).display!=='table-row') bad.push('card-scrollW '+c.scrollWidth+'>'+c.clientWidth);
   c.querySelectorAll('*').forEach(e=>{ if(!e.offsetParent) return; const er=e.getBoundingClientRect(); if(er.width===0) return;
     if(er.right>r.right+1 && getComputedStyle(c).overflow!=='auto') bad.push('child-overflow '+(e.className||e.tagName).toString().slice(0,40));
     const cs=getComputedStyle(e);
     if(cs.textOverflow==='ellipsis' && e.scrollWidth>e.clientWidth+1) bad.push('ellipsis-trunc '+(e.className||e.tagName).toString().slice(0,30));
   });
   if(bad.length) out.push({cls:(c.className||c.tagName).toString().slice(0,40),txt:(c.innerText||'').slice(0,40).replace(/\\n/g,' '),bad:[...new Set(bad)].slice(0,4)});
 });
 return {cards:n,pageScrollX:document.documentElement.scrollWidth>vw+1?document.documentElement.scrollWidth+'>'+vw:0,issues:out.slice(0,12),nIssues:out.length};
}'''
def run(root,width,tag,shots):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a): pass
    h=functools.partial(Q,directory=root)
    srv=socketserver.TCPServer(('127.0.0.1',0),h); port=srv.server_address[1]
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    res={}
    with sync_playwright() as p:
        b=p.chromium.launch()
        ctx=b.new_context(viewport={'width':width,'height':800},is_mobile=True,has_touch=True,service_workers='block')
        pg=ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)[:150]))
        pg.on('dialog',lambda d:d.accept())
        pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_function("typeof D==='object'&&typeof showPage==='function'")
        pg.evaluate("()=>{localStorage.setItem('kw_setup','1')}")
        pg.set_input_files('#restoreFileInput',BACKUP); pg.wait_for_timeout(3500)
        pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_timeout(2500)
        print(tag,width,'products',pg.evaluate("(D.products||[]).length"),'main',pg.evaluate("getComputedStyle(document.getElementById('mainApp')).display"))
        pg.evaluate("()=>showPage('shop')"); pg.wait_for_timeout(800)
        for t in TABS:
            pg.evaluate("(t)=>{const b=document.querySelector(`[data-action=\"setShopTab\"][data-args*='\"${t}\"']`); if(b) b.click(); else if(typeof setShopTab==='function') setShopTab(t,null)}",t)
            pg.wait_for_timeout(700)
            res[t]=pg.evaluate(JS_MEASURE,t)
            if shots and t in ('etalase','kulak','bi'):
                pg.screenshot(path=f'{shots}/{tag}_{width}_{t}.png',full_page=False)
        res['_errs']=errs[:5]
        b.close()
    srv.shutdown(); return res
if __name__=='__main__':
    shots=os.environ.get('E2E_SHOTS')
    if shots: os.makedirs(shots,exist_ok=True)
    allr={}; bad=0
    for w in (320,390):
        allr[f'{w}']=run(os.path.abspath(ROOT),w,'cek',shots)
    for k,v in allr.items():
        print('=====',k,'px errs',v.get('_errs'))
        for t in TABS:
            r=v[t]
            if r.get('missing'): print(f'  {t:10} MISSING'); continue
            print(f"  {t:10} cards={r['cards']} pageScrollX={r['pageScrollX']} issues={r['nIssues']}")
            bad+= (1 if r['pageScrollX'] else 0)
    print('NOTE: issue chip-btn/etalase = rail chip yang memang scroll horizontal (bukan cacat).')
    sys.exit(1 if bad else 0)
