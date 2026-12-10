// Offline preparation from an owner-reviewed Wrangler snapshot; never authenticates or deploys.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,lstatSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {endpointMatches,STAGING_ENDPOINT_SHA256,STAGING_ORIGIN} from '../../worker/staging-policy.ts';
import {OG_PATH} from '../../worker/og-config.ts';
import {validatePrivateTemplate,rejectPrivateOverrides,assertApprovedStagingAssets} from './check-staging-private-target.mjs';
export const OUTPUT='.wrangler/share-links-associations-deploy/wrangler.jsonc';
const ACCOUNT_SHA256='36da4df1ff8cc46833e102c0f192ea896c2259575bbe60ff013404d30bdca4fc';
const identityKeys=['SHARE_LINKS_IOS_APP_IDS','SHARE_LINKS_ANDROID_PACKAGE','SHARE_LINKS_ANDROID_SHA256'];
const canonical=value=>JSON.stringify(value,null,2)+'\n';
const keys=(value,allowed)=>{assert(value&&typeof value==='object'&&!Array.isArray(value));for(const k of Object.keys(value))assert(allowed.includes(k),'Unknown field');};
/** Test pins are module-only. The CLI uses the compiled STAGING endpoint and account pins. */
export async function associationDeployConfig(current,{endpointPin=STAGING_ENDPOINT_SHA256,accountPin=ACCOUNT_SHA256,root=process.cwd()}={}){
 keys(current,['name','main','account_id','compatibility_date','workers_dev','preview_urls','observability','assets','vars','images']);
 assert.equal(current.name,'rlvo-share-links-staging');assert.equal(typeof current.main,'string');
 assert.match(current.account_id??'',/^[a-f0-9]{32}$/);assert.equal(createHash('sha256').update(current.account_id).digest('hex'),accountPin);
 assert.equal(current.compatibility_date,'2026-09-29');assert.equal(current.workers_dev,true);assert.equal(current.preview_urls,false);
 assert.deepEqual(current.observability,{enabled:false});
 keys(current.assets,['directory','binding','not_found_handling','html_handling','run_worker_first']);
 assert.equal(typeof current.assets.directory,'string');
 assert.deepEqual({...current.assets,directory:''},{directory:'',binding:'ASSETS',not_found_handling:'none',html_handling:'drop-trailing-slash',run_worker_first:true});
 keys(current.vars,['SHARE_LINKS_ENABLED','SHARE_LINKS_ENV','SHARE_LINKS_PUBLIC_ORIGIN','SHARE_PREVIEW_URL','SHARE_OG_ENABLED','SHARE_OG_SOURCE_URL',...identityKeys]);
 assert.equal(current.vars.SHARE_LINKS_ENABLED,'true');assert.equal(current.vars.SHARE_OG_ENABLED,'false');
 assert.equal(current.vars.SHARE_LINKS_ENV,'staging');assert.equal(current.vars.SHARE_LINKS_PUBLIC_ORIGIN,STAGING_ORIGIN);
 assert(await endpointMatches(current.vars.SHARE_PREVIEW_URL,endpointPin));
 if(Object.hasOwn(current.vars,'SHARE_OG_SOURCE_URL'))assert.equal(current.vars.SHARE_OG_SOURCE_URL,new URL(OG_PATH,current.vars.SHARE_PREVIEW_URL).href);
 if(Object.hasOwn(current,'images')){
  assert(current.images&&current.images.binding==='IMAGES');keys(current.images,['binding','remote']);
  if(Object.hasOwn(current.images,'remote'))assert.equal(current.images.remote,false);
 }
 const template=JSON.parse(readFileSync(join(root,'wrangler.share-links.staging.private.template.jsonc'),'utf8'));validatePrivateTemplate(template);
 const config=structuredClone(current);config.main='../../worker/staging.ts';config.assets.directory='../share-links-staging-assets';
 for(const key of identityKeys){
  if(Object.hasOwn(current.vars,key))assert.equal(current.vars[key],template.vars[key],'Existing identity differs');
  config.vars[key]=template.vars[key];
 }
 // Every other property, binding and variable is retained byte-for-byte as parsed JSON data.
 return config;
}
export async function prepareAssociationDeploy(source,{check=false,root=process.cwd(),targetEnv=process.env,endpointPin,accountPin}={}){
 rejectPrivateOverrides([],targetEnv);
 for(const path of ['.wrangler','.wrangler/share-links-staging-assets'])assert(lstatSync(join(root,path)).isDirectory()&&!lstatSync(join(root,path)).isSymbolicLink());
 for(const name of ['.wrangler/deploy/config.json']){
  try{lstatSync(join(root,name));assert.fail('Ambient configuration rejected');}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 assert(lstatSync(source).isFile()&&!lstatSync(source).isSymbolicLink());
 const current=JSON.parse(readFileSync(source,'utf8'));
 const expected=await associationDeployConfig(current,{root,endpointPin,accountPin});
 assertApprovedStagingAssets(root);
 for(const name of readdirSync(root))assert(!/^(?:\.env(?:$|\.)|\.dev\.vars(?:$|\.))/.test(name)||name==='.env.example','Ambient configuration rejected');
 const out=join(root,OUTPUT),dir=resolve(out,'..');
 if(check){
  for(const name of readdirSync(dir))assert(!/^(?:\.env(?:$|\.)|\.dev\.vars(?:$|\.))/.test(name),'Ambient configuration rejected');
  assert(lstatSync(dir).isDirectory()&&!lstatSync(dir).isSymbolicLink());assert(lstatSync(out).isFile()&&!lstatSync(out).isSymbolicLink());assert.equal(readFileSync(out,'utf8'),canonical(expected));}
 else{mkdirSync(dir,{mode:0o700});writeFileSync(out,canonical(expected),{mode:0o600,flag:'wx'});}
 return {guard:'PASS',scope:'LOCAL_ONLY',config:OUTPUT,retainedImagesBinding:Object.hasOwn(expected,'images'),ogEnabled:false,hostedPreflight:'REQUIRED_NOT_PERFORMED',deploymentAuthorized:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  const args=process.argv.slice(2),check=args[0]==='--check';assert.equal(args.length,check?2:1);
  console.log(JSON.stringify(await prepareAssociationDeploy(resolve(args[check?1:0]),{check})));
 }catch{console.error('ASSOCIATIONS_DEPLOY_REJECTED: snapshot, configuration or assets differ; no deployment attempted.');process.exitCode=1;}
}
