import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,verify,createHash} from 'node:crypto';
import {createAppleErasureApprovalStage,createAppleErasureApprovalStore} from '../supabase/functions/_shared/apple-erasure-approval-stage.mjs';
import {createAppleErasureCaptureStage} from '../supabase/functions/_shared/apple-erasure-capture-stage.mjs';
import {openAppleErasureGrant} from '../supabase/functions/_shared/apple-erasure-grant-envelope.mjs';
import {APPLE_NATIVE_CLIENT_ID,exchangeAppleDeletionGrant,revokeAppleDeletionGrant,verifyAppleErasureApproval} from '../supabase/functions/_shared/apple-deletion-grant.mjs';
const rsa=generateKeyPairSync('rsa',{modulusLength:2048}),ec=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const config={enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co',clientId:APPLE_NATIVE_CLIENT_ID,teamId:'TEAM123456',keyId:'KEY1234567',privateKey:ec.privateKey.export({type:'pkcs8',format:'pem'})};
const subject='apple-subject-a',rawNonce='1'.repeat(64),nonce=createHash('sha256').update(rawNonce).digest('hex');
const now=()=>Math.floor(Date.now()/1000);
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function jwt(overrides={},header={}){
 const unsigned=b64({alg:'RS256',kid:'apple-key',...header})+'.'+b64({iss:'https://appleid.apple.com',aud:APPLE_NATIVE_CLIENT_ID,sub:subject,nonce,iat:now(),exp:now()+120,...overrides});
 return unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),rsa.privateKey).toString('base64url');
}
const input=()=>({expectedSubject:subject,rawNonce,identityToken:jwt(),authorizationCode:'synthetic-one-use-code'});
function fake({keys=[{...rsa.publicKey.export({format:'jwk'}),kid:'apple-key',alg:'RS256',use:'sig'}],grant,status=200,error='invalid_grant',revokeStatus=200,revokeBody='',network=false}={}){
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({url,options});assert.equal(options.redirect,'error');
  if(network)throw Error('secret-bearing transport exception must not escape');
  if(url.endsWith('/auth/keys'))return Response.json({keys});
  const body=options.body;
  assert.equal(body.get('client_id'),APPLE_NATIVE_CLIENT_ID);
  const [head,payload,sig]=body.get('client_secret').split('.');
  const decoded=JSON.parse(Buffer.from(payload,'base64url'));
  assert.equal(decoded.sub,APPLE_NATIVE_CLIENT_ID);assert.equal(decoded.aud,'https://appleid.apple.com');assert.equal(decoded.exp-decoded.iat,300);
  assert.equal(JSON.parse(Buffer.from(head,'base64url')).alg,'ES256');
  assert.ok(verify('sha256',Buffer.from(head+'.'+payload),{key:ec.publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url')));
  if(url.endsWith('/auth/token')){
   assert.equal(body.get('grant_type'),'authorization_code');assert.equal(body.get('code'),'synthetic-one-use-code');
   return Response.json(status===200?(grant??{id_token:jwt(),refresh_token:'refresh-a',access_token:'access-a'}):{error},{status});
  }
  assert.equal(url,'https://appleid.apple.com/auth/revoke');assert.equal(body.get('token'),'refresh-a');assert.equal(body.get('token_type_hint'),'refresh_token');
  return new Response(revokeBody,{status:revokeStatus});
 };
 return {fetcher,calls};
}
test('signed identity and exchanged grant are bound to owner; prefer refresh token; separate revocation acknowledgment',async()=>{
 const f=fake();const grant=await exchangeAppleDeletionGrant(config,input(),f.fetcher);
 assert.deepEqual(grant,{subject,token:'refresh-a',tokenType:'refresh_token'});
 assert.deepEqual(f.calls.map(x=>x.url),['https://appleid.apple.com/auth/keys','https://appleid.apple.com/auth/token']);
 assert.deepEqual(await revokeAppleDeletionGrant(config,subject,grant,f.fetcher),{revocationAcknowledged:true});
 assert.equal(f.calls.length,3);
});
test('wrong nonce, issuer, audience, subject, expired/stale/future tokens, invalid signature and algorithm rejected before exchanging code',async()=>{
 for(const token of [jwt({nonce:'wrong'}),jwt({iss:'https://example.test'}),jwt({aud:'wrong'}),jwt({sub:'other'}),jwt({exp:now()-1}),jwt({iat:now()-600}),jwt({iat:now()+120}),jwt({}, {alg:'none'}),jwt().replace(/\.[^.]+$/,'.AAAA')]){
  const f=fake();await assert.rejects(exchangeAppleDeletionGrant(config,{...input(),identityToken:token},f.fetcher),{code:'invalid_identity'});
  assert.equal(f.calls.length,1);
 }
});
test('code exchange identity mismatch and missing grant fail before revoke',async()=>{
 for(const grant of [{id_token:jwt({sub:'other'}),refresh_token:'refresh-a'},{id_token:jwt({nonce:'wrong'}),refresh_token:'refresh-a'},{refresh_token:'refresh-a'}]){
  const f=fake({grant});await assert.rejects(exchangeAppleDeletionGrant(config,input(),f.fetcher),{code:'invalid_identity'});assert.equal(f.calls.length,2);
 }
 const f=fake({grant:{id_token:jwt()}});await assert.rejects(exchangeAppleDeletionGrant(config,input(),f.fetcher),{code:'provider_response'});
});
test('native exchanged ID token may omit nonce, but the original identity must contain it; access-token fallback',async()=>{
 const f=fake({grant:{id_token:jwt({nonce:undefined}),access_token:'access-a'}});
 assert.deepEqual(await exchangeAppleDeletionGrant(config,input(),f.fetcher),{subject,token:'access-a',tokenType:'access_token'});
 const g=fake();await assert.rejects(exchangeAppleDeletionGrant(config,{...input(),identityToken:jwt({nonce:undefined})},g.fetcher),{code:'invalid_identity'});
});
test('disabled/production/wrong client and cross-subject grants never call Apple',async()=>{
 for(const c of [{...config,enabled:false},{...config,supabaseUrl:'https://nyjwigipamnvpdvpauuv.supabase.co'},{...config,clientId:'wrong'}]){
  const f=fake();await assert.rejects(exchangeAppleDeletionGrant(c,input(),f.fetcher),{code:'disabled'});assert.equal(f.calls.length,0);
 }
 const f=fake();await assert.rejects(revokeAppleDeletionGrant(config,'other',{subject,token:'refresh-a',tokenType:'refresh_token'},f.fetcher),{code:'invalid_identity'});assert.equal(f.calls.length,0);
});
test('provider failures have safe fixed codes and no false acknowledgment',async()=>{
 for(const [status,error,code] of [[400,'invalid_grant','fresh_authorization_required'],[400,'invalid_client','configuration'],[429,'secret','provider_unavailable'],[503,'secret','provider_unavailable']]){
  const f=fake({status,error});await assert.rejects(exchangeAppleDeletionGrant(config,input(),f.fetcher),{code});
 }
 const f=fake({network:true});await assert.rejects(exchangeAppleDeletionGrant(config,input(),f.fetcher),{code:'provider_unavailable'});
 const g=fake({revokeStatus:503});await assert.rejects(revokeAppleDeletionGrant(config,subject,{subject,token:'refresh-a',tokenType:'refresh_token'},g.fetcher),{code:'provider_unavailable'});
});
test('unknown or duplicate signing keys fail closed',async()=>{
 const key={...rsa.publicKey.export({format:'jwk'}),kid:'apple-key',alg:'RS256'};
 for(const keys of [[],[key,key]]){const f=fake({keys});await assert.rejects(exchangeAppleDeletionGrant(config,input(),f.fetcher),{code:'invalid_identity'});assert.equal(f.calls.length,1);}
});

test('oversize and invalid UTF-8 provider responses fail before exchanging credentials',async()=>{
 let canceled=false,calls=0;
 const oversized=()=>new Response(new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(32769));},cancel(){canceled=true;}}));
 await assert.rejects(exchangeAppleDeletionGrant(config,input(),async()=>{calls++;return oversized();}),{code:'provider_response'});
 assert.equal(calls,1);assert.equal(canceled,true);
 await assert.rejects(exchangeAppleDeletionGrant(config,input(),async()=>new Response(new Uint8Array([0xff]))),{code:'provider_response'});
});

const accountId='00000000-0000-4000-8000-000000000001',sessionId='00000000-0000-4000-8000-000000000002',requestId='00000000-0000-4000-8000-000000000003',challengeId='00000000-0000-4000-8000-000000000004';
async function captureFixture(){
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const f=fake(),session={accountId,sessionId},challenge={...session,requestId,challengeId,subject,rawNonce,revision:0,consumed:true};
 const payload={challengeId,identityToken:jwt(),authorizationCode:'synthetic-one-use-code'};
 let consumed=false;
 const stored=[];
 const options={config,fetcher:f.fetcher,resolveEncryptionKey:async()=>({keyId:'fixture',key}),
  consumeChallenge:async value=>{if(consumed||value.accountId!==accountId||value.sessionId!==sessionId||value.challengeId!==challengeId)return null;consumed=true;return challenge;},
  persistGrant:async value=>{stored.push(value);return {committed:true,accountId,requestId,challengeId};}};
 return {key,f,session,challenge,payload,stored,options};
}
test('capture binds one-use server challenge to verified session and persists only ciphertext',async()=>{
 const x=await captureFixture(),capture=createAppleErasureCaptureStage(x.options);
 assert.deepEqual(await capture(x.session,{...x.payload,accountId:'spoof',subject:'spoof'}),{status:'captured'});
 assert.equal(x.stored.length,1);assert.equal(x.f.calls.length,2);
 const record=x.stored[0];assert.equal(record.subject,subject);assert.equal(record.accountId,accountId);
 assert.ok(!JSON.stringify(record).includes('refresh-a'));assert.ok(!JSON.stringify(record).includes('synthetic-one-use-code'));
 assert.deepEqual(await openAppleErasureGrant({accountId,requestId,subject},record.envelope,async()=>x.key),{subject,token:'refresh-a',tokenType:'refresh_token'});
 assert.deepEqual(await capture(x.session,x.payload),{status:'denied'});assert.equal(x.f.calls.length,2);
});
test('wrong session, mismatched challenge and disabled production cannot exchange a code',async()=>{
 const x=await captureFixture(),capture=createAppleErasureCaptureStage(x.options);
 assert.deepEqual(await capture({...x.session,sessionId:requestId},x.payload),{status:'denied'});
 const mismatch=createAppleErasureCaptureStage({...x.options,consumeChallenge:async()=>({...x.challenge,accountId:sessionId})});
 assert.deepEqual(await mismatch(x.session,x.payload),{status:'denied'});
 const prod=createAppleErasureCaptureStage({...x.options,config:{...config,supabaseUrl:'https://nyjwigipamnvpdvpauuv.supabase.co'}});
 assert.deepEqual(await prod(x.session,x.payload),{status:'unavailable'});
 assert.equal(x.f.calls.length,0);assert.equal(x.stored.length,0);
});
test('invalid encryption key fails before consuming challenge; uncertain persistence never acknowledges or retries',async()=>{
 const x=await captureFixture();
 const invalid=createAppleErasureCaptureStage({...x.options,resolveEncryptionKey:async()=>({keyId:'fixture',key:null})});
 assert.deepEqual(await invalid(x.session,x.payload),{status:'unavailable'});assert.equal(x.f.calls.length,0);
 const capture=createAppleErasureCaptureStage({...x.options,persistGrant:async()=>{throw Error('sensitive DB error');}});
 assert.deepEqual(await capture(x.session,x.payload),{status:'reconcile_or_fresh_authorization'});
 assert.equal(x.f.calls.length,2);assert.deepEqual(await capture(x.session,x.payload),{status:'denied'});assert.equal(x.f.calls.length,2);
});

test('fresh approval uses only Apple signing keys; no code exchange or revocation',async()=>{
 const f=fake();assert.deepEqual(await verifyAppleErasureApproval(config,input(),f.fetcher),{verified:true});
 assert.deepEqual(f.calls.map(x=>x.url),['https://appleid.apple.com/auth/keys']);
 for(const token of [jwt({nonce:'wrong'}),jwt({sub:'other'}),jwt({iat:now()-600})]){
  const g=fake();await assert.rejects(verifyAppleErasureApproval(config,{...input(),identityToken:token},g.fetcher),{code:'invalid_identity'});assert.equal(g.calls.length,1);
 }
});
test('fresh approval records exact one-use server challenge, no client account or subject',async()=>{
 const f=fake(),session={accountId,sessionId,expiresAtMs:Date.now()+60000},calls=[];
 const q={accountId,sessionId,requestId,challengeId,subject,rawNonce,consumed:true};
 let consumed=false;
 const pool={query:async(sql,args)=>{
  calls.push({sql,args});
  if(sql.includes('consume_approval')){const challenge=consumed?null:q;consumed=true;return {rows:[{challenge}]};}
  if(sql.includes('record_approval'))return {rows:[{recorded:true}]};
  throw Error('unexpected SQL');
 }};
 const stage=createAppleErasureApprovalStage({config,...createAppleErasureApprovalStore({pool}),fetcher:f.fetcher});
 assert.deepEqual(await stage(session,{challengeId,identityToken:jwt(),subject:'spoof',accountId:'spoof'}),{status:'approved'});
 assert.deepEqual(calls.map(x=>x.args),[[accountId,sessionId,challengeId],[accountId,sessionId,requestId,challengeId,subject]]);
 assert.deepEqual(await stage(session,{challengeId,identityToken:jwt()}),{status:'denied'});
 assert.equal(f.calls.length,1);
});
test('wrong identity, wrong session, expired JWT and disabled production never record approval',async()=>{
 const f=fake(),session={accountId,sessionId,expiresAtMs:Date.now()+60000};let records=0;
 const options={config,fetcher:f.fetcher,consumeChallenge:async()=>({accountId,sessionId,requestId,challengeId,subject,rawNonce,consumed:true}),recordApproval:async()=>{records++;return true;}};
 const stage=createAppleErasureApprovalStage(options);
 assert.deepEqual(await stage(session,{challengeId,identityToken:jwt({sub:'other'})}),{status:'reconcile'});
 assert.deepEqual(await stage({...session,sessionId:requestId},{challengeId,identityToken:jwt()}),{status:'denied'});
 assert.deepEqual(await stage({...session,expiresAtMs:0},{challengeId,identityToken:jwt()}),{status:'denied'});
 assert.deepEqual(await createAppleErasureApprovalStage({...options,config:{...config,supabaseUrl:'https://nyjwigipamnvpdvpauuv.supabase.co'}})(session,{challengeId,identityToken:jwt()}),{status:'unavailable'});
 assert.equal(records,0);assert.equal(f.calls.length,1);
});
