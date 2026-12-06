// gdrive-backup.js — Integrasi Google Drive: OAuth connect/disconnect, backup manual/otomatis
// (uploadBackupToDrive), restore (gdriveDownloadBackup). Dipisah dari
// features-aiwidget-reminder-gdrive-search.js (Sesi 5 restrukturisasi folder, blok 1 — lihat
// AUDIT-STRUKTUR-FOLDER.md) murni pengelompokan ulang file, BUKAN perubahan perilaku.

const GDRIVE_EMAIL_SCOPE='https://www.googleapis.com/auth/userinfo.email';
// S2743: satu paket izin untuk Drive + Sheets, supaya satu kali setuju cukup untuk keduanya
// (sebelumnya Drive dan Sheets minta izin sendiri-sendiri, lalu "upgrade scope" = login ulang).
const GDRIVE_ALL_SCOPES='https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/spreadsheets '+GDRIVE_EMAIL_SCOPE;
const GDRIVE_SESSION_TOKEN_KEY='kw_google_session_token_v1';
// S2271: Google Drive auth/session state belongs to the eager gdrive-backup
// owner. It must not live in laporan-export.js because laporan-export is a
// demand-loaded feature (S2264), while Drive settings/backup consumers are
// eager and can run before the report feature is opened.
let gdriveTokenClient=null;
let _gdriveTokenClientId=null;
let gdriveAccessToken=null;
let gdrivePendingAfterAuth=null;
let gdriveTokenScope=null;
let gdriveTokenExpiresAt=null;
let gdriveUserEmail=null;
let _gdriveSilentReconnectInProgress=false;
// S2743: token Google (±1 jam) disimpan sampai kedaluwarsa, sehingga muat ulang halaman tidak meminta login lagi.
// S3196 (audit buka-pertama): dulu sessionStorage (hilang tiap app/tab ditutup -> tiap buka app harus login/popup
// Google lagi). Sekarang localStorage supaya buka-tutup app dalam masa berlaku token (±1 jam) tidak memicu popup.
// Risiko dibatasi: token pendek umur, hanya scope drive.file+spreadsheets+email, dibuang saat Putuskan/401/kedaluwarsa.
// Fallback ke sessionStorage kalau localStorage tidak tersedia; sisa token lama di sessionStorage tetap dibaca (migrasi).
function _gdriveTokenStore(){
try{if(typeof localStorage!=='undefined'&&localStorage)return localStorage;}catch(e){void e;}
try{return typeof sessionStorage!=='undefined'?sessionStorage:null;}catch(e){return null;}
}
function gdriveSessionTokenSave(){
try{
if(!gdriveAccessToken||!gdriveTokenExpiresAt)return;
const st=_gdriveTokenStore();if(!st)return;
st.setItem(GDRIVE_SESSION_TOKEN_KEY,JSON.stringify({t:gdriveAccessToken,exp:gdriveTokenExpiresAt,scope:gdriveTokenScope,email:gdriveUserEmail||null,cid:(D.googleDrive&&D.googleDrive.clientId)||''}));
}catch(e){void e;}
}
function gdriveSessionTokenClear(){
try{const st=_gdriveTokenStore();if(st)st.removeItem(GDRIVE_SESSION_TOKEN_KEY);}catch(e){void e;}
try{if(typeof sessionStorage!=='undefined')sessionStorage.removeItem(GDRIVE_SESSION_TOKEN_KEY);}catch(e){void e;}
}
function gdriveSessionTokenRestore(){
if(gdriveAccessToken)return false;
try{
const st=_gdriveTokenStore();
let raw=st?st.getItem(GDRIVE_SESSION_TOKEN_KEY):null;
if(!raw){try{raw=typeof sessionStorage!=='undefined'?sessionStorage.getItem(GDRIVE_SESSION_TOKEN_KEY):null;}catch(e){void e;}}
if(!raw)return false;
const o=JSON.parse(raw);
const sameClient=!o.cid||(D.googleDrive&&D.googleDrive.clientId===o.cid);
if(!o||typeof o.t!=='string'||!sameClient||!(Number(o.exp)>Date.now()+60000)){gdriveSessionTokenClear();return false;}
gdriveAccessToken=o.t;gdriveTokenScope=o.scope==='sheets'?'sheets':'drive';gdriveTokenExpiresAt=Number(o.exp);gdriveUserEmail=o.email||null;
return true;
}catch(e){gdriveSessionTokenClear();return false;}
}
// S2743: ingat email akun terakhir -> dipakai sebagai login_hint supaya Google tidak menampilkan
// layar "pilih akun" tiap kali. Disimpan di D.googleDrive.accountHint (ikut backup; bukan rahasia).
function gdriveRememberAccount(email){
if(!email||!D.googleDrive||D.googleDrive.accountHint===email)return;
D.googleDrive.accountHint=email;
try{save();}catch(e){void e;}
}
function gdriveTokenRequestOptions(){
const hint=D.googleDrive&&D.googleDrive.accountHint;
return hint?{prompt:'',login_hint:hint}:{};
}
async function gdriveTrySilentReconnectOnLoad(){
if(gdriveSessionTokenRestore()){renderGDriveSettings();renderSheetsSettings();return;}
if(!D.googleDrive||!(D.googleDrive.autoSync||D.googleDrive.accountHint)||!D.googleDrive.clientId||gdriveAccessToken)return;
try{
await ensureGoogleGSI();
if(gdriveAccessToken)return;
const tc=gdriveInitTokenClient();
if(!tc)return;
_gdriveSilentReconnectInProgress=true;
tc.requestAccessToken(Object.assign({prompt:''},gdriveTokenRequestOptions()));
}catch(e){
_gdriveSilentReconnectInProgress=false;
console.warn('Auto-reconnect Google Drive (diam-diam) gagal:',e);
}
}
// S3196 (audit buka-pertama): pintu masuk reconnect saat boot. Dulu timer 3 detik memanggil
// gdriveTrySilentReconnectOnLoad() TANPA sentuhan pengguna -> popup Google sering diblokir browser/PWA (gagal diam-diam),
// lalu saat user menekan Sync muncul popup lagi = "loading berkali-kali". Sekarang:
// 1) token tersimpan yang masih berlaku dipulihkan langsung (tanpa jaringan, tanpa tampilan);
// 2) reconnect otomatis hanya untuk user yang MENYALAKAN Sinkron Otomatis, dan baru jalan pada sentuhan pertama
//    (gestur pengguna => popup tidak diblokir); selain itu tidak ada permintaan Google sama sekali sampai user menekan Sync.
let _gdriveGestureReconnectArmed=false;
function gdriveBootReconnect(){
if(gdriveSessionTokenRestore()){renderGDriveSettings();renderSheetsSettings();return;}
if(!D.googleDrive||!D.googleDrive.autoSync||!D.googleDrive.clientId||gdriveAccessToken)return;
if(_gdriveGestureReconnectArmed||typeof document==='undefined'||!document.addEventListener)return;
_gdriveGestureReconnectArmed=true;
const EVS=['pointerdown','keydown'];
const fire=function(){
EVS.forEach(function(ev){document.removeEventListener(ev,fire,true);});
_gdriveGestureReconnectArmed=false;
gdriveTrySilentReconnectOnLoad();
};
EVS.forEach(function(ev){document.addEventListener(ev,fire,{capture:true,passive:true});});
}
function gdriveHandleAuthSuccess(resp,scopeLevel){
gdriveAccessToken=resp.access_token;
gdriveTokenScope=scopeLevel;
const expiresInSec=Number(resp.expires_in)||3500;
gdriveTokenExpiresAt=Date.now()+expiresInSec*1000;
// S2743: paket izin gabungan -> kalau Google melaporkan scope Sheets ikut diberikan, tandai 'sheets'.
// (Pengguna masih boleh mencabut sebagian izin di dialog Google; maka dibaca dari respons, bukan diasumsikan.)
if(resp&&typeof resp.scope==='string')gdriveTokenScope=resp.scope.indexOf('/auth/spreadsheets')>=0?'sheets':'drive';
gdriveSessionTokenSave();
gdriveFetchUserInfo();
renderGDriveSettings();
renderSheetsSettings();
}
async function gdriveFetchUserInfo(){
if(!gdriveAccessToken)return;
try{
const res=await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{'Authorization':'Bearer '+gdriveAccessToken}});
if(!res.ok)return;
const info=await res.json();
gdriveUserEmail=info.email||null;
gdriveRememberAccount(gdriveUserEmail);
gdriveSessionTokenSave();
}catch(e){void e;}
renderGDriveSettings();
renderSheetsSettings();
}
function gdriveResetTokenState(){
gdriveSessionTokenClear();
gdriveAccessToken=null;
gdriveTokenScope=null;
gdriveTokenExpiresAt=null;
gdriveUserEmail=null;
gdrivePendingAfterAuth=null;
sheetsPendingAfterAuth=null;
renderGDriveSettings();
renderSheetsSettings();
}
function gdriveDisconnect(){
// S2743: "Putuskan" juga melupakan akun yang diingat, jadi login berikutnya memang menanyakan akun lagi.
if(D.googleDrive&&D.googleDrive.accountHint){delete D.googleDrive.accountHint;try{save();}catch(e){void e;}}
if(!gdriveAccessToken){toast('ℹ️ Belum terhubung ke akun Google manapun');return;}
const tok=gdriveAccessToken;
try{
if(typeof google!=='undefined'&&google.accounts&&google.accounts.oauth2&&google.accounts.oauth2.revoke){
google.accounts.oauth2.revoke(tok,()=>{});
}
}catch(e){ console.error('gdriveDisconnect revoke error:',e); }
gdriveResetTokenState();
toast('✅ Koneksi Google diputuskan');
}
function gdriveConnStatusLabel(requireSheetsScope){
if(!gdriveAccessToken)return '⚪ Belum terhubung sesi ini';
const now=Date.now();
if(gdriveTokenExpiresAt&&now>=gdriveTokenExpiresAt)return '⏰ Token kadaluarsa — pencet Hubungkan lagi';
if(requireSheetsScope&&gdriveTokenScope!=='sheets')return '🟡 Terhubung tapi izin Sheets belum diberikan — pencet Hubungkan Sheets lalu centang izin Sheets';
const who=gdriveUserEmail?(' sebagai '+gdriveUserEmail):'';
let expiryLabel='';
if(gdriveTokenExpiresAt){
const minsLeft=Math.max(0,Math.round((gdriveTokenExpiresAt-now)/60000));
expiryLabel=minsLeft>=1?(' (berlaku ±'+minsLeft+' menit lagi)'):(' (segera kadaluarsa)');
}
return '🔗 Terhubung'+who+expiryLabel;
}
function gdriveSaveClientId(){
const nextId=document.getElementById('gdClientId').value.trim();
if(nextId!==D.googleDrive.clientId){
// OAuth clients are bound to the Client ID used at construction time. Never reuse a stale client.
 gdriveTokenClient=null; _gdriveTokenClientId=null; sheetsTokenClient=null; _sheetsTokenClientId=null;
 gdriveResetTokenState();
}
D.googleDrive.clientId=nextId;
save();toast('✅ Client ID disimpan');
}
function gdriveInitTokenClient(){
if(!D.googleDrive.clientId){toast('⚠️ Isi Google Client ID dulu (lihat petunjuk di bawah)');return null;}
ensureGoogleGSI().catch(()=>{});
if(location.protocol==='file:'){
toast('❌ App ini dibuka langsung dari file HP (file://), Google Sign-In TIDAK BISA jalan di mode ini. App harus di-hosting di alamat https:// (misal GitHub Pages/Netlify/Vercel) baru Google Drive bisa terhubung. Lihat petunjuk di bawah.');
return null;
}
if(!/^[\w-]+\.apps\.googleusercontent\.com$/.test(D.googleDrive.clientId)){
toast('⚠️ Format Client ID sepertinya salah, harus diakhiri ".apps.googleusercontent.com" (jangan copy Client Secret)');
return null;
}
if(typeof google==='undefined'||!google.accounts||!google.accounts.oauth2){toast('⚠️ Modul Google sedang dimuat, coba pencet lagi dalam 1-2 detik. Kalau tetap gagal dan pakai Brave, coba matikan Shields (ikon 🦁 di address bar) untuk situs ini, lalu reload. Bisa juga karena koneksi internet.');return null;}
if(gdriveTokenClient && _gdriveTokenClientId!==D.googleDrive.clientId){gdriveTokenClient=null;}
if(!gdriveTokenClient){
gdriveTokenClient=google.accounts.oauth2.initTokenClient({
client_id:D.googleDrive.clientId,
scope:GDRIVE_ALL_SCOPES,
callback:(resp)=>{
const wasSilent=_gdriveSilentReconnectInProgress;_gdriveSilentReconnectInProgress=false;
if(resp.error){
gdrivePendingAfterAuth=null;
if(wasSilent){console.warn('Auto-reconnect Google Drive (diam-diam) tidak berhasil:',resp.error);return;}
toast('❌ Gagal hubungkan Google Drive: '+resp.error+(resp.error==='popup_closed_by_user'?' (jendela pilih akun ditutup sebelum selesai)':resp.error==='popup_failed_to_open'?' (popup diblokir browser, izinkan popup untuk situs ini)':resp.error==='origin_mismatch'?' (alamat situs ini belum ditambahkan sebagai Authorized JavaScript Origin di Google Cloud Console)':''));
return;
}
gdriveHandleAuthSuccess(resp,'drive');
const fn=gdrivePendingAfterAuth;gdrivePendingAfterAuth=null;
if(fn){fn();}
else if(wasSilent){toast('🔄 Google Drive tersambung otomatis');if(D.googleDrive&&D.googleDrive.autoSync)uploadBackupToDrive(true);}
else{toast('✅ Terhubung ke Google Drive');}
},
error_callback:(err)=>{
const wasSilent=_gdriveSilentReconnectInProgress;_gdriveSilentReconnectInProgress=false;
gdrivePendingAfterAuth=null;
if(wasSilent){console.warn('Auto-reconnect Google Drive (diam-diam) gagal dibuka:',err);return;}
console.error('GSI error_callback:',err);
toast('❌ Google Sign-In gagal dibuka: '+(err&&err.type?err.type:'unknown')+(err&&err.type==='popup_failed_to_open'?' — popup diblokir, cek pengaturan popup browser/Brave Shields':''));
}
});
_gdriveTokenClientId=D.googleDrive.clientId;
}
return gdriveTokenClient;
}
async function gdriveEnsureAuth(afterAuth){
if(gdriveAccessToken && (!gdriveTokenExpiresAt || Date.now()<gdriveTokenExpiresAt)){ if(afterAuth)afterAuth(); return; }
try{
if(location.protocol==='file:'){gdriveInitTokenClient();return;}
await ensureGoogleGSI();
const tc=gdriveInitTokenClient();
if(!tc)return;
gdrivePendingAfterAuth=afterAuth||null;
tc.requestAccessToken(gdriveTokenRequestOptions());
}catch(e){
console.error('gdriveEnsureAuth error:',e);
gdrivePendingAfterAuth=null;
toast('❌ Google Sign-In tidak siap: '+(e&&e.message?e.message:String(e)));
}
}
function gdriveConnectOnly(){
if(gdriveAccessToken && (!gdriveTokenExpiresAt || Date.now()<gdriveTokenExpiresAt)){toast('✅ Sudah terhubung ke Google Drive');return;}
gdriveEnsureAuth(null);
}
function gdriveBackupNow(){
gdriveEnsureAuth(uploadBackupToDrive);
}
function gdriveRestoreNow(){
gdriveEnsureAuth(gdriveDownloadBackup);
}
function gdriveThrowForFailedRes(res){
if(res.status===401){
gdriveResetTokenState();
throw new Error('Sesi Google kadaluarsa/tidak valid (401). Silakan pencet Hubungkan lagi.');
}
throw new Error('HTTP '+res.status);
}
async function uploadBackupToDrive(silent){
if(_saveGuards['driveUpload'])return;
_saveGuards['driveUpload']=true;
try{
await _uploadBackupToDriveInner(silent);
} finally {
_saveGuards['driveUpload']=false;
}
}
function _gdriveAccountsAreOnlyDefaults(){
// Akun bawaan (DEFAULT_ACCOUNTS, saldo 0) bukan data pengguna: device baru selalu punya 4 akun ini.
const accs=D.accounts||[];
const defs=(typeof DEFAULT_ACCOUNTS!=='undefined'&&Array.isArray(DEFAULT_ACCOUNTS))?DEFAULT_ACCOUNTS:[];
return accs.every(a=>a&&!Number(a.balance)&&defs.some(d=>d.id===a.id&&d.name===a.name));
}
function _gdriveLocalDataLooksEmpty(){
if(!_gdriveAccountsAreOnlyDefaults())return false;
const keys=['transactions','products','assets','bbmLogs','servisLogs'];
if(typeof SHEETS_MODULES!=='undefined'&&Array.isArray(SHEETS_MODULES))SHEETS_MODULES.forEach(m=>{if(keys.indexOf(m)<0)keys.push(m);});
return keys.every(k=>!(D[k]||[]).length);
}
async function _gdriveFindExistingBackupFileId(){
const q=encodeURIComponent("name='backup-keluarga-W.json' and trashed=false");
const res=await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`,{
headers:{'Authorization':'Bearer '+gdriveAccessToken}
});
if(!res.ok) gdriveThrowForFailedRes(res);
const data=await res.json();
return (data.files&&data.files.length)?data.files[0].id:null;
}
async function _uploadBackupToDriveInner(silent){
if(!gdriveAccessToken){ if(silent)throw new Error('Belum terhubung ke Google Drive'); gdriveEnsureAuth(uploadBackupToDrive); return; }
// BUGFIX: buildBackupPayload() itu async function (baca IndexedDB lifeos:store/
// eie:store), tapi dulu dipanggil TANPA await -- backupD jadi Promise, dan
// JSON.stringify(Promise) menghasilkan "{}" kosong. Akibatnya SETIAP backup ke
// Google Drive (auto-sync maupun manual) mengupload file JSON kosong, menimpa
// backup lama yang valid tanpa peringatan apa pun. Backup lokal (exportData()/
// runFullBackup() jalur "File lokal") tidak kena karena sudah pakai await.
const backupD=await buildBackupPayload();
const content=JSON.stringify(backupD,null,2);
const KEEPALIVE_LIMIT=60000;
const contentSizeBytes=new Blob([content]).size;
const useKeepalive=contentSizeBytes<KEEPALIVE_LIMIT;
try{
let fileId=D.googleDrive.fileId;
if(!fileId){
fileId=await _gdriveFindExistingBackupFileId();
}
if(fileId && _gdriveLocalDataLooksEmpty()){
if(silent){
console.warn('Auto-backup dilewati: data lokal kosong tapi ada backup lama di Drive (fileId '+fileId+').');
toast('⚠️ Auto-sync dilewati: data di HP ini kosong tapi ada backup lama di Drive. Buka Pengaturan → Google Drive → "Restore dari Drive" dulu kalau mau ambil data lama itu.');
return false;
}
const confirmed=await askConfirm('Data di HP ini sekarang KOSONG, tapi sudah ada backup lain (kemungkinan berisi data asli kamu) di Google Drive. Kalau lanjut, backup lama itu akan TERTIMPA data kosong ini dan tidak bisa dikembalikan. Disarankan tap "Restore dari Drive" dulu, bukan Backup. Tetap lanjut backup dengan data kosong ini?',{title:'⚠️ Backup akan menimpa data lama',danger:true,okText:'Ya, Timpa dengan Data Kosong',icon:'⚠️'});
if(!confirmed)return false;
}
if(fileId){
const res=await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`,{
method:'PATCH',
headers:{'Authorization':'Bearer '+gdriveAccessToken,'Content-Type':'application/json'},
body:content,
keepalive:useKeepalive
});
// FIX: kalau file backup lama sudah dihapus manual dr Drive (404), fileId
// basi di D.googleDrive.fileId dulu TIDAK PERNAH direset -> setiap upload
// berikutnya SELALU gagal 404 lagi (stuck permanen). Reset dulu di sini
// supaya jalur "else" di bawah (create file baru) yang jalan pada retry.
if(res.status===404){ D.googleDrive.fileId=null; gdriveThrowForFailedRes(res); }
if(!res.ok) gdriveThrowForFailedRes(res);
D.googleDrive.fileId=fileId;
} else {
const metadata={name:'backup-keluarga-W.json',mimeType:'application/json'};
const boundary='kwboundary'+Date.now();
const body=`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`;
const res=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',{
method:'POST',
headers:{'Authorization':'Bearer '+gdriveAccessToken,'Content-Type':'multipart/related; boundary='+boundary},
body,
keepalive:useKeepalive
});
if(!res.ok) gdriveThrowForFailedRes(res);
const data=await res.json();
D.googleDrive.fileId=data.id;
}
D.googleDrive.lastSync=new Date().toISOString();
save();
renderGDriveSettings();
if(!silent)toast('✅ Backup tersimpan ke Google Drive');
return true;
}catch(e){
if(silent)throw e;
toast('❌ Gagal backup ke Drive: '+e.message);
}
}
function gdriveToggleAutoSync(checked){
D.googleDrive.autoSync=checked;save();
if(checked && !gdriveAccessToken){toast('ℹ️ Hubungkan Google Drive dulu. Auto-sync berjalan tiap beberapa menit selama app terbuka, & sekali lagi pas app ditutup/pindah (bukan saat sudah tertutup total)');}
}
async function gdriveDownloadBackup(){
if(_saveGuards['driveDownload'])return;
_saveGuards['driveDownload']=true;
try{
await _gdriveDownloadBackupInner();
} finally {
_saveGuards['driveDownload']=false;
}
}
async function _gdriveDownloadBackupInner(){
toast('⏳ Mencari file backup di Google Drive...');
try{
let fileId=D.googleDrive.fileId;
if(!fileId){
const q=encodeURIComponent("name='backup-keluarga-W.json' and trashed=false");
const res=await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`,{
headers:{'Authorization':'Bearer '+gdriveAccessToken}
});
if(!res.ok) gdriveThrowForFailedRes(res);
const data=await res.json();
if(!data.files||!data.files.length){toast('⚠️ Tidak ditemukan file backup di Google Drive akun ini.');return;}
fileId=data.files[0].id;
}
const fileRes=await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,{
headers:{'Authorization':'Bearer '+gdriveAccessToken}
});
// FIX: sama seperti upload — fileId basi (file sudah dihapus manual dr
// Drive) dulu bikin restore SELALU gagal 404 tanpa pernah reset, walau
// nama filenya masih ada versi lain hasil pencarian ulang by-name.
if(fileRes.status===404){ D.googleDrive.fileId=null; }
if(!fileRes.ok) gdriveThrowForFailedRes(fileRes);
const imp=await fileRes.json();
const confirmed=await askConfirm('Data yang ada di HP ini sekarang akan digabung/ditimpa dengan data dari Drive. Lanjutkan?',{title:'Restore dari Google Drive',danger:false,okText:'Ya, Restore',icon:'☁️'});
if(!confirmed)return;
const ok=await applyRestoredData(imp);
if(ok){D.googleDrive.fileId=fileId;saveFlush();}
if(ok)toast('✅ Data berhasil di-restore dari Google Drive!');
}catch(e){
toast('❌ Gagal restore dari Drive: '+e.message);
}
}
