#!/usr/bin/env node
'use strict';
// S3296 — ESTIMASI memori salinan data saat restore (Node, BUKAN angka Brave/Chromium).
// Pakai: node --expose-gc scripts/measure-restore-memory.js <backup.json>   (--json untuk keluaran mesin)
const fs = require('fs');
function measure(file) {
  const gc = () => { if (typeof global.gc === 'function') global.gc(); return process.memoryUsage().heapUsed; };
  const out = { label: 'ESTIMASI Node, bukan angka Brave', gcAvailable: typeof global.gc === 'function', steps: [] };
  let last = gc();
  const step = (name, extra) => { const now = gc(); out.steps.push(Object.assign({ name, heapDeltaBytes: now - last }, extra || {})); last = now; };
  const raw = fs.readFileSync(file, 'utf8'); out.fileBytes = Buffer.byteLength(raw); step('read-file');
  const imp = JSON.parse(raw); step('parse-json (imp)');
  const D = Object.assign({}, imp);
  const snapJson = JSON.stringify(D); step('snapJson', { jsonBytes: Buffer.byteLength(snapJson) });
  const prevD = JSON.parse(JSON.stringify(D)); step('prevD (clone via JSON)');
  const persist = JSON.stringify(D); step('_restorePersistJson');
  const reload = JSON.parse(persist); step('init-load (parse ulang)');
  out.totalHeapDeltaBytes = out.steps.reduce((n, s) => n + s.heapDeltaBytes, 0);
  out.topKeys = Object.keys(imp).map((k) => {
    const v = imp[k];
    return { key: k, count: Array.isArray(v) ? v.length : (v && typeof v === 'object' ? Object.keys(v).length : 1), bytes: Buffer.byteLength(JSON.stringify(v) || '') };
  }).sort((a, b) => b.bytes - a.bytes).slice(0, 10);
  void prevD; void reload;
  return out;
}
module.exports = { measure };
if (require.main === module) {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!file) { console.error('Pakai: node --expose-gc scripts/measure-restore-memory.js <backup.json> [--json]'); process.exit(2); }
  const r = measure(file);
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    const mb = (n) => (n / 1048576).toFixed(2) + ' MB';
    console.log(r.label + (r.gcAvailable ? '' : ' (tanpa --expose-gc: angka kasar)') + '; file ' + mb(r.fileBytes));
    r.steps.forEach((s) => console.log('  ' + s.name.padEnd(28) + ' +' + mb(s.heapDeltaBytes)));
    console.log('  total'.padEnd(30) + ' +' + mb(r.totalHeapDeltaBytes));
    r.topKeys.forEach((k) => console.log('  ' + k.key.padEnd(28) + k.count + ' item, ' + mb(k.bytes)));
  }
}
