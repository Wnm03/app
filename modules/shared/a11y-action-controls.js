/* a11y-action-controls.js (S256AG) -- keyboard reachability for whitelisted <div>/<span data-action> controls.
   Standalone: no dependency on other modules. Enter/Space activation lives in features-helpers-global-security.js (S256AF). */
// S256AG: make whitelisted <div>/<span data-action> controls keyboard-reachable (role=button + tabindex=0).
// Whitelist only (leaf-like controls); rows that contain other controls (e.g. .tx-item, .cat-bar) are NOT touched.
// A control nested inside an already-enhanced control is skipped to avoid nested interactive roles.
const _A11Y_ACTION_SELECTOR='.chip[data-action],.ai-q[data-action],.vehicle-chip[data-action],.theme-card[data-action],.card-collapse-toggle[data-action],.card-setting-btn[data-action],.stat-box.clickable[data-action],.shop-stat.clickable[data-action],.bbm-stat.clickable[data-action],.kasir-floatbar[data-action],.sv-tap[data-action],.stat-val[data-action],.kasir-tile[data-action],.dhb-ov-tile[data-action],.findash-card[data-action],.dashhub-cat-head[data-action]';
function _a11yEnhanceActionControls(root){
try{
if(!root||!root.querySelectorAll) return 0;
let n=0;
const list=root.querySelectorAll(_A11Y_ACTION_SELECTOR);
for(let i=0;i<list.length;i++){
const el=list[i];
if(/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) continue;
if(el.hasAttribute('role')||el.hasAttribute('tabindex')) continue;
if(el.parentElement&&el.parentElement.closest&&el.parentElement.closest('[role="button"][data-action]')) continue;
el.setAttribute('role','button');
el.setAttribute('tabindex','0');
n++;
}
return n;
}catch(err){ if(typeof console!=='undefined'&&console.debug) console.debug('[app] a11y enhance gagal:', err&&err.message); return 0; }
}
// AUDIT-UI B4/#4 (sedang): landmark <main>, heading halaman, dan nama aksesibel untuk kontrol tanpa label.
// Aditif & idempoten: tidak menimpa role/aria-label yang sudah ada; tidak mengubah tampilan.
function _a11yHumanizeName(raw){
const t=String(raw||'').replace(/^.*\./,'').replace(/[_\-]+/g,' ').replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/\s+/g,' ').trim();
return t?t.charAt(0).toUpperCase()+t.slice(1):'';
}
function _a11yGuessControlName(el){
try{
const ttl=el.getAttribute('title'); if(ttl&&ttl.trim()) return ttl.trim();
if(el.tagName!=='BUTTON'){ const ph=el.getAttribute('placeholder'); if(ph&&ph.trim()) return ph.replace(/^[^\p{L}\p{N}]+/u,'').trim(); }
const fg=el.closest?el.closest('.fg,.setting-item,.card,.modal'):null;
if(fg&&el.tagName!=='BUTTON'){ const lb=fg.querySelector('.fl,.setting-label,.card-title'); if(lb&&lb.textContent&&lb.textContent.trim()) return lb.textContent.trim().slice(0,60); }
return _a11yHumanizeName(el.getAttribute('data-action')||el.id||'');
}catch(e){ return ''; }
}
// AUDIT-UI B5: validasi lewat toast kini juga menandai field (aria-invalid + aria-describedby ke #toast) dan memindahkan fokus.
// Hanya aktif bila toast berawalan "⚠️" berpola validasi, ada modal terbuka, dan label field cocok dengan pesan (tanpa tebakan ke field lain).
const _A11Y_VALID_MSG_RE=/^\s*\u26A0\uFE0F?.*(wajib|harus|isi |isi$|pilih|kosong|tidak valid|lebih dari|minimal)/i;
const _A11Y_VALID_STOP=new Set(['wajib','harus','dulu','pilih','minimal','lebih','dari','tidak','valid','kosong','atau','yang','untuk','dengan','modal']);
function _a11yValidTokens(t){
return String(t||'').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(function(w){ return w.length>3&&!_A11Y_VALID_STOP.has(w); });
}
function _a11yValidationFocus(msg){
try{
if(typeof document==='undefined'||typeof msg!=='string'||!_A11Y_VALID_MSG_RE.test(msg)) return false;
const open=document.querySelectorAll('.overlay.open');
if(!open.length) return false;
const modal=open[open.length-1];
const msgTok=new Set(_a11yValidTokens(msg));
if(!msgTok.size) return false;
const fields=modal.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]),select,textarea');
let best=null,bestScore=0;
for(let i=0;i<fields.length;i++){
const f=fields[i];
if(f.disabled||f.offsetParent===null) continue;
let lb=f.id?modal.querySelector('label[for="'+(window.CSS&&CSS.escape?CSS.escape(f.id):f.id)+'"]'):null;
if(!lb){ const g=f.closest('.fg'); lb=g?g.querySelector('.fl'):null; }
const txt=(lb?lb.textContent:'')+' '+(f.getAttribute('aria-label')||'');
const toks=_a11yValidTokens(txt);
let sc=0;
for(let k=0;k<toks.length;k++){ if(msgTok.has(toks[k])) sc++; }
const empty=!f.value||f.value==='0';
if(sc>0&&empty) sc+=0.5;
if(sc>bestScore){ best=f; bestScore=sc; }
}
if(!best) return false;
best.setAttribute('aria-invalid','true');
best.setAttribute('aria-describedby','toast');
const clear=function(){ best.removeAttribute('aria-invalid'); if(best.getAttribute('aria-describedby')==='toast') best.removeAttribute('aria-describedby'); best.removeEventListener('input',clear); best.removeEventListener('change',clear); };
best.addEventListener('input',clear); best.addEventListener('change',clear);
if(typeof best.focus==='function') best.focus();
return true;
}catch(err){ if(typeof console!=='undefined'&&console.debug) console.debug('[app] validasi fokus gagal:', err&&err.message); return false; }
}
function _a11yEnhanceStructure(root){
try{
if(typeof document==='undefined') return 0;
let n=0;
const main=document.getElementById('mainApp');
if(main&&!main.hasAttribute('role')){ main.setAttribute('role','main'); n++; }
const r=(root&&root.querySelectorAll)?root:document;
const titles=r.querySelectorAll('.page-title:not([role])');
for(let i=0;i<titles.length;i++){ if(/^H[1-6]$/.test(titles[i].tagName)) continue; titles[i].setAttribute('role','heading'); titles[i].setAttribute('aria-level','1'); n++; }
// B4 sisa: hanya satu heading level-1 per halaman (.page-title); h1 hero domain diturunkan ke level 2 secara semantik (tanpa ubah tampilan).
const heroH=r.querySelectorAll('.pwa-domain-hero h1:not([aria-level])');
for(let h=0;h<heroH.length;h++){ heroH[h].setAttribute('role','heading'); heroH[h].setAttribute('aria-level','2'); n++; }
const ctl=r.querySelectorAll('button:not([aria-label]):not([aria-labelledby]),select:not([aria-label]):not([aria-labelledby]),input:not([type="hidden"]):not([aria-label]):not([aria-labelledby])');
// S3089 PERF: dulu document.querySelector('label[for=...]') per kontrol ber-id (memindai seluruh dokumen tiap kali: O(kontrol x DOM), ~210 ms @4x CPU saat boot).
// Sekarang SATU querySelectorAll('label[for]') per pass (malas, hanya bila ada kontrol ber-id) lalu lookup Set. Hasil sama; label tidak berubah di dalam loop.
let _lblFor=null;
for(let j=0;j<ctl.length;j++){
const el=ctl[j];
if(el.closest&&el.closest('label')) continue;
if(el.id){
if(_lblFor===null){ _lblFor=new Set(); const lbs=document.querySelectorAll('label[for]'); for(let q=0;q<lbs.length;q++) _lblFor.add(lbs[q].getAttribute('for')); }
if(_lblFor.has(el.id)) continue;
}
if(el.tagName==='BUTTON'&&el.textContent&&el.textContent.trim()) continue;
if(el.tagName==='INPUT'&&/^(checkbox|radio)$/.test(el.type)&&el.parentElement&&el.parentElement.textContent&&el.parentElement.textContent.trim()) continue;
if(el.tagName==='INPUT'&&/^(submit|button|reset)$/.test(el.type)&&el.value) continue;
const nm=_a11yGuessControlName(el);
if(nm){ el.setAttribute('aria-label',nm); n++; }
}
return n;
}catch(err){ if(typeof console!=='undefined'&&console.debug) console.debug('[app] a11y structure gagal:', err&&err.message); return 0; }
}
function _installActionControlA11y(){
try{
if(typeof document==='undefined'||!document.body) return;
_a11yEnhanceActionControls(document);
if(typeof _a11yPressedSyncAll==='function') _a11yPressedSyncAll(document); // S256AH hook (aria-pressed lives in a11y-pressed-state.js)
if(typeof _a11yNativePressedSyncAll==='function') _a11yNativePressedSyncAll(document); // S256AI hook (native chip-btn; a11y-pressed-native.js)
if(typeof _a11yWorthItTabsSync==='function') _a11yWorthItTabsSync(); // S256AJ hook (a11y-tabs-worthit.js)
if(typeof _a11yExpandedTogglesSync==='function') _a11yExpandedTogglesSync(); // S256AK hook (a11y-expanded-toggles.js)
_a11yEnhanceStructure(document); // AUDIT-UI sedang: landmark/heading/nama aksesibel
if(typeof MutationObserver==='undefined') return;
// S2041.3: the observer still watches body, but each pass only sweeps the PARENTS of freshly added ELEMENT nodes (not the whole document).
// Why: a full-document sweep (native-pressed selector is ~1.5k chars) ran on EVERY childList mutation, incl. text-only/removal-only ones (~20 ms @4x CPU each).
// Removal-only and text-node-only records cannot create a new control, so they are ignored. Parent (record.target) is the root so a freshly added
// button/chip itself is still matched (querySelectorAll on the added node would skip the node itself). Hooks without args are id lookups (cheap).
let queued=false,pend=[];
const _scopedRun=function(){
queued=false;
const roots=pend;pend=[];
const uniq=[];
for(let i=0;i<roots.length;i++){
const r=roots[i];
if(!r||!r.isConnected||uniq.indexOf(r)!==-1) continue;
uniq.push(r);
}
const top=uniq.filter(function(r){ for(let j=0;j<uniq.length;j++){ if(uniq[j]!==r&&uniq[j].contains(r)) return false; } return true; });
for(let k=0;k<top.length;k++){
const r=top[k];
_a11yEnhanceActionControls(r);
if(typeof _a11yPressedSyncAll==='function') _a11yPressedSyncAll(r);
if(typeof _a11yNativePressedSyncAll==='function') _a11yNativePressedSyncAll(r);
}
if(typeof _a11yWorthItTabsSync==='function') _a11yWorthItTabsSync();
if(typeof _a11yExpandedTogglesSync==='function') _a11yExpandedTogglesSync();
for(let q=0;q<top.length;q++) _a11yEnhanceStructure(top[q]);
};
new MutationObserver(function(recs){
let any=false;
for(let i=0;i<recs.length;i++){
const r=recs[i],added=r.addedNodes;
if(!added||!added.length||!r.target) continue;
let hasEl=false;
for(let j=0;j<added.length;j++){ if(added[j].nodeType===1){ hasEl=true; break; } }
if(!hasEl) continue;
pend.push(r.target);any=true;
}
if(!any||queued) return;
queued=true;
if(typeof requestAnimationFrame==='function') requestAnimationFrame(_scopedRun); else setTimeout(_scopedRun,16);
}).observe(document.body,{childList:true,subtree:true});
}catch(err){ if(typeof console!=='undefined'&&console.debug) console.debug('[app] a11y observer gagal:', err&&err.message); }
}
if(typeof document!=='undefined'){
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',_installActionControlA11y);
else _installActionControlA11y();
}
