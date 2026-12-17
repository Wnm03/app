// S3406: kontrak id — getElementById('literal') di modules/shop & business-intelligence harus punya elemennya.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : (e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const read = (f) => fs.readFileSync(f, 'utf8');
const html = read(path.join(root, 'index.html'));
const allJs = walk(path.join(root, 'modules')).map(read).join('\n');

// id statis di index.html, atau dibuat JS (template id="x" / el.id='x')
const known = new Set();
for (const src of [html, allJs]) {
  for (const m of src.matchAll(/\bid=\\?["']([A-Za-z][\w-]*)\\?["']/g)) known.add(m[1]);
  for (const m of src.matchAll(/\.id\s*=\s*["']([A-Za-z][\w-]*)["']/g)) known.add(m[1]);
}

const targets = walk(path.join(root, 'modules')).filter((f) => /modules[\\/]shop[\\/]|business-intelligence/.test(f));

test('semua getElementById literal di Shop & BI ada elemennya', () => {
  assert.ok(targets.length > 0);
  const missing = [];
  for (const f of targets) {
    for (const m of read(f).matchAll(/getElementById\(\s*['"]([\w-]+)['"]\s*\)/g)) {
      if (!known.has(m[1])) missing.push(`${path.relative(root, f)}: ${m[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('modal detail BI, Siap Pulang, dan Ringkasan Eksekutif ada di index.html', () => {
  for (const id of ['biDrillDownModal', 'biDrillDownTitle', 'biDrillDownBody', 'siapPulangCard', 'biExecutiveSummaryGrid']) {
    assert.equal(html.split(`id="${id}"`).length - 1, 1, id);
  }
});
