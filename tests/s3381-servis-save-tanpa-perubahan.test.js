const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');
const src=require('./helpers/carNotesSource').readServisMain();

test('S3381: Simpan tanpa perubahan keluar sebelum ada penulisan',()=>{
  const body=src.slice(src.indexOf('async _saveInner(){'));
  const guard=body.indexOf('Servis._editFormSignature()===Servis._editBaseline');
  assert.ok(guard>0&&guard<body.indexOf('syncServiceContextFromChecklist'));
});
test('S3381: sidik form direkam ulang tiap modal dibuka',()=>{
  assert.match(src,/openModal\(editId,prefillItem\)\{\s*Servis\._editBaseline=null;/);
  assert.match(src,/Servis\._editBaseline=Servis\._editFormSignature\(\)/);
});
