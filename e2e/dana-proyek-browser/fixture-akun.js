// Adaptor fixture E2E: peran "rekening yang memuat porsi pemilik lain" (dulu hard-code acc_bri) diturunkan dari backup.
// Backup 28 Nov: BRI 100% SELF; porsi "home in" ada di rekening khusus -> ACC_PORSI. Backup lama (BRI memuat porsi) tetap jalan.
const HOME_DEFAULT='1794734731912';
const nonSelf=a=>Array.isArray(a&&a.owners)?a.owners.filter(o=>o&&!o.isSelf&&o.ownerId!=='SELF'&&Number(o.porsi)>0):[];
exports.adapt=function(BK){
 const accs=BK.accounts||[];
 const bri=accs.find(a=>a.id==='acc_bri');
 const homeOf=a=>nonSelf(a).find(o=>String(o.ownerId)===HOME_DEFAULT);
 const carrier=(bri&&homeOf(bri)&&bri)||accs.find(a=>homeOf(a))||bri;
 const ACC_PORSI=carrier?carrier.id:'acc_bri';
 const HOME=carrier&&homeOf(carrier)?String(homeOf(carrier).ownerId):HOME_DEFAULT;
 let repointed=0;
 if(ACC_PORSI!=='acc_bri')(BK.bills||[]).forEach(b=>{if(b.accountId==='acc_bri'&&String(b.deductionOwnerId)===HOME){b.accountId=ACC_PORSI;repointed++;}});
 return{ACC_PORSI,HOME,repointed,SELF_ACC:'acc_cash'};
};
// S2850/S2851 menguji proyek NON-klien (talangan). Backup 28 Nov mengklasifikasi proyek ini 'klien' (20 Nov) -> kembalikan ke belum-diklasifikasi untuk fixture.
exports.proyekNonKlien=function(BK,projId){
 const pj=(BK.renovProjects||[]).find(x=>String(x.id)===String(projId));
 if(pj&&pj.dana==='klien'){delete pj.dana;pj.danaHistory=[];return true;}
 return false;
};
// S2854 (aksi chat pay_piutang name:'istri'): app sengaja menolak nama ambigu (S2853). Backup 28 Nov punya >1 piutang 'istri' belum lunas
// -> fixture menyisakan satu (yang pertama, tertua); sisanya diberi nama lain agar skenario pelunasan sebagian tetap tidak ambigu.
exports.piutangTunggal=function(BK,name){
 let kept=false,renamed=0;
 (BK.piutang||[]).forEach(x=>{
  if(!x||x.lunas||String(x.name||'').trim().toLowerCase()!==String(name).toLowerCase())return;
  if(!kept){kept=true;return;}
  x.name='UJI-lain-'+x.id;renamed++;
 });
 return renamed;
};
