import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {verifyAssociationsHttp,ORIGIN} from '../../scripts/share-links/verify-associations-http.mjs';
const b=await build({entryPoints:['worker/staging.ts'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',logLevel:'silent'});
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const vars=JSON.parse(readFileSync('wrangler.share-links.staging.private.template.jsonc','utf8')).vars;
const paths=['/.well-known/apple-app-site-association','/.well-known/assetlinks.json'];
const access=()=>new Response(null,{status:302,headers:{location:'https://synthetic.cloudflareaccess.com/cdn-cgi/access/login/synthetic'}});
function fake(mutate=()=>{}){
 return async(url,init)=>{
  assert.equal(new URL(url).origin,ORIGIN);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert(init.signal instanceof AbortSignal);assert.equal(init.headers,undefined);
  const path=new URL(url).pathname;
  let r=paths.some(p=>path===p||path.startsWith(p+'/'))?await worker.fetch(new Request(url,init),vars):access();
  return mutate(path,r)??r;
 };
}
test('D postdeploy verifier: complete anonymous matrix passes entirely offline',async()=>{
 const r=await verifyAssociationsHttp(fake());assert.equal(r.checks,25);assert.equal(r.otherContentExposed,false);assert.equal(r.accessAdministrationVerified,false);
});
for(const [name,mutate] of [
 ['parent Access bypass',(p,r)=>p.startsWith('/p/')?new Response('exposed'):r],
 ['unrelated well-known',(p,r)=>p==='/.well-known/security.txt'?new Response('exposed'):r],
 ['subpath served',(p,r)=>p.endsWith('/x')?new Response('exposed'):r],
 ['association redirected',(p,r)=>paths.includes(p)?access():r],
 ['association cookie',(p,r)=>{if(paths.includes(p))r.headers.set('Set-Cookie','synthetic=1');return r;}],
 ['changed identity',(p,r)=>p===paths[0]?new Response('{}',{headers:r.headers}):r],
 ['attacker redirect',(p,r)=>p.startsWith('/u/')?new Response(null,{status:302,headers:{location:'https://cloudflareaccess.com.attacker.invalid/'}}):r],
])test('D postdeploy verifier rejects '+name,()=>assert.rejects(verifyAssociationsHttp(fake(mutate))));
