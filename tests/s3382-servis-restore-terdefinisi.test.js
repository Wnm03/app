const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');
const src=require('./helpers/carNotesSource').readServisMain();

test('S3382: restore() terdefinisi di dalam _saveInner sebelum dipakai',()=>{
  const body=src.slice(src.indexOf('async _saveInner(){'));
  const def=body.indexOf('const restore=');
  assert.ok(def>0&&def<body.indexOf('restore();\n'));
  assert.match(src,/Servis\._saveRestore=restore;/);
});
