// S3089 — e2e P1 (S3086): aset JS/CSS ber-?v=<build aktif> dilayani cache-first; selain itu tetap network-first (S1930).
// Jalankan: node e2e/s3089-sw-cache-first-p1.js   (exit 1 bila ada asersi gagal)
const fs=require('fs'),path=require('path'),http=require('http');
let chromium;for(const m of ['playwright','playwright-core','/opt/npm-tools/node_modules/playwright']){try{({chromium}=require(m));break;}catch(e){void e;}}
const ROOT=path.resolve(process.env.ROOT||path.join(__dirname,'..'));
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
let hits=[],mutate=false;
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(ROOT,u==='/'?'/index.html':u);hits.push(q.url);
 if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('x');}
 let body=fs.readFileSync(f);if(mutate&&/\/modules\/shared\/boot-early\.js$/.test(u))body=Buffer.concat([body,Buffer.from('\n/*MUTATED*/')]);
 r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});r.end(body);});
const fails=[];const ok=(n,c,d)=>{console.log((c?'PASS ':'FAIL ')+n+(d?' => '+JSON.stringify(d).slice(0,300):''));if(!c)fails.push(n);};
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base=`http://localhost:${srv.address().port}`;
 const sw=fs.readFileSync(path.join(ROOT,'sw.js'),'utf8');const V=sw.match(/kw-cache-v(\d+)/)[1];
 const br=await chromium.launch({headless:true});const ctx=await br.newContext({viewport:{width:390,height:844},serviceWorkers:'allow'});const p=await ctx.newPage();
 await p.goto(base+'/index.html');await p.waitForFunction(()=>typeof D==='object'&&typeof showPage==='function');
 await p.evaluate(()=>{localStorage.setItem('kw_v4',JSON.stringify(D));localStorage.setItem('kw_setup','1');});
 await p.goto(base+'/index.html');await p.waitForTimeout(2500);
 for(let i=0;i<2;i++){await p.reload();await p.waitForTimeout(1500);}
 ok('SW mengontrol halaman',await p.evaluate(()=>!!navigator.serviceWorker.controller));
 // 1) buka-ulang: JS/CSS ber-?v= aktif tidak boleh menyentuh server
 hits=[];await p.reload();await p.waitForTimeout(2500);
 const vHits=hits.filter(u=>new RegExp('\\.(css|m?js)\\?v='+V+'$').test(u));
 ok('buka-ulang: 0 request server untuk JS/CSS ?v='+V,vHits.length===0,vHits.slice(0,5));
 // 2) ?v= lain dan tanpa ?v= => network-first (menyentuh server)
 hits=[];const st=await p.evaluate(async()=>{const a=await fetch('/modules/shared/boot-early.js?v=1111');const b=await fetch('/modules/shared/boot-early.js');return [a.status,b.status];});
 ok('?v= lain dan tanpa ?v= tetap ke server (network-first)',hits.some(u=>u.includes('?v=1111'))&&hits.some(u=>u==='/modules/shared/boot-early.js'),{st,hits:hits.slice(0,4)});
 // 3) perilaku terdokumentasi: isi server berubah dengan versi sama => klien tetap memakai cache (dijaga audit:version-reuse)
 mutate=true;const len=await p.evaluate(async(v)=>(await (await fetch('/modules/shared/boot-early.js?v='+v)).text()).includes('MUTATED'),V);
 ok('versi sama + isi server berubah: klien tetap cache lama (trade-off P1)',len===false);
 // 4) offline: aset ber-?v= aktif tetap terlayani
 await ctx.setOffline(true);const off=await p.evaluate(async(v)=>(await fetch('/app-bundle-a.min.js?v='+v)).status,V);
 ok('offline: JS ber-?v= aktif terlayani (200)',off===200,off);
 await ctx.setOffline(false);await br.close();srv.close();
 if(fails.length){console.error('GAGAL:',fails);process.exit(1);}console.log('OK semua asersi e2e P1');})().catch(e=>{console.error('ERR',e.message);process.exit(2);});
