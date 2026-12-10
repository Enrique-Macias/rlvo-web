import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export const ORIGIN='https://rlvo-share-links-staging.enriquemaciaslpz.workers.dev';
const aasa='/.well-known/apple-app-site-association',dal='/.well-known/assetlinks.json';
const expected=[
 '{"applinks":{"details":[{"appIDs":["37A8UMU294.mx.com.rlvo.app"],"components":[{"/":"/p/??????????????????????","comment":"publicacion"},{"/":"/u/??????????????????????","comment":"perfil"}]}]}}',
 '[{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"mx.com.rlvo.app","sha256_cert_fingerprints":["7B:54:EB:A2:2F:B4:0F:96:F8:77:21:50:40:8E:D8:52:1C:29:61:4D:E7:B3:E5:42:3E:BF:69:C5:92:66:63:8C"]}}]',
];
function accessRedirect(r){
 if(r.status!==302)return false;
 try{const u=new URL(r.headers.get('location'));return u.protocol==='https:'&&u.hostname.endsWith('.cloudflareaccess.com')&&u.pathname.startsWith('/cdn-cgi/access/');}catch{return false;}
}
/** Anonymous verification only; no redirects, cookies, backend data, Images or identity credentials. */
export async function verifyAssociationsHttp(request=fetch){
 let checks=0;
 const get=async(path,method='GET')=>{
  checks++;return request(ORIGIN+path,{method,redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(15000)});
 };
 for(const [i,path] of [aasa,dal].entries()){
  const g=await get(path),h=await get(path,'HEAD');
  for(const r of [g,h]){
   assert.equal(r.status,200,path);assert.equal(r.headers.get('content-type'),'application/json');
   assert.equal(r.headers.get('cache-control'),'public, max-age=300');
   assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
   for(const key of ['set-cookie','location','vary'])assert.equal(r.headers.get(key),null,key);
  }
  for(const key of ['content-type','cache-control','x-content-type-options','x-robots-tag','content-security-policy','referrer-policy'])assert.equal(h.headers.get(key),g.headers.get(key),key);
  assert.equal(await g.text(),expected[i]);assert.equal(await h.text(),'');
  for(const method of ['POST','PUT','DELETE']){
   const r=await get(path,method);assert.equal(r.status,405);assert.equal(r.headers.get('allow'),'GET, HEAD');
   assert.equal(r.headers.get('location'),null);assert.equal(r.headers.get('set-cookie'),null);await r.text();
  }
 }
 // Access also matches subpaths: these must be rejected by the Worker itself.
 for(const path of [aasa+'/',aasa+'/x',dal+'/',dal+'/x']){
  const r=await get(path);assert.equal(r.status,404,path);assert.equal(r.headers.get('location'),null);assert.equal(r.headers.get('set-cookie'),null);await r.text();
 }
 // Protected paths must still reach Access rather than the Worker, even if the Worker would return 404.
 for(const path of ['/','/robots.txt','/favicon.svg','/p/'+'A'.repeat(22),'/u/'+'A'.repeat(22)]){
  const r=await get(path);assert(accessRedirect(r),'Access must protect '+path);await r.text();
 }
 // Neighbors may be stopped by Access or returned as a safe 404; never expose content.
 for(const path of [aasa+'.json','/.well-known/ASSETLINKS.json','/.well-known/%61ssetlinks.json','/%2Ewell-known/assetlinks.json','/.well-known/security.txt','/.well-known/']){
  const r=await get(path);assert(r.status===404||accessRedirect(r),'Unexpected exposure: '+path);await r.text();
 }
 return {scope:'STAGING_ANONYMOUS_HTTP',checks,associationFiles:2,otherContentExposed:false,accessAdministrationVerified:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{assert.equal(process.argv.length,2,'No arguments or alternate hosts');console.log(JSON.stringify(await verifyAssociationsHttp()));}
 catch{console.error('ASSOCIATIONS_HTTP_REJECTED: preserve evidence, stop and review; no remote state was changed.');process.exitCode=1;}
}
