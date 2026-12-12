#!/usr/bin/env node
'use strict';
// S3209 — koreksi backup: talangan titipan palsu pada pembayaran proyek dana==='klien'.
// Pakai: node scripts/koreksi-backup-talangan-ganda-s3209.js backup.json [keluar.json]   (tanpa keluar.json = dry-run, tidak menulis)
// Aturan: expense bertanda titipanTalangan yang tertaut proyek dana klien = dana proyek -> lepas penanda talangan, hapus piutang talangan BELUM lunas,
// samakan deductionOwnerId transaksi + tagihan tertaut ke 'SELF' (sama dgn biaya proyek lain). Piutang yang sudah ada pelunasan TIDAK disentuh (dilaporkan).
const fs=require('fs');
function koreksi(d){
  const rep={tx:[],piutangDihapus:[],piutangDilewati:[],tagihan:[]};
  const proj=id=>(d.renovProjects||[]).find(p=>String(p.id)===String(id));
  for(const t of d.transactions||[]){
    if(t.type!=='expense'||t.titipanTalangan!==true||!t.renovProjectLinkId)continue;
    const p=proj(t.renovProjectLinkId);if(!p||p.dana!=='klien')continue;
    const pi=(d.piutang||[]).find(x=>x&&String(x.autoTxId)===String(t.id));
    if(pi&&(pi.lunas||(pi.payments&&pi.payments.length)||pi.linkedPayoffTxId)){rep.piutangDilewati.push(pi.id);continue;}
    if(pi){d.piutang.splice(d.piutang.indexOf(pi),1);rep.piutangDihapus.push({id:pi.id,nilai:pi.nilai});}
    delete t.titipanTalangan;delete t.titipanLinkId;t.deductionOwnerId='SELF';rep.tx.push(t.id);
  }
  // samakan pemilik tagihan proyek klien yg pembayarannya sudah dikoreksi / berpemilik non-SELF tapi dibayar dari dana proyek
  for(const arr of [d.bills||[],d.billsArchive||[]])for(const b of arr){
    if(!b.renovProjectLinkId||!b.deductionOwnerId||b.deductionOwnerId==='SELF')continue;
    const p=proj(b.renovProjectLinkId);if(!p||p.dana!=='klien')continue;
    const paidTxs=(d.transactions||[]).filter(t=>String(t.billLinkId)===String(b.id));
    if(paidTxs.length&&paidTxs.every(t=>t.deductionOwnerId==='SELF')){b.deductionOwnerId='SELF';rep.tagihan.push(b.id);}
  }
  return rep;
}
// Segel ulang checksum (algoritma sama dgn pwa-production-hardening.js: SHA-256 dari JSON.stringify(payload tanpa _integrity)).
function segel(d){
  const crypto=require('crypto');
  const copy=Object.assign({},d);delete copy._integrity;
  const hash=crypto.createHash('sha256').update(JSON.stringify(copy),'utf8').digest('hex');
  return Object.assign(copy,{_integrity:{algorithm:'SHA-256',payloadHash:hash,createdAt:new Date().toISOString()}});
}
function integritasOk(d){
  if(!d._integrity)return true;
  const copy=Object.assign({},d);delete copy._integrity;
  return require('crypto').createHash('sha256').update(JSON.stringify(copy),'utf8').digest('hex')===d._integrity.payloadHash;
}
module.exports={koreksi,segel,integritasOk};
if(require.main===module){
  const [,, inp, out]=process.argv;
  if(!inp){console.error('pakai: node scripts/koreksi-backup-talangan-ganda-s3209.js backup.json [keluar.json]');process.exit(2);}
  const d=JSON.parse(fs.readFileSync(inp,'utf8'));
  console.log('integritas file asli:',integritasOk(d)?'OK':'TIDAK COCOK (file asli sudah berubah)');
  const rep=koreksi(d);
  console.log(JSON.stringify(rep,null,1));
  if(out){fs.writeFileSync(out,JSON.stringify(segel(d)));console.log('ditulis:',out);}else console.log('(dry-run, tidak menulis)');
}
