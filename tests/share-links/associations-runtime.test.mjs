import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stagingFixture,stagingToken,stagingPublication,stagingProfile} from './staging-fixture.mjs';
const vars=JSON.parse(readFileSync('wrangler.share-links.staging.private.template.jsonc','utf8')).vars;
const paths=['/.well-known/apple-app-site-association','/.well-known/assetlinks.json'];
const identities=Object.fromEntries(Object.entries(vars).filter(([key])=>/^(SHARE_LINKS_(IOS|ANDROID)|SHARE_OG_ENABLED)/.test(key)));
let f;before(async()=>{f=await stagingFixture(identities,{sealed:true});});after(async()=>{await f?.stop();});
const get=(path,init)=>fetch(f.origin+path,{redirect:'manual',...init});
test('D HTTP workerd: entrada sellada GET/HEAD sin cookies, redirecciones ni backend',async()=>{
 for(const path of paths){
  const g=await get(path,{headers:{cookie:'synthetic=session',authorization:'synthetic'}}),h=await get(path,{method:'HEAD'});
  assert.equal(g.status,200);assert.equal(h.status,200);assert.equal(await h.text(),'');
  for(const r of [g,h]){
   assert.equal(r.headers.get('content-type'),'application/json');assert.equal(r.headers.get('cache-control'),'public, max-age=300');
   assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
   for(const key of ['set-cookie','location','vary'])assert.equal(r.headers.get(key),null);
  }
  // workerd may add Date/transport headers; document headers must agree.
  for(const [key,value] of g.headers)if(!['date','transfer-encoding','content-length'].includes(key))assert.equal(h.headers.get(key),value,key);
  const body=await g.json();if(path===paths[0])assert.deepEqual(body.applinks.details[0].appIDs,['37A8UMU294.mx.com.rlvo.app']);
  else assert.deepEqual(body[0].target.sha256_cert_fingerprints,[identities.SHARE_LINKS_ANDROID_SHA256]);
 }
 assert.equal(f.state.calls.length,0);assert.equal(f.state.denied,0);
});
test('D HTTP workerd: métodos 405 y rutas vecinas 404 antes de Static Assets',async()=>{
 for(const path of paths)for(const method of ['POST','PUT','DELETE','OPTIONS']){
  const r=await get(path,{method});assert.equal(r.status,405);assert.equal(r.headers.get('allow'),'GET, HEAD');await r.text();
 }
 for(const path of [paths[0]+'/',paths[0]+'.json','/.well-known/ASSETLINKS.json','/.well-known/%61ssetlinks.json',paths[1]+'/x',paths[0]+'/x','/.well-known/security.txt','/.well-known/','/%2Ewell-known/assetlinks.json']){
  const r=await get(path);assert.equal(r.status,404,path);assert.equal(r.headers.get('location'),null);await r.text();
 }
 assert.equal(f.state.calls.length,0);assert.equal(f.state.denied,0);
});
test('D HTTP workerd: fail-closed e independencia por archivo',async()=>{
 for(const [overrides,expected] of [
  [{SHARE_LINKS_IOS_APP_IDS:'37A8UMU29.mx.com.rlvo.app'},[404,200]],
  [{SHARE_LINKS_ANDROID_SHA256:undefined},[200,404]],
  [{SHARE_LINKS_ENABLED:'false'},[404,404]],
 ]){
  const other=await stagingFixture({...identities,...overrides},{sealed:true});
  try{for(let i=0;i<paths.length;i++){
   const r=await fetch(other.origin+paths[i]);assert.equal(r.status,expected[i]);await r.text();
  }assert.equal(other.state.calls.length,0);assert.equal(other.state.denied,0);}finally{await other.stop();}
 }
});
test('D HTTP workerd: asociaciones presentes conservan p/u 200, 404, 503 y headers',async()=>{
 const other=await stagingFixture(identities);
 try{for(const [prefix,data] of [['p',stagingPublication],['u',stagingProfile]]){
  for(const status of [200,404,503]){
   other.state.data=status===404?{v:1,disponible:false}:data;other.state.mode=status===503?503:'normal';
   for(const method of ['GET','HEAD']){
    const r=await fetch(other.origin+'/'+prefix+'/'+stagingToken,{method,redirect:'manual'});
    assert.equal(r.status,status);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
    assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('location'),null);
    const body=await r.text();if(method==='HEAD')assert.equal(body,'');else if(status===200){assert(body.includes('/og/rlvo-paleta-06.png'));assert(!body.includes('/og/'+ 'a'.repeat(32)));}
   }
  }
 }
 assert.equal(other.state.denied,0);
 }finally{await other.stop();}
});
