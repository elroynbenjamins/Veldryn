import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {APPLE_APP_ID,appleDeploymentEnvironments,appleDeploymentKnown,appleEnvironmentKnown} from '../supabase/functions/_shared/apple-deployment.mjs';
const STAGING='https://iqfmmpvwanvvmxcftfxw.supabase.co',PRODUCTION='https://nyjwigipamnvpdvpauuv.supabase.co';

test('only staging and production are deployments, each with its own environments',()=>{
 assert.equal(appleDeploymentKnown(STAGING),true);assert.equal(appleDeploymentKnown(PRODUCTION),true);
 for(const url of [undefined,null,'',STAGING+'/',PRODUCTION.toUpperCase(),'https://example.supabase.co','http://iqfmmpvwanvvmxcftfxw.supabase.co'])assert.equal(appleDeploymentKnown(url),false);
 assert.deepEqual(appleDeploymentEnvironments({supabaseUrl:STAGING}),['Sandbox']);
 // Staging can never be talked into Production, whatever is attested.
 assert.deepEqual(appleDeploymentEnvironments({supabaseUrl:STAGING,sandboxOnProduction:true}),['Sandbox']);
 assert.deepEqual(appleDeploymentEnvironments({supabaseUrl:PRODUCTION}),['Production']);
 assert.deepEqual(appleDeploymentEnvironments({supabaseUrl:PRODUCTION,sandboxOnProduction:'true'}),['Production']);
 assert.deepEqual(appleDeploymentEnvironments({supabaseUrl:PRODUCTION,sandboxOnProduction:true}),['Production','Sandbox']);
 for(const config of [undefined,null,{},{supabaseUrl:'https://example.supabase.co',sandboxOnProduction:true}])assert.deepEqual(appleDeploymentEnvironments(config),[]);
 assert.equal(appleEnvironmentKnown('Sandbox'),true);assert.equal(appleEnvironmentKnown('Production'),true);
 for(const environment of ['Xcode','LocalTesting','sandbox','PRODUCTION','',undefined,null])assert.equal(appleEnvironmentKnown(environment),false);
 assert.equal(APPLE_APP_ID,6841435363);
});

test('no Apple module names a project or an environment on its own',()=>{
 const library=new URL('../apple-signed-data/',import.meta.url),shared=new URL('../supabase/functions/_shared/',import.meta.url);
 const files=[...readdirSync(library).filter(name=>name.endsWith('.mjs')&&!name.endsWith('.test.mjs')).map(name=>new URL(name,library)),
  ...['apple-commerce-policy.mjs','apple-commerce-ledger.mjs','apple-supporter-lifecycle.mjs','apple-edge-host.mjs'].map(name=>new URL(name,shared))];
 assert.ok(files.length>=24);
 for(const file of files){
  const code=readFileSync(file,'utf8').split('\n').filter(line=>!line.trim().startsWith('//')&&!line.trim().startsWith('*')).join('\n');
  assert.doesNotMatch(code,/supabase\.co/,file.pathname);
  assert.doesNotMatch(code,/['"]Sandbox['"]/,file.pathname);
 }
});
