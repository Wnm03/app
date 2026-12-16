const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','modules','vehicle','servis-b.js'),'utf8');

test('S3380: baris riwayat di Pengingat membuka kartu edit log sumbernya',()=>{
  assert.match(src,/data-action="openServisModal" data-args="\$\{escapeHtml\(JSON\.stringify\(\[row\.id\]\)\)\}"/);
});
test('S3380: diperiksa, diganti, dan dibersihkan memakai SOT summarizeServiceHistory',()=>{
  for(const k of ['lastInspected','lastReplaced','lastCleaned'])assert.ok(src.includes(`_histRow(r.history.${k},`),k);
});
