import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {build} from 'esbuild';

// Mutations run against a copied tree. All imports are bundled locally, without sockets.
const root=process.env.ASSOCIATIONS_MODULE_ROOT ?? process.cwd();
const result=await build({stdin:{contents:
 "export {default as staging} from './worker/staging.ts';"+
 "export {default as w1} from './worker/index.ts';"+
 "export {default as ogStaging} from './worker/og-staging.ts';"+
 "export {headers} from './worker/render.ts';",
 resolveDir:resolve(root),sourcefile:'associations-test-entry.ts',loader:'ts'},
 bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',logLevel:'silent'});
const {staging,w1,ogStaging,headers}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
const origin='https://rlvo-share-links-staging.enriquemaciaslpz.workers.dev';
const aasa='/.well-known/apple-app-site-association',dal='/.well-known/assetlinks.json';
const fingerprint='7B:54:EB:A2:2F:B4:0F:96:F8:77:21:50:40:8E:D8:52:1C:29:61:4D:E7:B3:E5:42:3E:BF:69:C5:92:66:63:8C';
const debug='FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C';
const expectedAasa='{"applinks":{"details":[{"appIDs":["37A8UMU294.mx.com.rlvo.app"],"components":[{"/":"/p/??????????????????????","comment":"publicacion"},{"/":"/u/??????????????????????","comment":"perfil"}]}]}}';
const expectedDal='[{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"mx.com.rlvo.app","sha256_cert_fingerprints":["'+fingerprint+'"]}}]';
const base={SHARE_LINKS_ENABLED:'true',SHARE_LINKS_ENV:'staging',SHARE_LINKS_PUBLIC_ORIGIN:origin,
 SHARE_LINKS_IOS_APP_IDS:'37A8UMU294.mx.com.rlvo.app',SHARE_LINKS_ANDROID_PACKAGE:'mx.com.rlvo.app',SHARE_LINKS_ANDROID_SHA256:fingerprint,
 ASSETS:{fetch(){throw Error('ASSETS_FORBIDDEN');}},IMAGES:{input(){throw Error('IMAGES_FORBIDDEN');}}};
const get=(path,overrides={},init={})=>staging.fetch(new Request(origin+path,init),{...base,...overrides});
function security(r){
 const h=headers();h.set('Content-Type','application/json');h.set('Cache-Control','public, max-age=300');
 assert.deepEqual([...r.headers],[...h]);
 for(const key of ['location','set-cookie','vary'])assert.equal(r.headers.get(key),null);
}
test('D1 GET AASA: bytes exactos, JSON y seguridad',async()=>{
 const r=await get(aasa);assert.equal(r.status,200);security(r);assert.equal(await r.text(),expectedAasa);
});
test('D2 GET assetlinks: bytes exactos y solo huella privada STAGING',async()=>{
 const r=await get(dal);assert.equal(r.status,200);security(r);assert.equal(await r.text(),expectedDal);
});
test('D3 HEAD: mismas cabeceras que GET y sin cuerpo',async()=>{
 for(const path of [aasa,dal]){
  const g=await get(path),h=await get(path,{}, {method:'HEAD'});
  assert.equal(h.status,200);assert.deepEqual([...h.headers],[...g.headers]);assert.equal(await h.text(),'');
 }
});
test('D4 métodos no autorizados: 405 incluso apagado o mal configurado',async()=>{
 for(const path of [aasa,dal])for(const method of ['POST','PUT','DELETE','PATCH','OPTIONS'])for(const overrides of [{},{SHARE_LINKS_ENABLED:'false'},{SHARE_LINKS_IOS_APP_IDS:''}]){
  const r=await get(path,overrides,{method});assert.equal(r.status,405);assert.equal(r.headers.get('allow'),'GET, HEAD');assert.equal(r.headers.get('cache-control'),'no-store');
 }
});
test('D5 rutas vecinas, codificadas y subrutas: 404 sin assets ni red',async()=>{
 for(const path of [aasa+'/',aasa+'.json',aasa+'/x','/.well-known/ASSETLINKS.json','/.well-known/%61ssetlinks.json',dal+'/x',dal+'/',dal+'.bak',
  '/.well-known/security.txt','/.well-known/','/.well-known','/%2Ewell-known/assetlinks.json','/.well-known/apple-app-site-%61ssociation','/.WELL-KNOWN/assetlinks.json','/.well-known/assetlinks%2Ejson'])
 for(const method of ['GET','HEAD']){
  const r=await get(path,{}, {method});assert.equal(r.status,404,path);assert.equal(r.headers.get('location'),null);assert.equal(r.headers.get('set-cookie'),null);
  if(method==='HEAD')assert.equal(await r.text(),'');
 }
});
test('D6 fail-closed: ausencia, vacío, elemento inválido, ambiente y apagado',async()=>{
 const cases=[
  ['SHARE_LINKS_IOS_APP_IDS',undefined,aasa],['SHARE_LINKS_IOS_APP_IDS','',aasa],['SHARE_LINKS_IOS_APP_IDS','   ',aasa],
  ['SHARE_LINKS_IOS_APP_IDS','37A8UMU29.mx.com.rlvo.app',aasa],['SHARE_LINKS_IOS_APP_IDS',base.SHARE_LINKS_IOS_APP_IDS+',invalid',aasa],
  ['SHARE_LINKS_IOS_APP_IDS',base.SHARE_LINKS_IOS_APP_IDS+',',aasa],['SHARE_LINKS_IOS_APP_IDS','37a8UMU294.mx.com.rlvo.app',aasa],
  ['SHARE_LINKS_ANDROID_PACKAGE',undefined,dal],['SHARE_LINKS_ANDROID_PACKAGE','',dal],['SHARE_LINKS_ANDROID_PACKAGE','mx.com.rlvo. app',dal],
  ['SHARE_LINKS_ANDROID_PACKAGE','mx..app',dal],['SHARE_LINKS_ANDROID_PACKAGE','mx.com.rlvo.app\n',dal],
  ['SHARE_LINKS_ANDROID_SHA256',undefined,dal],['SHARE_LINKS_ANDROID_SHA256','',dal],['SHARE_LINKS_ANDROID_SHA256',fingerprint.toLowerCase(),dal],
  ['SHARE_LINKS_ANDROID_SHA256',fingerprint.split(':').slice(0,31).join(':'),dal],['SHARE_LINKS_ANDROID_SHA256',fingerprint+',invalid',dal],
  ['SHARE_LINKS_ANDROID_SHA256',fingerprint+',',dal],['SHARE_LINKS_ANDROID_SHA256',fingerprint+'\n',dal],
 ];
 for(const [key,value,path] of cases)for(const method of ['GET','HEAD']){
  const r=await get(path,{[key]:value},{method});assert.equal(r.status,404,key+':'+String(value));assert.equal(r.headers.get('cache-control'),'no-store');
  if(method==='HEAD')assert.equal(await r.text(),'');
  const other=await get(path===aasa?dal:aasa,{[key]:value});assert.equal(other.status,200);assert.equal(await other.text(),path===aasa?expectedDal:expectedAasa);
 }
 for(const [key,values] of Object.entries({SHARE_LINKS_ENABLED:[undefined,'','false','TRUE','1',true],SHARE_LINKS_ENV:[undefined,'','local','prod','production'],SHARE_LINKS_PUBLIC_ORIGIN:[undefined,'','https://www.rlvo.com.mx',origin+'/',origin+':443']}))
 for(const value of values)for(const path of [aasa,dal])assert.equal((await get(path,{[key]:value})).status,404,key);
});
test('D7 listas: orden y deduplicación; no se aceptan documentos parciales',async()=>{
 const ids='ABCDEFGHIJ.com.example.synthetic',second='AA:'.repeat(31)+'AA';
 const a=await get(aasa,{SHARE_LINKS_IOS_APP_IDS:base.SHARE_LINKS_IOS_APP_IDS+', '+ids+','+base.SHARE_LINKS_IOS_APP_IDS});
 assert.deepEqual((await a.json()).applinks.details[0].appIDs,[base.SHARE_LINKS_IOS_APP_IDS,ids]);
 const d=await get(dal,{SHARE_LINKS_ANDROID_SHA256:fingerprint+', '+second+','+fingerprint});
 assert.deepEqual((await d.json())[0].target.sha256_cert_fingerprints,[fingerprint,second]);
});
test('D8 aislamiento: W1 y entrada OG no sirven asociaciones; PROD estático intacto',async()=>{
 for(const worker of [w1,ogStaging])for(const path of [aasa,dal]){
  const r=await worker.fetch(new Request(origin+path),{...base,ASSETS:{fetch:async()=>new Response(null,{status:404})}});assert.equal(r.status,404);
 }
 const c=JSON.parse(readFileSync('wrangler.jsonc','utf8'));assert.equal(c.main,undefined);
 assert.equal(c.assets.directory,'./dist');assert.equal(c.vars,undefined);
});
test('D9 independencia: headers, query y errores backend no afectan documentos ni consumen Images',async()=>{
 const old=globalThis.fetch;globalThis.fetch=()=>{throw Error('NETWORK_FORBIDDEN');};
 try{for(const [path,body] of [[aasa,expectedAasa],[dal,expectedDal]]){
  const r=await get(path+'?SHARE_LINKS_ENABLED=false',{SHARE_PREVIEW_URL:'invalid',SHARE_PREVIEW_KEY_CURRENT:'invalid',SHARE_OG_ENABLED:'true'},
   {headers:{cookie:'session=synthetic',authorization:'synthetic',accept:'text/html',host:'attacker.invalid','x-forwarded-host':'attacker.invalid','user-agent':'synthetic'}});
  assert.equal(r.status,200);security(r);assert.equal(await r.text(),body);
 }}finally{globalThis.fetch=old;}
});
test('D10 huella pública de depuración rechazada sola y en cualquier posición',async()=>{
 for(const value of [debug,debug+','+fingerprint,fingerprint+','+debug]){
  assert.equal((await get(dal,{SHARE_LINKS_ANDROID_SHA256:value})).status,404);
  assert.equal((await get(aasa,{SHARE_LINKS_ANDROID_SHA256:value})).status,200);
 }
});
