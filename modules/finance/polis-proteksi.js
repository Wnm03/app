// modules/finance/polis-proteksi.js — S3114
// Data polis asuransi/BPJS resmi + modal "Polis & Proteksi". Dibaca oleh getPolisRingkas()/getProteksiStatus()
// (cash-projection.js) dan getDanaMusiman() (premi tahunan = jatuh tempo perpanjangan).
//
// Penyimpanan: D.profile.polis = [{id,jenis,nama,premi,freq,berakhir,pertanggungan}]. Sengaja di dalam D.profile
// (bukan kunci D baru): profil sudah ikut ekspor/impor backup utuh, jadi tidak perlu mengubah backup-restore.js,
// daftar kunci impor, atau migrasi. Backup lama tanpa field ini tetap valid (dianggap daftar kosong).
//  jenis: bpjs | kesehatan | jiwa | kendaraan | lainnya    freq: bulanan | tahunan
//  berakhir: 'YYYY-MM-DD' atau '' (tanpa batas)           pertanggungan: uang pertanggungan (opsional, Rp)
// Modal dibuat lewat JS saat pertama dibuka (tidak menyentuh MODAL_HTML).
const POLIS_JENIS = { bpjs: 'BPJS', kesehatan: 'Asuransi kesehatan', jiwa: 'Asuransi jiwa', kendaraan: 'Asuransi kendaraan', lainnya: 'Lainnya' };

function _polisNum(v) {
  if (v === null || v === undefined || String(v).trim() === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : NaN;
  const n = (typeof parsePzNum === 'function') ? parsePzNum(v) : Number(String(v).replace(/[^\d-]/g, ''));
  return Number.isFinite(n) ? Math.round(n) : NaN;
}

// normalizePolisInput(raw) -> {ok:true,polis} | {ok:false,msg}. Murni, tidak menulis ke D.
function normalizePolisInput(raw) {
  const r = raw || {};
  const jenis = String(r.jenis || '');
  if (!Object.prototype.hasOwnProperty.call(POLIS_JENIS, jenis)) return { ok: false, msg: 'Pilih jenis polis.' };
  const nama = String(r.nama || '').trim();
  if (!nama) return { ok: false, msg: 'Isi nama polis / penyedia.' };
  const freq = String(r.freq || 'bulanan');
  if (freq !== 'bulanan' && freq !== 'tahunan') return { ok: false, msg: 'Frekuensi premi harus bulanan atau tahunan.' };
  const premi = _polisNum(r.premi);
  if (!Number.isFinite(premi) || premi < 0) return { ok: false, msg: 'Premi tidak valid.' };
  const pertanggungan = _polisNum(r.pertanggungan);
  if (!Number.isFinite(pertanggungan) || pertanggungan < 0) return { ok: false, msg: 'Uang pertanggungan tidak valid.' };
  const berakhir = String(r.berakhir || '').trim();
  if (berakhir) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(berakhir);
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
    if (!d || d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return { ok: false, msg: 'Tanggal berakhir tidak valid (format YYYY-MM-DD).' };
  }
  return { ok: true, polis: { jenis, nama: nama.slice(0, 80), premi, freq, berakhir, pertanggungan } };
}

function _polisArr(create) {
  if (!D.profile || typeof D.profile !== 'object') { if (!create) return []; D.profile = {}; }
  if (!Array.isArray(D.profile.polis)) { if (!create) return []; D.profile.polis = []; }
  return D.profile.polis;
}

function tambahPolis(raw) {
  const v = normalizePolisInput(raw);
  if (!v.ok) return v;
  const id = (typeof uid === 'function') ? uid() : 'pol_' + Date.now();
  const polis = Object.assign({ id }, v.polis);
  _polisArr(true).push(polis);
  if (typeof save === 'function') save();
  return { ok: true, polis };
}

function ubahPolis(id, raw) {
  const arr = _polisArr(false);
  const i = arr.findIndex(p => p && String(p.id) === String(id));
  if (i < 0) return { ok: false, msg: 'Polis tidak ditemukan.' };
  const v = normalizePolisInput(raw);
  if (!v.ok) return v;
  arr[i] = Object.assign({ id: arr[i].id }, v.polis);
  if (typeof save === 'function') save();
  return { ok: true, polis: arr[i] };
}

function hapusPolis(id) {
  const arr = _polisArr(false);
  const i = arr.findIndex(p => p && String(p.id) === String(id));
  if (i < 0) return { ok: false, msg: 'Polis tidak ditemukan.' };
  arr.splice(i, 1);
  if (typeof save === 'function') save();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// UI modal "Polis & Proteksi"
// ---------------------------------------------------------------------------
function _polisEnsureModal() {
  if (document.getElementById('polisModal')) return;
  const jenisOpts = Object.keys(POLIS_JENIS).map(k => `<option value="${k}">${escapeHtml(POLIS_JENIS[k])}</option>`).join('');
  document.body.insertAdjacentHTML('beforeend', `
<div class="overlay" id="polisModal" role="dialog" aria-modal="true" aria-labelledby="polisModal-title">
  <div class="modal">
    <div class="modal-handle"></div>
    <div class="modal-title" id="polisModal-title"><span>Polis &amp; Proteksi</span><button class="modal-close" data-action="closeModal" data-args='["polisModal"]' aria-label="Tutup">✕</button></div>
    <div class="u-hint10">Catat BPJS dan polis asuransi Anda supaya Status Proteksi memakai data resmi, bukan tebakan dari nama tagihan. Premi tahunan ikut dihitung di Dana Musiman.</div>
    <div id="polisList" class="u-mb10"></div>
    <div style="font-size:12px;font-weight:700;margin-bottom:6px" id="polisFormTitle">Tambah polis</div>
    <input type="hidden" id="polisEditId" value="">
    <div class="fg"><label class="fl" for="polisJenis">Jenis</label><select class="fi" id="polisJenis">${jenisOpts}</select></div>
    <div class="fg"><label class="fl" for="polisNama">Nama polis / penyedia</label><input type="text" class="fi" id="polisNama" maxlength="80" placeholder="mis. BPJS Kesehatan Kelas 2, AIA Life"></div>
    <div class="fg"><label class="fl" for="polisPremi">Premi (Rp)</label><input type="text" inputmode="numeric" class="fi" id="polisPremi" placeholder="0"></div>
    <div class="fg"><label class="fl" for="polisFreq">Dibayar</label><select class="fi" id="polisFreq"><option value="bulanan">Bulanan</option><option value="tahunan">Tahunan</option></select></div>
    <div class="fg"><label class="fl" for="polisBerakhir">Berlaku sampai / jatuh tempo perpanjangan (opsional)</label><input type="date" class="fi" id="polisBerakhir"></div>
    <div class="fg u-mb8"><label class="fl" for="polisPertanggungan">Uang pertanggungan (Rp, opsional)</label><input type="text" inputmode="numeric" class="fi" id="polisPertanggungan" placeholder="0"></div>
    <button class="btn btn-primary btn-full" data-action="savePolisForm">Simpan polis</button>
  </div>
</div>`);
}

function _polisFillForm(p) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  set('polisEditId', p ? String(p.id) : '');
  set('polisJenis', p ? p.jenis : 'kesehatan');
  set('polisNama', p ? p.nama : '');
  set('polisPremi', p && p.premi ? p.premi : '');
  set('polisFreq', p ? (p.freq === 'tahunan' ? 'tahunan' : 'bulanan') : 'bulanan');
  set('polisBerakhir', p ? (p.berakhir || '') : '');
  set('polisPertanggungan', p && p.pertanggungan ? p.pertanggungan : '');
  const t = document.getElementById('polisFormTitle');
  if (t) t.textContent = p ? 'Ubah polis' : 'Tambah polis';
}

function renderPolisList() {
  const el = document.getElementById('polisList');
  if (!el) return;
  const r = (typeof getPolisRingkas === 'function') ? getPolisRingkas() : { list: [] };
  if (!r.list.length) {
    el.innerHTML = '<div class="u-fs11 u-t2">Belum ada polis tercatat.</div>';
    return;
  }
  const fm = (n) => (typeof fmtFull === 'function' ? fmtFull(n) : String(n));
  const badge = (p) => p.status === 'berakhir' ? '⛔ berakhir ' + p.berakhir : (p.status === 'segera' ? '⚠️ ' + p.hari + ' hari lagi (' + p.berakhir + ')' : (p.berakhir ? '✅ sampai ' + p.berakhir : '✅ aktif'));
  el.innerHTML = r.list.map(p => `<div style="border:1px solid var(--border);border-radius:8px;padding:6px 8px;margin-bottom:6px">
<div class="u-flex u-jcb u-fs12"><b>${escapeHtml(p.nama)}</b><span>${escapeHtml(POLIS_JENIS[p.jenis] || p.jenis || '')}</span></div>
<div class="u-fs11 u-t2">${fm(p.premi)} / ${p.freq === 'tahunan' ? 'tahun' : 'bulan'} · ${escapeHtml(badge(p))}${p.pertanggungan ? ' · UP ' + fm(p.pertanggungan) : ''}</div>
<div class="u-flex u-mt4" style="gap:8px"><button class="btn btn-ghost btn-sm" data-action="openPolisModal" data-args='${escapeHtml(JSON.stringify([String(p.id)]))}'>✏️ Ubah</button><button class="btn btn-ghost btn-sm" data-action="hapusPolisUi" data-args='${escapeHtml(JSON.stringify([String(p.id)]))}'>🗑 Hapus</button></div>
</div>`).join('') + `<div class="u-fs11 u-t2">Total premi aktif ≈ ${fm(r.premiPerBulan)}/bulan</div>`;
}

// openPolisModal(id?) — tanpa id: daftar + form tambah; dengan id: form diisi untuk ubah.
function openPolisModal(id) {
  _polisEnsureModal();
  const p = (id !== undefined && id !== null && id !== '') ? _polisArr(false).find(x => x && String(x.id) === String(id)) : null;
  _polisFillForm(p || null);
  renderPolisList();
  openModal('polisModal');
}

function _polisRefreshViews() {
  try { if (typeof FinancialRiskDashboardPresenter !== 'undefined') FinancialRiskDashboardPresenter.render(); } catch (e) { console.warn('polis: gagal render ulang Risk Dashboard', e); }
  try { if (typeof renderDashboard === 'function') renderDashboard(); } catch (e) { console.warn('polis: gagal render ulang dashboard', e); }
}

function savePolisForm() {
  const v = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
  const raw = { jenis: v('polisJenis'), nama: v('polisNama'), premi: v('polisPremi'), freq: v('polisFreq'), berakhir: v('polisBerakhir'), pertanggungan: v('polisPertanggungan') };
  const editId = v('polisEditId');
  const r = editId ? ubahPolis(editId, raw) : tambahPolis(raw);
  if (!r.ok) { if (typeof toast === 'function') toast('⚠️ ' + r.msg); return; }
  if (typeof toast === 'function') toast(editId ? '✅ Polis diperbarui' : '✅ Polis disimpan');
  _polisFillForm(null);
  renderPolisList();
  _polisRefreshViews();
}

async function hapusPolisUi(id) {
  const p = _polisArr(false).find(x => x && String(x.id) === String(id));
  if (!p) return;
  const ok = (typeof askConfirm === 'function') ? await askConfirm('Hapus polis "' + p.nama + '"?', { danger: true, okText: 'Hapus' }) : true;
  if (!ok) return;
  const r = hapusPolis(id);
  if (!r.ok) { if (typeof toast === 'function') toast('⚠️ ' + r.msg); return; }
  if (typeof toast === 'function') toast('🗑 Polis dihapus');
  _polisFillForm(null);
  renderPolisList();
  _polisRefreshViews();
}
