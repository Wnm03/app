// kalkulator-input.js — Kalkulator ekspresi angka: parser aman (safeCalc), popup kalkulator (openCalc/calcPress/dst),
// Dipindah ke modules/shared/kalkulator-input.js (Sesi 17-18 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// dan preview nilai input jumlah (calcPreviewValue/updateAmtPreview/evalAmtExpr).
// Dipindah dari features-helpers-global-security.js (v69) — domain mandiri, cuma pakai document.getElementById
// & openModal/closeModal (variabel global dari features-helpers-global-security.js, diakses saat runtime lewat
// klik tombol, bukan saat file dimuat, jadi aman ada di file terpisah). Dipanggil dari banyak file lain
// (modals.js, renovasi.js, transaksi.js, tukang-absensi.js, dst) lewat
// nama global (data-action="openCalc" dll di HTML modal, atau evalAmtExpr('id') di onblur).
// PENTING: file ini HARUS dimuat SETELAH features-helpers-global-security.js (butuh fmt(), openModal/closeModal).
function calcPreviewValue(str){
if(!str)return 0;
const r=safeCalc(String(str));
return isNaN(r)?0:r;
}
function updateAmtPreview(inputId,previewId){
const el=document.getElementById(inputId);
const prev=document.getElementById(previewId);
if(!el||!prev)return;
const v=calcPreviewValue(el.value);
prev.textContent=(v&&v>0)?('= '+fmt(v)):'';
}
function normalizeAmtToken(tok){
// S19-F: satu kontrak dengan parseIdNumber. Titik tiga digit adalah ribuan,
// kecuali awalan 0 (0.125 tetap desimal); koma tidak masuk grammar kalkulator.
const n=parseIdNumber(tok);
return Number.isFinite(n)?String(n):tok;
}
function safeCalc(expr){
if(typeof expr!=='string')return NaN;
expr=expr.trim();
if(!expr)return NaN;
if(!/^[0-9+\-*/().\s]+$/.test(expr))return NaN;
expr=expr.replace(/\d+(?:\.\d+)*/g,m=>normalizeAmtToken(m));
let i=0;
function skipWs(){while(expr[i]===' ')i++;}
function parseExpr(){
let v=parseTerm();
while(true){
skipWs();
if(expr[i]==='+'){i++;v+=parseTerm();}
else if(expr[i]==='-'){i++;v-=parseTerm();}
else break;
}
return v;
}
function parseTerm(){
let v=parseFactor();
while(true){
skipWs();
if(expr[i]==='*'){i++;v*=parseFactor();}
else if(expr[i]==='/'){i++;const d=parseFactor();v=d===0?NaN:v/d;}
else break;
}
return v;
}
function parseFactor(){
skipWs();
if(expr[i]==='('){i++;const v=parseExpr();skipWs();if(expr[i]===')')i++;return v;}
if(expr[i]==='-'){i++;return -parseFactor();}
if(expr[i]==='+'){i++;return parseFactor();}
const start=i;
while(i<expr.length&&/[0-9.]/.test(expr[i]))i++;
if(start===i)return NaN;
const token=expr.slice(start,i);
if(!/^\d+(?:\.\d+)?$/.test(token))return NaN;
return Number(token);
}
try{
const result=parseExpr();
skipWs();
if(i<expr.length)return NaN;
return result;
}catch(e){return NaN;}
}
function evalAmtExpr(id){
const el=document.getElementById(id);
if(!el)return;
const raw=el.value;
if(!raw||!/[+\-*/.]/.test(raw))return;
const r=safeCalc(raw);
if(!isNaN(r)&&isFinite(r)){
el.value=String(Math.round(r*100)/100);
el.dispatchEvent(new Event('input',{bubbles:true}));
}
}
// S2821 — parser nominal STRIK untuk simpan transaksi. Kenapa: saveTx dulu memakai parseFloat() mentah sehingga
// '12abc34'->12, '1500,50'->1500, '1.500,50'->1,5, '1.5jt'->1,5 tersimpan DIAM-DIAM (evalAmtExpr hanya jalan kalau
// ada operator/titik, dan safeCalc menolak koma). Di sini: koma = desimal gaya Indonesia (hanya angka tunggal,
// titik ribuan opsional), sisanya wajib lolos safeCalc (angka/ekspresi + - * / saja). Gagal -> NaN, TIDAK menebak.
function parseAmtStrict(raw){
if(typeof raw!=='string')return NaN;
const s=raw.trim();
if(!s)return NaN;
// Nominal transaksi memakai parser ketat: Rp, pemisah Indonesia, dan minus
// boleh; akhiran rb/jt khusus impor tidak boleh mengubah input transaksi.
if(/\s*(?:rb|ribu|k|jt|juta)\.?$/i.test(s))return NaN;
const isExpression=/(?:\d\s*[-+*/]|[-+*/]\s*\d)/.test(s);
if(!isExpression)return parseIdNumber(s);
const v=safeCalc(s);
return Number.isFinite(v)?v:NaN;
}
// R4 (audit #67/#69/#70/#73/#75) — parser angka gaya Indonesia BERSAMA untuk IMPOR (CSV, OCR, teks, sel Excel).
// Kenapa: tiap jalur impor dulu punya cara sendiri (buang semua non-digit / parseFloat mentah), jadi '12.500,50' -> 1250050,
// 'Rp 50.000' -> 50, '1.500.000' -> 1,5, '-5000' -> 5000. Aturan di sini SEJALAN dengan parseAmtStrict: koma = desimal,
// titik = pemisah ribuan hanya bila pola kelompok-3 ('1.500', '12.500.000'); selain itu titik = desimal ('12.5', '0.125').
// Menerima awalan Rp/IDR, tanda minus atau (kurung), dan pengali rb/ribu/k, jt/juta ('12.5rb' = 12500, '1,5jt' = 1500000).
// Gagal -> NaN (TIDAK menebak). opt: {money:true} satu koma + tepat 3 digit tanpa pengali dibaca ribuan ('12,500' = 12500;
// uang rupiah praktis tak berdesimal 3 digit); {min,max} di luar rentang -> NaN.
function parseIdNumber(raw,opt){
opt=opt||{};
if(typeof raw==='number')raw=Number.isFinite(raw)?String(raw):'';
if(typeof raw!=='string')return NaN;
let s=raw.trim(),neg=false,m;
if((m=s.match(/^\(\s*([^()]*?)\s*\)$/))){neg=true;s=m[1];}
const sign=()=>{const g=s.match(/^([+-])\s*/);if(g){if(g[1]==='-')neg=!neg;s=s.slice(g[0].length);}};
sign();
s=s.replace(/^(?:rp|idr)\.?\s*/i,'');
sign();
let mult=1;
if((m=s.match(/\s*(rb|ribu|k|jt|juta)\.?$/i))){mult=/^(?:jt|juta)$/i.test(m[1])?1e6:1e3;s=s.slice(0,m.index);}
if(!/^\d[\d.,]*$/.test(s))return NaN;
const hasDot=s.indexOf('.')!==-1,hasCom=s.indexOf(',')!==-1;
if(opt.quantity&&/^(?:rp|idr)\.?\s*/i.test(s))return NaN;
if(hasDot&&hasCom){
const ld=s.lastIndexOf('.'),lc=s.lastIndexOf(',');
if(lc>ld){if(s.split(',').length!==2)return NaN;s=s.replace(/\./g,'').replace(',','.');}
else{if(s.split('.').length!==2)return NaN;s=s.replace(/,/g,'');}
}else if(hasDot){
if(opt.quantity&&s.split('.').length===2){/* titik tunggal adalah desimal kuantitas */}
else if(/^(?:0|[1-9]\d{0,2})(?:\.\d{3}){2,}$/.test(s)||/^[1-9]\d{0,2}(?:\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
else if(s.split('.').length!==2)return NaN;
}else if(hasCom){
if(/^(?:0|[1-9]\d{0,2})(?:,\d{3}){2,}$/.test(s))s=s.replace(/,/g,'');
else if(s.split(',').length!==2)return NaN;
else if(opt.money&&mult===1&&/^[1-9]\d{0,2},\d{3}$/.test(s))s=s.replace(',','');
else s=s.replace(',','.');
}
if(!/^\d+(?:\.\d+)?$/.test(s))return NaN;
let v=Math.round(parseFloat(s)*mult*1e6)/1e6;
if(neg)v=-v;
if(!Number.isFinite(v))return NaN;
if(opt.min!=null&&v<opt.min)return NaN;
if(opt.max!=null&&v>opt.max)return NaN;
return v;
}
// S19-F: parser kuantitas tunggal. Titik/koma tunggal adalah desimal;
// titik/koma berulang dalam kelompok tiga digit adalah pemisah ribuan.
// Hanya satuan umum yang boleh berada setelah angka; teks bebas ditolak.
function parseQuantityID(raw,opt){
opt=opt||{};
if(typeof raw==='string'){
let s=raw.trim();
if(!s)return NaN;
if(/^(?:rp|idr)\b/i.test(s))return NaN;
s=s.replace(/\s*(?:kg|gram|gr|g|m²|m2|cm|mm|tahun|th|unit|pcs|lembar|%)\s*$/i,'');
if(!/^\s*[+-]?\s*\d[\d.,]*\s*$/.test(s))return NaN;
raw=s;
}
return parseIdNumber(raw,Object.assign({},opt,{quantity:true}));
}
let calcTargetId=null, calcExpr='';
function openCalc(targetId){
calcTargetId=targetId;
const el=document.getElementById(targetId);
calcExpr=(el&&el.value&&/^[0-9.]+$/.test(el.value))?el.value:'';
calcRenderDisplay();
openModal('calcModal');
}
function closeCalc(){ closeModal('calcModal'); }
function calcRenderDisplay(){
const exprEl=document.getElementById('calcExprEl');
const valEl=document.getElementById('calcValEl');
if(!exprEl||!valEl)return;
if(!calcExpr){ exprEl.textContent=''; valEl.textContent='0'; return; }
if(/[+\-*/]$/.test(calcExpr)||(!/[+\-*/]/.test(calcExpr)&&!/\./.test(calcExpr))){
exprEl.textContent='';
valEl.textContent=calcExpr;
}else{
const r=safeCalc(calcExpr);
exprEl.textContent=calcExpr;
valEl.textContent=isNaN(r)?calcExpr:String(Math.round(r*100)/100);
}
}
function calcPress(ch){
if('+-*/'.includes(ch)){
if(!calcExpr)calcExpr='0';
if(/[+\-*/]$/.test(calcExpr))calcExpr=calcExpr.slice(0,-1);
calcExpr+=ch;
}else{
calcExpr+=ch;
}
calcRenderDisplay();
}
function calcClear(){ calcExpr=''; calcRenderDisplay(); }
function calcBackspace(){ calcExpr=calcExpr.slice(0,-1); calcRenderDisplay(); }
function calcEquals(){
const r=safeCalc(calcExpr);
if(!isNaN(r)&&isFinite(r)) calcExpr=String(Math.round(r*100)/100);
calcRenderDisplay();
}
function calcUseResult(){
if(!calcTargetId){ closeCalc(); return; }
let val=calcExpr;
if(/[+\-*/.]/.test(val)){
const r=safeCalc(val);
val=isNaN(r)?'':String(Math.round(r*100)/100);
}
const el=document.getElementById(calcTargetId);
if(el&&val!==''){
el.value=val;
el.dispatchEvent(new Event('input',{bubbles:true}));
}
closeCalc();
}
