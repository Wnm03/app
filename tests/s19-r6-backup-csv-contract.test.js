'use strict';
// R6 #72: kontrak CSV backup kustom; helper lokal diuji melalui kontrak sumber.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','modules/shared/backup-restore.js'),'utf8');
test('R6 #72 [baca-sumber]: CSV backup mempertahankan newline dan membedakan arah transfer',()=>{
 const row=src.slice(src.indexOf('const toCSVRow=arr=>'),src.indexOf('if(out.transactions)')+600);
 assert.match(row,/\\r\\n/);
 assert.match(src,/type==='transfer_in'\? 'Transfer Masuk'|type==='transfer_in'\?'Transfer Masuk'/);
 assert.match(src,/type==='transfer_out'\? 'Transfer Keluar'|type==='transfer_out'\?'Transfer Keluar'/);
});
