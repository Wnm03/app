'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { measure } = require('../scripts/measure-restore-memory.js');
test('S3296: skrip ukur memori restore memberi langkah berlabel ESTIMASI dan kunci terbesar', () => {
  const f = path.join(os.tmpdir(), 's3296-mini-backup.json');
  fs.writeFileSync(f, JSON.stringify({ transactions: [{ id: 1, a: 'x' }, { id: 2, a: 'y' }], accounts: [{ id: 1 }], profile: {} }));
  const r = measure(f);
  assert.match(r.label, /ESTIMASI/);
  assert.equal(r.steps.map((s) => s.name)[0], 'read-file');
  assert.equal(r.steps.length, 6);
  assert.equal(r.topKeys[0].key, 'transactions');
  assert.ok(r.fileBytes > 0);
  fs.unlinkSync(f);
});
