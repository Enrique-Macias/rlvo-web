import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {associationDeployConfig,prepareAssociationDeploy} from '../../scripts/share-links/prepare-associations-staging.mjs';
const current=JSON.parse(readFileSync('wrangler.share-links.staging.private.template.jsonc','utf8'));
const endpoint='https://abcdefghijklmnopqrst.supabase.co/functions/v1/share-preview';
current.vars.SHARE_PREVIEW_URL=endpoint;current.account_id='1'.repeat(32);current.main='./entry.ts';current.assets.directory='/synthetic/isolated-assets';
const options={endpointPin:createHash('sha256').update(endpoint).digest('hex'),accountPin:createHash('sha256').update(current.account_id).digest('hex')};
for(const images of [undefined,{binding:'IMAGES'},{binding:'IMAGES',remote:false}])test('D deployment: retain dormant binding '+JSON.stringify(images),async()=>{
 const c=structuredClone(current);if(images)c.images=images;
 c.vars.SHARE_OG_SOURCE_URL=endpoint.replace('share-preview','share-og-source');
 for(const key of ['SHARE_LINKS_IOS_APP_IDS','SHARE_LINKS_ANDROID_PACKAGE','SHARE_LINKS_ANDROID_SHA256'])delete c.vars[key];
 const result=await associationDeployConfig(c,options);
 const expected=structuredClone(c);expected.main='../../worker/staging.ts';expected.assets.directory='../share-links-staging-assets';
 for(const key of ['SHARE_LINKS_IOS_APP_IDS','SHARE_LINKS_ANDROID_PACKAGE','SHARE_LINKS_ANDROID_SHA256'])expected.vars[key]=current.vars[key];
 assert.deepEqual(result,expected);assert.equal(result.vars.SHARE_OG_ENABLED,'false');assert.equal(result.account_id,c.account_id);
});
for(const [name,mutate] of [
 ['PROD name',c=>c.name='rlvo-public-web'],['other account',c=>c.account_id='2'.repeat(32)],
 ['enabled false',c=>c.vars.SHARE_LINKS_ENABLED='false'],['OG true',c=>c.vars.SHARE_OG_ENABLED='true'],
 ['missing OG off',c=>delete c.vars.SHARE_OG_ENABLED],['other origin',c=>c.vars.SHARE_LINKS_PUBLIC_ORIGIN='https://www.rlvo.com.mx'],
 ['other env',c=>c.vars.SHARE_LINKS_ENV='production'],['endpoint',c=>c.vars.SHARE_PREVIEW_URL=endpoint+'?x'],
 ['OG source',c=>c.vars.SHARE_OG_SOURCE_URL='https://other.invalid'],['secret literal',c=>c.vars.SHARE_PREVIEW_KEY_CURRENT='synthetic'],
 ['extra var',c=>c.vars.UNKNOWN='synthetic'],['remote Images',c=>c.images={binding:'IMAGES',remote:true}],
 ['other binding',c=>c.images={binding:'OTHER'}],['extra image option',c=>c.images={binding:'IMAGES',other:true}],
 ['route',c=>c.routes=['www.rlvo.com.mx/*']],['build hook',c=>c.build={command:'synthetic'}],['service',c=>c.services=[]],
 ['previews',c=>c.preview_urls=true],['ingress',c=>c.workers_dev=false],['assets',c=>c.assets.run_worker_first=false],
 ['identity drift',c=>c.vars.SHARE_LINKS_IOS_APP_IDS='AAAAAAAAAA.com.example.app'],
])test('D deployment rejects '+name,async()=>{const c=structuredClone(current);mutate(c);await assert.rejects(associationDeployConfig(c,options));});
test('D deployment CLI pins cannot be overridden by snapshot',()=>assert.rejects(associationDeployConfig(current)));
test('D deployment rejects environment override before reading any private source',()=>assert.rejects(prepareAssociationDeploy('/never-read',{targetEnv:{SHARE_OG_ENABLED:'true'}})));

test('D deployment: prepare/check preserve snapshot, 0600 output, no overwrite, drift rejected',async()=>{
 const {mkdtempSync,mkdirSync,cpSync,writeFileSync,lstatSync,rmSync,symlinkSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {OUTPUT}=await import('../../scripts/share-links/prepare-associations-staging.mjs');
 const root=mkdtempSync(join(tmpdir(),'rlvo-d-deploy-test-'));
 try{
  mkdirSync(join(root,'.wrangler'));cpSync('.wrangler/share-links-staging-assets',join(root,'.wrangler/share-links-staging-assets'),{recursive:true});
  cpSync('wrangler.share-links.staging.private.template.jsonc',join(root,'wrangler.share-links.staging.private.template.jsonc'));
  const source=join(root,'snapshot.json'),input=JSON.stringify({...current,images:{binding:'IMAGES'}},null,2)+'\n';writeFileSync(source,input);
  const opts={root,targetEnv:{},...options};
  const prepared=await prepareAssociationDeploy(source,opts);assert.equal(prepared.guard,'PASS');assert.equal(prepared.retainedImagesBinding,true);assert.equal(prepared.deploymentAuthorized,false);
  const out=join(root,OUTPUT),contents=readFileSync(out,'utf8'),mtime=lstatSync(out).mtimeMs;
  assert.equal(lstatSync(out).mode&0o777,0o600);assert.equal(readFileSync(source,'utf8'),input);
  await prepareAssociationDeploy(source,{...opts,check:true});assert.equal(lstatSync(out).mtimeMs,mtime);
  await assert.rejects(prepareAssociationDeploy(source,opts));assert.equal(readFileSync(out,'utf8'),contents);
  writeFileSync(out,contents.replace('"SHARE_OG_ENABLED": "false"','"SHARE_OG_ENABLED": "true"'));
  await assert.rejects(prepareAssociationDeploy(source,{...opts,check:true}));
  writeFileSync(out,contents);writeFileSync(join(root,'.wrangler/share-links-staging-assets/favicon.svg'),'drift');
  await assert.rejects(prepareAssociationDeploy(source,{...opts,check:true}));
  rmSync(out);symlinkSync(source,out);await assert.rejects(prepareAssociationDeploy(source,{...opts,check:true}));
 }finally{rmSync(root,{recursive:true,force:true});}
});
