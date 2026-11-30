'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','scripts','run-full-test.js'),'utf8');
test('full-test shard timeout terminates the detached process group so child test workers cannot hold output pipes open',()=>{
  assert.match(src,/detached:process\.platform!=='win32'/);
  assert.match(src,/process\.kill\(-child\.pid,signal\)/);
  assert.match(src,/killTree\('SIGTERM'\)/);
  assert.match(src,/killTree\('SIGKILL'\)/);
  assert.match(src,/stdio:\['ignore',outFd,errFd\]/);
  assert.match(src,/fs\.readFileSync\(outPath,'utf8'\)/);
  assert.match(src,/settleTimer=setTimeout\(\(\)=>finish\(null\)/);
});
