#!/usr/bin/env node
'use strict';
// S3211 — seragamkan huruf besar/kecil nama subkategori lintas kategori pada backup (Aksesoris/aksesoris, Bensin/bensin, BPJS/Bpjs, ...).
// Pakai: node scripts/seragamkan-subkategori-backup-s3211.js backup.json [keluar.json]   (tanpa keluar.json = dry-run)
// Bentuk kanonik = ejaan yang paling sering; seri -> ejaan berawalan huruf besar, lalu urutan abjad. Hanya teks nama yang berubah (id tetap).
const fs=require('fs');
const {segel,integritasOk}=require('./koreksi-backup-talangan-ganda-s3209.js');
function kanonik(d){
  const cnt={};
  for(const t of ['income','expense'])for(const c of (d.categories&&d.categories[t])||[])for(const s of c.subs||[]){
    const v=String(s.name||'').trim();if(!v)continue;const k=v.toLocaleLowerCase();(cnt[k]=cnt[k]||{})[v]=((cnt[k]||{})[v]||0)+1;
  }
  const out={};
  for(const k in cnt){
    out[k]=Object.keys(cnt[k]).sort((a,b)=>cnt[k][b]-cnt[k][a]||(/^[A-Z]/.test(b)-/^[A-Z]/.test(a))||(a<b?-1:1))[0];
  }
  return out;
}
function seragamkan(d){
  const map=kanonik(d),rep={sub:[],tx:0};
  for(const t of ['income','expense'])for(const c of (d.categories&&d.categories[t])||[])for(const s of c.subs||[]){
    const k=String(s.name||'').trim().toLocaleLowerCase(),v=map[k];
    if(v&&s.name!==v){rep.sub.push({kategori:c.name,dari:s.name,ke:v});s.name=v;}
  }
  for(const x of d.transactions||[]){
    if(!x||!x.subcategory)continue;
    const v=map[String(x.subcategory).trim().toLocaleLowerCase()];
    if(v&&x.subcategory!==v){x.subcategory=v;rep.tx++;}
  }
  return rep;
}
module.exports={kanonik,seragamkan};
if(require.main===module){
  const [,, inp, outp]=process.argv;
  if(!inp){console.error('Pakai: node seragamkan-subkategori-backup-s3211.js in.json [out.json]');process.exit(2);}
  const d=JSON.parse(fs.readFileSync(inp,'utf8'));
  if(!integritasOk(d)){console.error('Checksum backup tidak cocok; berhenti.');process.exit(1);}
  const rep=seragamkan(d);
  console.log('subkategori diubah:',rep.sub.length,'| transaksi diubah:',rep.tx);
  rep.sub.forEach(r=>console.log(' ',r.kategori+':',r.dari,'->',r.ke));
  if(outp){fs.writeFileSync(outp,JSON.stringify(segel(d)));console.log('ditulis',outp);}else console.log('(dry-run)');
}
