'use strict';
// S3383: kartu checklist servis ringkas (detail dilipat) tanpa menghapus kontrol; kampas/cakram rem boleh "bersih".
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const servis = require('./helpers/carNotesSource').readServisMain();
const checklist = fs.readFileSync(path.join(root, 'modules/vehicle/servis-checklist.js'), 'utf8');

test('detail komponen dilipat dalam satu details.sc-more dan memuat semua kontrol lama', () => {
  const i = servis.indexOf('class="sc-more"');
  assert.ok(i > 0, 'details.sc-more ada');
  const blok = servis.slice(i, servis.indexOf('</details>`:\'\'}</div>`;', i));
  ['${noteHtml}', '${costs}', '${stockHtml}', '${catalog}', '${photo}', '${reminder}', 'Servis.openServiceChecklistIdentityEditor'].forEach((k) => assert.ok(blok.includes(k), 'tetap ada: ' + k));
});

test('tombol tindakan, hasil kondisi, Otomatis, Tidak berlaku tetap ada di baris utama', () => {
  ['Servis.setServiceChecklistAction"', 'Servis.setServiceChecklistCondition"', 'Servis.setServiceChecklistActionAuto', 'Servis.setServiceChecklistNotApplicable', 'Servis.toggleServiceChecklistItem'].forEach((k) => assert.ok(servis.includes(k), k));
  assert.ok(servis.includes('role="group" aria-label="Hasil pemeriksaan"'));
});

test('kampas/cakram rem menerima tindakan bersih; komponen lain tidak berubah', () => {
  assert.ok(/\^\(kampas\|cakram\)-rem-/.test(checklist));
});
