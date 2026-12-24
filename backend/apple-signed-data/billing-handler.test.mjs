import test from 'node:test';
import assert from 'node:assert/strict';
import {handleAppleBilling} from './billing-handler.mjs';
const a='00000000-0000-4000-8000-000000000001',s='00000000-0000-4000-8000-000000000002',t='00000000-0000-4000-8000-000000000003';
const owner={accountId:a,sessionId:s,expectedAppAccountToken:t,live:true,writeFenced:false,recoverable:true};
const req=body=>new Request('https://example.invalid/apple-billing',{method:'POST',headers:{authorization:'Bearer test-token'},body:JSON.stringify(body)});
const deps=()=>({config:{enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co'},sessions:{resolve:async()=>owner},readContext:async()=>({vip:false,vipPlus:false,supporter:false,supporterAvailable:true,checkoutAvailable:true,restoreAvailable:true})});
test('Supporter context explicitly confirmed, never inferred by client',async()=>{
 const d=deps();let r=await handleAppleBilling(req({action:'context',productId:'Supporter'}),d);
 assert.equal(r.status,200);assert.equal((await r.json()).checkoutAvailable,false);
 d.config.supporterConfirmed=true;r=await handleAppleBilling(req({action:'context',productId:'Supporter'}),d);
 const j=await r.json();assert.equal(j.checkoutAvailable,true);assert.equal(j.supporterAvailable,true);assert.equal(j.sessionId,s);
});
test('reject client owner selection, guest and disabled route',async()=>{
 const d=deps();assert.equal((await handleAppleBilling(req({action:'context',accountId:a}),d)).status,400);
 d.sessions.resolve=async()=>({...owner,recoverable:false});assert.equal((await handleAppleBilling(req({action:'context'}),d)).status,401);
 d.config.enabled=false;assert.equal((await handleAppleBilling(req({action:'context'}),d)).status,503);
});
test('account changes and raw adapter failures never leak secrets',async()=>{
 const d=deps();let n=0;d.sessions.resolve=async()=>({...owner,sessionId:++n===1?s:t});
 assert.equal((await handleAppleBilling(req({action:'context'}),d)).status,409);
 d.sessions.resolve=async()=>owner;d.readContext=async()=>{throw Error('SECRET_RAW_PROVIDER_TOKEN')};
 const r=await handleAppleBilling(req({action:'context'}),d);assert.equal(r.status,503);assert.ok(!(await r.text()).includes('SECRET'));
});
test('every Supporter plan length needs the Supporter release gate',async()=>{
 for(const productId of ['Supporter','SupporterQuarterly','SupporterSemiAnnual']){
  const d=deps();let r=await handleAppleBilling(req({action:'context',productId}),d);
  assert.equal((await r.json()).checkoutAvailable,false,productId);
  d.config.supporterConfirmed=true;r=await handleAppleBilling(req({action:'context',productId}),d);
  assert.equal((await r.json()).checkoutAvailable,true,productId);
 }
});
