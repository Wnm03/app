// investasi-price-feed.js — InvestmentPriceFeed: harga pasar otomatis untuk holding investasi.
//
// LATAR BELAKANG: sebelumnya `currentPrice` di D.investments[] HANYA diisi manual (tidak ada
// fetch harga emas/kripto/saham di modules/asset). Modul ini menambah jalur OPT-IN per holding
// tanpa mengubah perilaku holding lama: holding tanpa `autoPrice` tetap 100% manual.
//
// MODEL DATA (ADITIF, semua opsional — holding lama tidak punya field ini sama sekali):
//   h.autoPrice = { provider:'crypto'|'gold', symbol?:string, factor:number, purity?:number }
//     - provider 'crypto': symbol = id CoinGecko (mis. 'bitcoin'); harga IDR per 1 koin.
//     - provider 'gold'  : harga spot emas per gram (XAU, IDR); purity 0..1 (750 -> 0.75).
//     - factor           : jumlah aset dasar (koin / gram) untuk SATU unit holding. Wajib,
//                          karena banyak holding memakai unit=1 dengan harga = nilai total.
//     currentPrice = hargaPasarIDR * factor * (purity||1), dibulatkan ke rupiah.
//   h.priceUpdatedAt (ISO), h.priceSourceLabel (teks), h.priceError (teks | tidak ada).
//
// ATURAN KESELAMATAN:
//   - Gagal fetch / respons tidak valid => currentPrice TIDAK disentuh (harga lama dipertahankan).
//   - Tulis lewat Investment.updateHolding() (jalur yang sama dengan edit manual) supaya sinkron
//     Buku Utang titipan, Kekayaan Bersih, dsb tetap konsisten.
//   - Lompatan >10x / <0.1x dari harga auto sebelumnya ditolak (guard salah-konfigurasi).
//   - Tidak pernah throw ke pemanggil; hasil dilaporkan lewat objek ringkasan.
//   - Saham & reksa dana BELUM didukung (tidak ada API gratis tanpa-kunci + CORS yang andal):
//     tetap manual. PROVIDERS bisa ditambah tanpa mengubah sisanya.
//
// fetch di-inject (opts.fetchFn) supaya bisa dites tanpa jaringan.

const INV_PRICE_TTL_MS = 6 * 60 * 60 * 1000;        // harga dianggap basi setelah 6 jam
const INV_PRICE_BACKOFF_MS = 15 * 60 * 1000;        // jeda setelah gagal sebelum auto-refresh lagi
const INV_PRICE_TIMEOUT_MS = 10000;
const INV_TROY_OZ_GRAM = 31.1034768;
const INV_CRYPTO_ALIASES = {
  btc: 'bitcoin', eth: 'ethereum', sol: 'solana', bnb: 'binancecoin', xrp: 'ripple',
  ada: 'cardano', doge: 'dogecoin', tao: 'bittensor', bgb: 'bitget-token', usdt: 'tether',
  usdc: 'usd-coin', dot: 'polkadot', avax: 'avalanche-2', link: 'chainlink', ton: 'the-open-network',
  trx: 'tron', matic: 'matic-network', ltc: 'litecoin',
};

function _ipNow() { return Date.now(); }
// S3136 (#20): pesan galat jaringan berbahasa Indonesia (bukan "Failed to fetch" mentah).
function _ipErrMsg(e, fallback) {
  const m = (e && e.message) || '';
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(m)) return 'Tidak ada koneksi internet / server harga tidak terjangkau';
  if (e && e.name === 'AbortError') return 'Waktu habis saat mengambil harga';
  return m || fallback;
}
function _ipNum(v) { const n = Number(v); return Number.isFinite(n) ? n : NaN; }

async function _ipGetJson(fetchFn, url) {
  const ctl = (typeof window !== 'undefined' && typeof window.AbortController === 'function') ? new window.AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), INV_PRICE_TIMEOUT_MS) : null;
  try {
    const res = await fetchFn(url, ctl ? { signal: ctl.signal } : undefined);
    if (!res || !res.ok) throw new Error('HTTP ' + (res && res.status));
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// kurs USD->IDR + (opsional) XAU per USD dari open.er-api.com (domain ini sudah ada di CSP)
async function _ipErRates(fetchFn) {
  const j = await _ipGetJson(fetchFn, 'https://open.er-api.com/v6/latest/USD');
  const r = j && j.rates;
  const idr = _ipNum(r && r.IDR);
  if (!(idr > 0)) throw new Error('Kurs USD/IDR tidak valid');
  const xau = _ipNum(r && r.XAU); // ons emas per 1 USD
  return { idr, usdPerOz: xau > 0 ? 1 / xau : NaN };
}

const INV_PRICE_PROVIDERS = {
  crypto: {
    label: 'Kripto (CoinGecko)',
    sourceLabel: 'CoinGecko',
    needsSymbol: true,
    normalizeSymbol(s) {
      const k = String(s || '').trim().toLowerCase();
      return INV_CRYPTO_ALIASES[k] || k;
    },
    // keys: array symbol ter-normalisasi unik -> { symbol: hargaIDRperKoin }
    async fetchBatch(keys, fetchFn) {
      const ids = keys.map(encodeURIComponent).join(',');
      const j = await _ipGetJson(fetchFn, 'https://api.coingecko.com/api/v3/simple/price?ids=' + ids + '&vs_currencies=idr');
      const out = {};
      keys.forEach((k) => {
        const p = _ipNum(j && j[k] && j[k].idr);
        if (p > 0) out[k] = p;
      });
      return out;
    },
  },
  gold: {
    label: 'Emas (harga spot dunia)',
    sourceLabel: 'Spot XAU × kurs IDR',
    needsSymbol: false,
    normalizeSymbol() { return 'XAU'; },
    async fetchBatch(keys, fetchFn) {
      const er = await _ipErRates(fetchFn);
      let usdPerOz = NaN;
      try {
        const g = await _ipGetJson(fetchFn, 'https://api.gold-api.com/price/XAU');
        usdPerOz = _ipNum(g && (g.price != null ? g.price : g.rate));
      } catch (e) { usdPerOz = NaN; }
      if (!(usdPerOz > 0)) usdPerOz = er.usdPerOz; // cadangan: XAU dari open.er-api.com
      if (!(usdPerOz > 0)) throw new Error('Harga emas tidak tersedia');
      const perGram = (usdPerOz * er.idr) / INV_TROY_OZ_GRAM;
      const out = {};
      keys.forEach((k) => { out[k] = perGram; });
      return out;
    },
  },
};

const InvestmentPriceFeed = {
  PROVIDERS: INV_PRICE_PROVIDERS,
  TTL_MS: INV_PRICE_TTL_MS,
  _inflight: false,
  _lastFailAt: 0,

  // true kalau holding punya konfigurasi auto yang valid
  isEnabled(h) {
    const c = h && h.autoPrice;
    if (!c || !INV_PRICE_PROVIDERS[c.provider]) return false;
    if (!(_ipNum(c.factor) > 0)) return false;
    if (INV_PRICE_PROVIDERS[c.provider].needsSymbol && !String(c.symbol || '').trim()) return false;
    return true;
  },

  listEnabled() {
    const rows = (typeof Investment !== 'undefined' && Investment.getHoldings) ? Investment.getHoldings() : [];
    return rows.filter((h) => InvestmentPriceFeed.isEnabled(h));
  },

  // validasi + normalisasi konfigurasi dari form. Balikin {ok,config|error}
  buildConfig({ provider, symbol, factor, purity } = {}) {
    const p = INV_PRICE_PROVIDERS[provider];
    if (!p) return { ok: false, error: 'Sumber harga tidak dikenal' };
    const f = _ipNum(factor);
    if (!(f > 0) || f > 1e12) return { ok: false, error: 'Jumlah aset per unit harus lebih dari 0' };
    const cfg = { provider, factor: f };
    if (p.needsSymbol) {
      const s = p.normalizeSymbol(symbol);
      if (!s || !/^[a-z0-9._-]{1,64}$/.test(s)) return { ok: false, error: 'ID koin tidak valid (contoh: bitcoin / BTC)' };
      cfg.symbol = s;
    }
    if (provider === 'gold') {
      const pu = (purity === '' || purity == null) ? 1 : _ipNum(purity);
      if (!(pu > 0 && pu <= 1)) return { ok: false, error: 'Kadar emas harus 0–1 (750 = 0.75)' };
      cfg.purity = pu;
    }
    return { ok: true, config: cfg };
  },

  // S3117 — nilai tingkat perubahan prev -> next. level: 'ok' (0.5x–2x), 'warn' (di luar itu),
  // 'danger' (>10x / <0.1x, sama dengan ambang guard refresh), 'bad' (next tidak valid).
  // Tanpa harga lama yang valid (holding baru) tidak ada pembanding: level 'ok', ratio NaN.
  evaluateChange(prev, next) {
    const p = _ipNum(prev), n = _ipNum(next);
    if (!(n > 0)) return { level: 'bad', ratio: NaN };
    if (!(p > 0)) return { level: 'ok', ratio: NaN };
    const ratio = n / p;
    const level = (ratio > 10 || ratio < 0.1) ? 'danger' : ((ratio > 2 || ratio < 0.5) ? 'warn' : 'ok');
    return { level, ratio };
  },

  // S3117 — pratinjau TANPA menulis apa pun: ambil harga pasar untuk cfg, hitung nilai baru,
  // bandingkan dengan prevPrice (harga yang sekarang tersimpan). Tidak pernah throw.
  // -> {ok:true, from, to, unitPx, ratio, level} | {ok:false, reason}
  async preview(cfg, prevPrice, opts = {}) {
    try {
      if (!cfg || !INV_PRICE_PROVIDERS[cfg.provider]) return { ok: false, reason: 'Sumber harga tidak dikenal' };
      const fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
      if (!fetchFn) return { ok: false, reason: 'Tidak ada koneksi' };
      const P = INV_PRICE_PROVIDERS[cfg.provider];
      const key = P.normalizeSymbol(cfg.symbol);
      let quotes;
      try { quotes = await P.fetchBatch([key], fetchFn); } catch (e) { return { ok: false, reason: _ipErrMsg(e, 'Gagal mengambil harga') }; }
      const unitPx = quotes ? quotes[key] : NaN;
      if (!(unitPx > 0)) return { ok: false, reason: 'Harga "' + key + '" tidak ditemukan' };
      const to = Math.round(unitPx * cfg.factor * (cfg.purity || 1));
      const from = _ipNum(prevPrice);
      const ev = InvestmentPriceFeed.evaluateChange(from, to);
      if (ev.level === 'bad') return { ok: false, reason: 'Hasil hitung tidak valid' };
      return { ok: true, from: from > 0 ? from : null, to, unitPx, ratio: ev.ratio, level: ev.level };
    } catch (e) {
      return { ok: false, reason: (e && e.message) || 'Gagal membuat pratinjau' };
    }
  },

  // simpan / hapus konfigurasi (cfg null = kembali manual). Tidak mengubah currentPrice.
  configure(id, cfg) {
    const h = Investment.getHolding(id);
    if (!h) throw new Error('Holding tidak ditemukan');
    if (!cfg) {
      delete h.autoPrice; delete h.priceUpdatedAt; delete h.priceSourceLabel; delete h.priceError;
    } else {
      if (!h.autoPrice) delete h.priceUpdatedAt; // S3139: stempel manual tidak boleh dianggap segar oleh isStale()
      h.autoPrice = cfg;
      delete h.priceError;
    }
    if (typeof save === 'function') save();
    return h;
  },

  isStale(h, now) {
    if (!InvestmentPriceFeed.isEnabled(h)) return false;
    const t = h.priceUpdatedAt ? Date.parse(h.priceUpdatedAt) : NaN;
    return !(t > 0) || ((now || _ipNow()) - t) > INV_PRICE_TTL_MS;
  },

  // refresh({ids?, force?, fetchFn?}) -> {updated:[{id,name,from,to}], failed:[{id,name,reason}], skipped:n}
  async refresh(opts = {}) {
    const res = { updated: [], failed: [], skipped: 0 };
    if (typeof Investment === 'undefined') return res;
    const fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    if (!fetchFn) return res;
    if (InvestmentPriceFeed._inflight) return res;
    const now = _ipNow();
    let targets = InvestmentPriceFeed.listEnabled();
    if (opts.ids) {
      const set = new Set(opts.ids.map(String));
      targets = targets.filter((h) => set.has(String(h.id)));
    }
    if (!opts.force) {
      const before = targets.length;
      targets = targets.filter((h) => InvestmentPriceFeed.isStale(h, now));
      res.skipped = before - targets.length;
    }
    if (!targets.length) return res;

    InvestmentPriceFeed._inflight = true;
    try {
      // kelompokkan per provider, 1 request per provider
      const byProv = {};
      targets.forEach((h) => {
        const pv = h.autoPrice.provider;
        (byProv[pv] = byProv[pv] || []).push(h);
      });
      for (const pv of Object.keys(byProv)) {
        const P = INV_PRICE_PROVIDERS[pv];
        const group = byProv[pv];
        const keys = Array.from(new Set(group.map((h) => P.normalizeSymbol(h.autoPrice.symbol))));
        let quotes = null, err = null;
        try { quotes = await P.fetchBatch(keys, fetchFn); } catch (e) { err = _ipErrMsg(e, 'Gagal mengambil harga'); }
        group.forEach((h) => {
          const key = P.normalizeSymbol(h.autoPrice.symbol);
          const unitPx = quotes ? quotes[key] : NaN;
          if (!(unitPx > 0)) {
            const reason = err || ('Harga "' + key + '" tidak ditemukan');
            h.priceError = reason;
            res.failed.push({ id: h.id, name: h.name, reason });
            return;
          }
          const next = Math.round(unitPx * h.autoPrice.factor * (h.autoPrice.purity || 1));
          const prev = _ipNum(h.currentPrice);
          if (!(next > 0)) { h.priceError = 'Hasil hitung tidak valid'; res.failed.push({ id: h.id, name: h.name, reason: h.priceError }); return; }
          // S3138 (#22): penjaga juga berlaku pada pengambilan PERTAMA (belum ada priceUpdatedAt) untuk auto-refresh
          // senyap; refresh manual/force (setelah pratinjau di pengaturan) tetap boleh menerima harga pertama.
          if (prev > 0 && (next / prev > 10 || next / prev < 0.1) && (h.priceUpdatedAt || !opts.force)) {
            h.priceError = h.priceUpdatedAt
              ? 'Ditolak: harga loncat >10x dari sebelumnya, cek konfigurasi'
              : 'Ditolak: harga pertama beda >10x dari harga manual, cek konfigurasi lalu tekan Perbarui manual';
            res.failed.push({ id: h.id, name: h.name, reason: h.priceError });
            return;
          }
          try {
            if (next !== prev) Investment.updateHolding(h.id, { currentPrice: next });
            else if (typeof Investment._recordPrice === 'function') Investment._recordPrice(h, next); // S3136 (#23): harga tetap tetap dicatat 1 titik/hari
            h.priceUpdatedAt = new Date(_ipNow()).toISOString();
            h.priceSourceLabel = P.sourceLabel;
            delete h.priceError;
            res.updated.push({ id: h.id, name: h.name, from: prev, to: next });
          } catch (e) {
            h.priceError = (e && e.message) || 'Gagal menyimpan harga';
            res.failed.push({ id: h.id, name: h.name, reason: h.priceError });
          }
        });
      }
      InvestmentPriceFeed._lastFailAt = res.failed.length && !res.updated.length ? _ipNow() : 0;
      if (typeof save === 'function') save();
      if (res.updated.length && typeof AIBus !== 'undefined' && AIBus.emit) {
        try { AIBus.emit('investment.updated', { kind: 'price', count: res.updated.length }); } catch (e) { /* abaikan */ }
      }
    } finally {
      InvestmentPriceFeed._inflight = false;
    }
    return res;
  },

  // dipanggil saat tab Investasi dibuka: hanya jalan bila online, ada yang basi, dan tidak sedang backoff
  async autoRefreshIfStale(opts = {}) {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
      if (_ipNow() - InvestmentPriceFeed._lastFailAt < INV_PRICE_BACKOFF_MS) return null;
      if (!InvestmentPriceFeed.listEnabled().some((h) => InvestmentPriceFeed.isStale(h))) return null;
      return await InvestmentPriceFeed.refresh(opts);
    } catch (e) {
      return null;
    }
  },
};

if (typeof window !== 'undefined') {
  window.InvestmentPriceFeed = InvestmentPriceFeed;
}
