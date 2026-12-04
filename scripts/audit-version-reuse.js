#!/usr/bin/env node
'use strict';
/**
 * audit-version-reuse (S3088) — gate "isi berubah, versi sama".
 *
 * Sejak P1 (S3086) service worker melayani JS/CSS ber-?v=<versi aktif> cache-first. Jika sebuah rilis
 * mengubah isi aset runtime tetapi memakai ulang versi (?v= / CACHE_NAME) rilis sebelumnya, klien yang
 * sudah punya cache tetap memakai aset lama. Gate ini membandingkan rilis sekarang dengan rilis
 * sebelumnya (direktori hasil ekstrak) dan GAGAL bila versi sama tetapi isi aset runtime berbeda.
 *
 * Pakai:  node scripts/audit-version-reuse.js --baseline <dir-rilis-sebelumnya>
 *         (atau env KW_BASELINE_DIR). Tanpa baseline: SKIP (exit 0), bukan PASS.
 * Hash dihitung langsung dari disk (bukan dari FILE-HASHES-SHA256.txt yang bisa basi).
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const SKIP_DIRS = new Set(['node_modules', '.git', 'tests', 'scripts', 'docs', 'backups', 'e2e', 'test-results']);
const TRACKED = /\.(?:js|mjs|css)$/i;

function versionOf(dir) {
  const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
  const m = sw.match(/CACHE_NAME\s*=\s*'kw-cache-v(\d+)'/);
  if (!m) throw new Error('CACHE_NAME tidak ditemukan di ' + path.join(dir, 'sw.js'));
  return m[1];
}

function collect(dir, rel = '', out = {}) {
  for (const ent of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(ent.name)) continue;
      collect(dir, path.join(rel, ent.name), out);
    } else if (ent.isFile() && TRACKED.test(ent.name)) {
      const p = path.join(rel, ent.name).split(path.sep).join('/');
      out[p] = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, p))).digest('hex');
    }
  }
  return out;
}

function compare(baseDir, curDir) {
  const bv = versionOf(baseDir), cv = versionOf(curDir);
  const b = collect(baseDir), c = collect(curDir);
  const changed = [];
  for (const f of Object.keys(c)) {
    if (!(f in b)) changed.push('+ ' + f); else if (b[f] !== c[f]) changed.push('~ ' + f);
  }
  for (const f of Object.keys(b)) if (!(f in c)) changed.push('- ' + f);
  return { baseVersion: bv, curVersion: cv, sameVersion: bv === cv, changed: changed.sort() };
}

function main(argv, env) {
  const i = argv.indexOf('--baseline');
  const base = (i > -1 && argv[i + 1]) || env.KW_BASELINE_DIR;
  const cur = path.resolve(__dirname, '..');
  if (!base) {
    console.log('VERSION-REUSE: SKIP — tanpa --baseline <dir rilis sebelumnya> (bukan PASS).');
    return 0;
  }
  const r = compare(path.resolve(base), cur);
  if (r.sameVersion && r.changed.length) {
    console.error(`VERSION-REUSE: GAGAL — versi ${r.curVersion} dipakai ulang tetapi ${r.changed.length} aset runtime berubah:`);
    r.changed.slice(0, 20).forEach((x) => console.error('  ' + x));
    if (r.changed.length > 20) console.error(`  ... +${r.changed.length - 20} lainnya`);
    console.error('Naikkan versi: node scripts/build.js --require-minify <versi-baru>');
    return 1;
  }
  console.log(`VERSION-REUSE: PASS — ${r.baseVersion} → ${r.curVersion}` + (r.sameVersion ? ' (versi sama, aset runtime identik)' : ` (${r.changed.length} aset berubah, versi naik)`));
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2), process.env));
module.exports = { compare, collect, versionOf, main };
