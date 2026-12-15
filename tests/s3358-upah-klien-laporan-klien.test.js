'use strict';
// S3358: upah ke proyek klien (payments[] + sumberDana), laporan proyek klien satu layar, CSV/PDF klien.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const rd=f=>fs.readFileSync(f,'utf8');
test('selector sumber dana upah klien + validasi tautan/sumber dana sebelum simpan',()=>{
  const t=rd('modules/business/tukang-absensi.js'),b=rd('modules/finance/transaksi-b.js');
  assert.ok(t.includes('_syncSumberDana()')&&t.includes('id="txTukangSumber"')&&t.includes('klienLinkCheck()')&&t.includes('_klienLinkedProject()'));
  assert.ok(t.includes("value=\"talangan-tagih\"")&&t.includes("value=\"talangan-pribadi\"")&&t.includes("sel.value=isProjAcc?'proyek':''"));
  assert.match(b,/Tukang\.klienLinkCheck\(\);if\(!_kl\.ok\)\{toast\('⚠️ '\+_kl\.reason\);return;\}/);
});
test('sumber dana ditangkap sebelum hint dibersihkan (applyPendingPayment -> applyTxRenovFromTx)',()=>{
  const t=rd('modules/business/tukang-absensi.js'),r=rd('modules/finance/tx-renov.js');
  assert.ok(t.indexOf('Tukang._sumberUpah=_kl&&_kl.klien?_kl.sumber:null')<t.indexOf('Tukang._hidePayHint();\n},\n// S3347'));
  assert.ok(r.includes("Tukang._sumberUpah")&&r.includes('upahTukang:true')&&r.includes("renovPaymentId:payId"));
});
test('item upah klien memakai payments[] + sumberDana dan piutang talangan-tagih',()=>{
  const r=rd('modules/finance/tx-renov.js');
  assert.match(r,/_wage&&p\.dana==='klien'/);
  assert.match(r,/payments:\[\{id:payId,txId:txId,amount:amt,date:date,accountId:accId,label:'Upah tukang',sumberDana:_sd\}\]/);
  assert.ok(r.includes("_sd==='talangan-tagih'&&typeof renovEnsureTalanganPiutang==='function'"));
});
test('hapus transaksi upah klien menghapus item upah otomatis (payments[] kosong)',()=>{
  assert.ok(rd('modules/home/renovasi.js').includes('if(it.upahTukang&&!it.payments.length)p.items=p.items.filter'));
});
test('laporan proyek klien memakai ulang mesin yang ada dan dana tertahan sama dgn panel',()=>{
  const s=rd('modules/home/renovasi.js');
  const fn=s.slice(s.indexOf('function renovKlienReport('),s.indexOf('function renovBiayaProyek('));
  for(const m of ['renovBiayaProyek(p)','_renovFundCalc(p,incoming,b.paid)','renovClientFundState(p)','renovLabaSummary(p)','renovLabaBersihEfektif(p)','renovBagiHasilRows(p)','renovPersonalReport(p)','renovDanaTertahan(p)'])assert.ok(fn.includes(m),m);
  assert.ok(s.includes("Renov.openLaporanKlien")&&s.includes('openLaporanKlien(projectId)'));
});
test('CSV/PDF proyek klien: ringkasan dana, upah per tukang, upah dibayar langsung (bukan biaya proyek)',()=>{
  const s=rd('modules/home/renovasi.js');
  assert.ok(s.includes("'=== RINGKASAN DANA KLIEN ==='")&&s.includes("DI LUAR ITEM, BUKAN BIAYA PROYEK")&&s.includes("section('Dana & Talangan')")&&s.includes("section('Upah Dibayar Langsung (bukan biaya proyek)')"));
});
