// S3216 — Aksesibilitas runtime (tanpa ubah markup/test lama):
//  1) .page-title -> role="heading" aria-level="1" (halaman tidak punya <h1>; pembaca layar kehilangan judul halaman).
//  2) Baris/kartu yang dapat diklik ([data-action] pada div/span) -> role="button" tabindex="0" agar bisa difokus keyboard;
//     Enter/Space sudah ditangani _dataActionKeyActivate (features-helpers-global-security.js) untuk [role="button"][data-action].
//     Elemen yang sudah punya role/tabindex, berada di dalam kontrol, atau memuat kontrol lain dilewati (hindari kontrol bersarang).
//     S3225: baris yang memuat kontrol lain -> role="group" + tabindex + aria-label; Enter/Space pada baris menjalankan aksinya (tombol di dalam tetap mandiri).
//  3) <meta name="theme-color"> mengikuti latar tema aktif (status bar HP tidak lagi gelap saat tema terang).
(function(){
'use strict';
var SEL='[data-action]:not(button):not(a):not(input):not(select):not(textarea):not(summary):not(label):not([role]):not([tabindex])';
var INNER='button,a,input,select,textarea,summary,[role="button"],[tabindex]';
function _warn(e){if(typeof console!=='undefined'&&console.debug)console.debug('[a11y-enhancer]',e&&e.message);}
function enhanceClickable(root){
try{
var scope=root&&root.querySelectorAll?root:document;
var t=scope.querySelectorAll('.page-title:not([role])');
for(var i=0;i<t.length;i++){t[i].setAttribute('role','heading');t[i].setAttribute('aria-level','1');}
var n=scope.querySelectorAll(SEL);
for(var j=0;j<n.length;j++){
var el=n[j];
if(el.closest('button,a,[role="button"],summary'))continue;
if(el.querySelector(INNER)){
// S3225: baris yang memuat kontrol lain (mis. tombol hapus) tidak boleh role=button (kontrol bersarang).
// Jadikan grup yang bisa difokus + berlabel; Enter/Space PADA BARIS (bukan tombol di dalamnya) menjalankan aksi barisnya.
if(!el.hasAttribute('data-a11y-row')){
var lbl=String(el.textContent||'').replace(/[\u2190-\u2BFF\u{1F000}-\u{1FAFF}\uFE0F\u200D]/gu,'').replace(/\s+/g,' ').trim().slice(0,90);
el.setAttribute('role','group');el.setAttribute('tabindex','0');el.setAttribute('data-a11y-row','1');
if(lbl)el.setAttribute('aria-label',lbl);
}
continue;
}
el.setAttribute('role','button');el.setAttribute('tabindex','0');
}
}catch(e){_warn(e);}
}
function _rowKey(e){
try{
if(e.key!=='Enter'&&e.key!==' '&&e.key!=='Spacebar')return;
if(e.defaultPrevented||e.isComposing||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
var el=e.target;
if(!el||!el.hasAttribute||!el.hasAttribute('data-a11y-row')||!el.hasAttribute('data-action'))return;
e.preventDefault();el.click();
}catch(err){_warn(err);}
}
function _hex(rgb){
var m=String(rgb||'').match(/\d+(\.\d+)?/g);if(!m||m.length<3)return null;
if(m.length>=4&&Number(m[3])===0)return null;
return '#'+[0,1,2].map(function(k){var v=Math.max(0,Math.min(255,Math.round(Number(m[k]))));return (v<16?'0':'')+v.toString(16);}).join('');
}
function syncThemeColor(){
try{
if(typeof document==='undefined'||!document.body||typeof getComputedStyle!=='function')return null;
var meta=document.querySelector('meta[name="theme-color"]');if(!meta)return null;
var hex=_hex(getComputedStyle(document.body).backgroundColor);
if(hex&&meta.getAttribute('content')!==hex)meta.setAttribute('content',hex);
return hex;
}catch(e){_warn(e);return null;}
}
var _pending=false;
function _schedule(){
if(_pending)return;_pending=true;
var run=function(){_pending=false;enhanceClickable(document);};
if(typeof requestAnimationFrame==='function')requestAnimationFrame(run);else setTimeout(run,16);
}
function _start(){
if(typeof document==='undefined'||typeof MutationObserver==='undefined')return;
var root=document.getElementById('mainApp')||document.body;if(!root)return;
enhanceClickable(document);syncThemeColor();
document.addEventListener('keydown',_rowKey);
new MutationObserver(function(muts){
for(var i=0;i<muts.length;i++){if(muts[i].addedNodes&&muts[i].addedNodes.length){_schedule();break;}}
}).observe(root,{childList:true,subtree:true});
new MutationObserver(function(){syncThemeColor();setTimeout(syncThemeColor,400);}).observe(document.body,{attributes:true,attributeFilter:['data-theme']});
}
if(typeof window!=='undefined'){
window.A11yEnhancer={enhanceClickable:enhanceClickable,syncThemeColor:syncThemeColor,_rowKey:_rowKey};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',_start);else _start();
}
})();
