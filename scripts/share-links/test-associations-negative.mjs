import assert from 'node:assert/strict';
import {mkdtempSync,cpSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=mkdtempSync(join(tmpdir(),'rlvo-associations-negative-'));
try{
 cpSync('worker',join(root,'worker'),{recursive:true});cpSync('src/config',join(root,'src/config'),{recursive:true});
 const run=()=>spawnSync(process.execPath,['--experimental-strip-types','--test','--test-reporter=tap','tests/share-links/associations.test.mjs'],
  {encoding:'utf8',timeout:30000,env:{...process.env,ASSOCIATIONS_MODULE_ROOT:root}});
 const baseline=run();assert.equal(baseline.status,0,baseline.stdout+baseline.stderr);assert.match(baseline.stdout,/# pass 10\b/);
 const path=join(root,'worker/associations.ts'),source=readFileSync(path,'utf8');
 const from='const IOS_APP_ID = /^[A-Z0-9]{10}\\.[A-Za-z0-9.-]+$/;';
 assert.equal(source.split(from).length,2);
 writeFileSync(path,source.replace(from,'const IOS_APP_ID = /^[A-Za-z0-9.-]+$/;'));
 const bad=run();assert.equal(bad.signal,null);assert.equal(bad.status,1,bad.stdout+bad.stderr);
 assert.match(bad.stdout,/not ok 6 - D6 fail-closed/);assert.match(bad.stdout,/# fail 1\b/);assert.match(bad.stdout,/# pass 9\b/);
 assert.match(bad.stdout,/ERR_ASSERTION/);
 console.log('DETECTED: Team ID validation removed; exactly D6 failed (9 pass / 1 fail). Original source preserved.');
}finally{rmSync(root,{recursive:true,force:true});}
