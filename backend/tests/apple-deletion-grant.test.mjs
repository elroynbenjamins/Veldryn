import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,verify,createHash} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
import {parseArgs,prepareKeySecrets,installKeySecrets} from '../../tools/apple-erasure-key-setup.mjs';
import {createAppleErasureEdgeHost,readAppleErasureHostConfig} from '../supabase/functions/_shared/apple-erasure-edge-host.mjs';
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

test('host is off by default, denies production and administrator connection strings before opening ports',async()=>{
 const calls=[];const env={SUPABASE_URL:config.supabaseUrl};
 const host=createAppleErasureEdgeHost({env:k=>env[k],openPool:()=>{calls.push('pool');throw Error('must not open');},createAuth:()=>{calls.push('auth');throw Error('must not open');}});
 const request=()=>new Request('https://example.invalid/apple-erasure',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
 assert.equal((await host(request())).status,404);
 env.VELDRYN_APPLE_ERASURE_ENABLED='true';
 assert.equal((await host(request())).status,404);
 env.SUPABASE_URL='https://nyjwigipamnvpdvpauuv.supabase.co';
 assert.equal((await host(request())).status,404);
 assert.deepEqual(calls,[]);
});
function hostFixture({wrongRole=false}={}){
 const env={
  SUPABASE_URL:config.supabaseUrl,SUPABASE_ANON_KEY:'synthetic-public-key',VELDRYN_APPLE_ERASURE_ENABLED:'true',
  VELDRYN_APPLE_ERASURE_QA_ACCOUNT_ID:accountId,
  VELDRYN_APPLE_ERASURE_CAPTURE_DB_URL:'postgresql://veldryn_apple_erasure_capture:fake@db.iqfmmpvwanvvmxcftfxw.supabase.co:5432/postgres',
  VELDRYN_APPLE_ERASURE_APPROVAL_DB_URL:'postgresql://veldryn_apple_erasure_approval:fake@db.iqfmmpvwanvvmxcftfxw.supabase.co:5432/postgres',
  VELDRYN_APPLE_SIGNIN_TEAM_ID:config.teamId,VELDRYN_APPLE_SIGNIN_KEY_ID:config.keyId,VELDRYN_APPLE_SIGNIN_PRIVATE_KEY:config.privateKey,
  VELDRYN_APPLE_ERASURE_VAULT_KEY_ID:'fixture-key',VELDRYN_APPLE_ERASURE_VAULT_KEY_HEX:'ab'.repeat(32)
 };
 const provider=fake(),calls=[],state={approved:false,begun:false,approvalConsumed:false,captureConsumed:false,challenge:null,envelope:null,owner:accountId};
 const approvalId='00000000-0000-4000-8000-000000000008',approvalNonce='2'.repeat(64),approvalDigest=createHash('sha256').update(approvalNonce).digest('hex');
 const fakeExpiry=()=>new Date(Date.now()+299000).toISOString();
 const auth={
  getClaims:async()=>({data:{claims:{iss:env.SUPABASE_URL+'/auth/v1',aud:'authenticated',role:'authenticated',is_anonymous:false,sub:state.owner,session_id:sessionId,iat:now(),exp:now()+120}},error:null}),
  getUser:async()=>({data:{user:{id:state.owner,is_anonymous:false,identities:[{provider:'apple'}]}},error:null})
 };
 const pool=url=>{
  const role=new URL(url).username;
  return {close:async()=>{calls.push('closed');},query:async(sql,args)=>{
   calls.push(sql);
   if(sql.includes('from pg_roles'))return {rows:[{role:wrongRole?'postgres':role,session_role:role,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false}]};
   assert.equal(args[0],accountId);assert.equal(args[1],sessionId);
   if(sql.includes('read_approval_challenge'))return {rows:[{challenge:state.approved?null:{challengeId:approvalId,rawNonce:approvalNonce,expiresAt:fakeExpiry()}}]};
   if(sql.includes('consume_approval')){const challenge=state.approvalConsumed?null:{accountId,sessionId,requestId,challengeId:approvalId,subject,rawNonce:approvalNonce,consumed:true};state.approvalConsumed=true;return {rows:[{challenge}]};}
   if(sql.includes('record_approval')){assert.equal(args[2],requestId);assert.equal(args[3],approvalId);assert.equal(args[4],subject);state.approved=true;return {rows:[{recorded:true}]};}
   if(sql.includes('reserve_attempt'))return {rows:[{attempt:state.begun?'allowed':'denied'}]};
   if(sql.includes('issue_challenge')){state.challenge=args[2];state.nonce=args[3];return {rows:[{challenge:{challengeId:state.challenge,rawNonce:state.nonce,expiresAt:fakeExpiry()}}]};}
   if(sql.includes('challenge_receipt'))return {rows:[{receipt:state.envelope?{committed:true,accountId,requestId,challengeId:state.challenge}:null}]};
   if(sql.includes('consume_challenge')){const challenge=state.captureConsumed?null:{accountId,sessionId,requestId,challengeId:state.challenge,subject,rawNonce:state.nonce,revision:0,consumed:true};state.captureConsumed=true;return {rows:[{challenge}]};}
   if(sql.includes('persist_challenge')){state.envelope=JSON.parse(args[6]);return {rows:[{receipt:{committed:true,accountId,requestId,challengeId:state.challenge}}]};}
   throw Error('unexpected SQL');
  }};
 };
 const host=createAppleErasureEdgeHost({env:k=>env[k],openPool:pool,createAuth:()=>auth,fetcher:async(url,options)=>{
  if(url.endsWith('/auth/token')){
   const captureNonce=createHash('sha256').update(state.nonce).digest('hex');
   // The actual provider adapter verifies the independently signed exchange
   // identity. Use the same synthetic keys but the newly generated nonce.
   const response=await provider.fetcher(url,options);
   assert.equal(response.status,200);
   return Response.json({id_token:jwt({nonce:captureNonce}),refresh_token:'refresh-a'});
  }
  return provider.fetcher(url,options);
 }});
 const request=body=>host(new Request('https://example.invalid/apple-erasure',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer fixture.token.jwt'},body:JSON.stringify(body)}));
 return {env,state,calls,provider,request,approvalId,approvalDigest};
}
test('deployment host validates actual restricted roles, denies non-allowlisted users and performs no work in production',async()=>{
 const f=hostFixture({wrongRole:true});assert.equal((await f.request({action:'issue'})).status,404);
 assert.equal(f.provider.calls.length,0);assert.ok(f.calls.includes('closed'));
 const g=hostFixture();g.state.owner=requestId;assert.equal((await g.request({action:'issue'})).status,401);
 assert.ok(g.calls.every(s=>s.includes('from pg_roles')));assert.equal(g.provider.calls.length,0);
 const h=hostFixture();h.env.VELDRYN_APPLE_ERASURE_CAPTURE_DB_URL='postgresql://postgres:fake@db.iqfmmpvwanvvmxcftfxw.supabase.co:5432/postgres';
 assert.equal(readAppleErasureHostConfig(k=>h.env[k]),null);
 assert.equal((await h.request({action:'issue'})).status,404);assert.deepEqual(h.calls,[]);
});
test('single automated hosted flow: approval, explicit begin boundary, grant capture, receipt recovery; no real Apple account needed',async()=>{
 const f=hostFixture();
 const first=await f.request({action:'approval_challenge',confirmation:'DELETE ACCOUNT'});assert.equal(first.status,200);
 const approval=await first.json();assert.equal(approval.challengeId,f.approvalId);
 const verified=await f.request({action:'approve',confirmation:'DELETE ACCOUNT',challengeId:approval.challengeId,identityToken:jwt({nonce:f.approvalDigest})});
 assert.deepEqual(await verified.json(),{status:'approved'});assert.equal(f.state.approved,true);
 assert.equal((await f.request({action:'issue'})).status,403,'approval must not start deletion or capture automatically');
 // This boundary represents the already-tested private begin SQL, not an
 // actual job, account mutation or network request.
 f.state.begun=true;
 const issue=await f.request({action:'issue'});assert.equal(issue.status,200);
 const challenge=await issue.json();
 const captureNonce=createHash('sha256').update(challenge.rawNonce).digest('hex');
 const body={action:'capture',challengeId:challenge.challengeId,identityToken:jwt({nonce:captureNonce}),authorizationCode:'synthetic-one-use-code'};
 const captured=await f.request(body);assert.deepEqual(await captured.json(),{status:'captured'});
 assert.ok(!JSON.stringify(f.state.envelope).includes('refresh-a'));
 const key=await crypto.subtle.importKey('raw',Buffer.from(f.env.VELDRYN_APPLE_ERASURE_VAULT_KEY_HEX,'hex'),{name:'AES-GCM'},false,['decrypt']);
 assert.deepEqual(await openAppleErasureGrant({accountId,requestId,subject},f.state.envelope,async()=>key),{subject,token:'refresh-a',tokenType:'refresh_token'});
 const prior=f.provider.calls.length;
 assert.deepEqual(await (await f.request({action:'receipt',challengeId:challenge.challengeId})).json(),{status:'captured'});
 assert.deepEqual(await (await f.request(body)).json(),{status:'captured'});assert.equal(f.provider.calls.length,prior);
 f.env.VELDRYN_APPLE_ERASURE_ENABLED='false';
 assert.equal((await f.request(body)).status,404);assert.equal(f.provider.calls.length,prior);
});

test('local key setup validates P-256 and holds staging; no arbitrary target or credentials on argv',()=>{
 const parsed=parseArgs(['--team-id',config.teamId,'--key-id',config.keyId,'--key-file','local.p8']);
 assert.equal(parsed.apply,false);
 assert.throws(()=>parseArgs(['--team-id',config.teamId,'--key-id',config.keyId,'--key-file','local.p8','--project-ref','production']),{message:'INVALID_ARGUMENT'});
 const values=prepareKeySecrets({teamId:config.teamId,keyId:config.keyId,pem:config.privateKey});
 assert.equal(values.VELDRYN_APPLE_ERASURE_ENABLED,'false');
 assert.equal(values.VELDRYN_APPLE_SIGNIN_PRIVATE_KEY.includes('\n'),false);
 assert.throws(()=>prepareKeySecrets({teamId:config.teamId,keyId:config.keyId,pem:rsa.privateKey.export({type:'pkcs8',format:'pem'})}));
 let path,called=0;
 installKeySecrets(values,{spawn:(command,args,options)=>{
  called++;assert.equal(command,'supabase');
  assert.deepEqual(args.slice(0,5),['secrets','set','--project-ref','iqfmmpvwanvvmxcftfxw','--env-file']);
  path=args[5];assert.equal(args.length,6);assert.equal(options.shell,false);assert.equal(options.stdio,'ignore');
  assert.equal(readFileSync(path,'utf8'),Object.entries(values).map(([k,v])=>k+'='+v).join('\n')+'\n');
  return {status:0};
 }});
 assert.equal(called,1);assert.equal(existsSync(path),false);
 assert.throws(()=>installKeySecrets({...values,VELDRYN_APPLE_ERASURE_ENABLED:'true'},{spawn:()=>{throw Error('must not dispatch')}}),{message:'UNSAFE_SECRET_SET'});
 assert.throws(()=>installKeySecrets(values,{spawn:(_command,args)=>{path=args[5];return {status:1}}}),{message:'SUPABASE_SECRET_INSTALL_FAILED'});
 assert.equal(existsSync(path),false);
});
test('single-line key prepared for local CLI matches actual provider import',async()=>{
 const values=prepareKeySecrets({teamId:config.teamId,keyId:config.keyId,pem:config.privateKey});
 const f=fake();const grant=await exchangeAppleDeletionGrant({...config,privateKey:values.VELDRYN_APPLE_SIGNIN_PRIVATE_KEY},input(),f.fetcher);
 assert.equal(grant.token,'refresh-a');
});

test('production capture host remains closed until both gates and exact project-scoped roles are configured',async()=>{
 const f=hostFixture();
 f.env.SUPABASE_URL='https://nyjwigipamnvpdvpauuv.supabase.co';
 assert.equal((await f.request({action:'issue'})).status,404);
 assert.deepEqual(f.calls,[]);
 f.env.VELDRYN_APPLE_ERASURE_PRODUCTION_PILOT='true';
 // Staging DB credentials must not be accepted by production.
 assert.equal((await f.request({action:'issue'})).status,404);
 assert.deepEqual(f.calls,[]);
 for(const name of ['VELDRYN_APPLE_ERASURE_CAPTURE_DB_URL','VELDRYN_APPLE_ERASURE_APPROVAL_DB_URL']){
  f.env[name]=f.env[name].replace('iqfmmpvwanvvmxcftfxw','nyjwigipamnvpdvpauuv');
 }
 assert.ok(readAppleErasureHostConfig(k=>f.env[k]));
 f.env.VELDRYN_APPLE_ERASURE_ENABLED='false';
 assert.equal((await f.request({action:'issue'})).status,404);
 assert.deepEqual(f.calls,[]);
 f.env.VELDRYN_APPLE_ERASURE_ENABLED='true';
 f.state.owner=requestId;
 assert.equal((await f.request({action:'approval_challenge',confirmation:'DELETE ACCOUNT'})).status,401);
 assert.equal(f.provider.calls.length,0);
 f.state.owner=accountId;
 const challenge=await f.request({action:'approval_challenge',confirmation:'DELETE ACCOUNT'});
 assert.equal(challenge.status,200);
 const q=await challenge.json();
 assert.deepEqual(await (await f.request({action:'approve',confirmation:'DELETE ACCOUNT',challengeId:q.challengeId,identityToken:jwt({nonce:f.approvalDigest})})).json(),{status:'approved'});
 assert.equal((await f.request({action:'issue'})).status,403);
 f.state.begun=true;
 const issue=await f.request({action:'issue'});
 assert.equal(issue.status,200);
 const capture=await issue.json(),digest=createHash('sha256').update(capture.rawNonce).digest('hex');
 assert.deepEqual(await (await f.request({action:'capture',challengeId:capture.challengeId,identityToken:jwt({nonce:digest}),authorizationCode:'synthetic-one-use-code'})).json(),{status:'captured'});
 const count=f.provider.calls.length;
 f.env.VELDRYN_APPLE_ERASURE_PRODUCTION_PILOT='false';
 assert.equal((await f.request({action:'receipt',challengeId:capture.challengeId})).status,404);
 assert.equal(f.provider.calls.length,count);
 f.env.VELDRYN_APPLE_ERASURE_PRODUCTION_PILOT='true';
 f.env.VELDRYN_APPLE_ERASURE_QA_ACCOUNT_ID=requestId;
 assert.equal((await f.request({action:'issue'})).status,404,'changed account requires fresh deployment/host');
});
