import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {generateKeyPairSync,sign,webcrypto} from 'node:crypto';
import vm from 'node:vm';

// Execute the real Edge handler and Google parser with isolated transport/DB fakes.
// No credentials, network calls, purchases or database writes leave this process.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(import.meta.url);
const ts=require(path.join(root,'apps/mobile/node_modules/typescript'));
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const oidcKey={...publicKey.export({format:'jwk'}),kid:'isolated-pubsub-key'};
const env={SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'public-test',SUPABASE_SERVICE_ROLE_KEY:'private-test',
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:'test@example.invalid',private_key:privateKey.export({type:'pkcs8',format:'pem'})})};
const purchases=new Map(),googleResponses=new Map(),historicalOwners=new Map(),accountLinks=new Map(),processedMessages=new Set();
let handler,anonymous=false,authValid=true;
let rtdnLookupFailure=null,cosmeticGrantFailure=null;
const cosmeticGrants=new Map();
// Read the allowlist from the migration, so a product that is on sale but
// missing from the purchase ledger fails here instead of after payment.
const ledgerSql=readFileSync(path.join(root,'backend/supabase/migrations/20261223200000_google_play_cosmetic_products_v1.sql'),'utf8');
const quotedIds=(text,quote)=>[...text.matchAll(new RegExp(quote+'([a-z0-9_]+)'+quote,'g'))].map(match=>match[1]).sort();
const ledgerProducts=new Set(quotedIds(ledgerSql.match(/check\(product_id in\(([\s\S]*?)\)\);/)[1],"'"));
const recordProducts=quotedIds(ledgerSql.match(/added constant text:=([^;]*);/)[1],"''");
const runtimeLogs=[];
const captureLog=level=>(...args)=>runtimeLogs.push({level,args});
const runtimeConsole={...console,log:captureLog('log'),warn:captureLog('warn'),error:captureLog('error')};
let acknowledgements=0,oauthRequests=0,recordCalls=0,rpcCalls=0,networkCalls=0,jwksRequests=0;
const accountId='test-account';
let signedInAccount=accountId;
const obfuscated=Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode('veldryn:'+accountId))).toString('hex');
function entitlements(){
  const rows=[...purchases.values()].filter(row=>row.p_account_id===signedInAccount);
  const active=id=>rows.some(row=>row.p_product_id===id&&row.p_entitlement_active);
  const plus=active('vip_plus');
  const sub=rows.find(row=>row.p_product_id==='supporter_monthly'&&row.p_entitlement_active&&Date.parse(row.p_expires_at)>Date.now());
  return {vip:active('vip'),vipPlus:plus,supporter:!!sub,supporterExpiresAt:sub?.p_expires_at??null};
}
const client={
  auth:{getUser:async()=>({data:{user:authValid?{id:signedInAccount,is_anonymous:anonymous}:null},error:null})},
  rpc:async(name,args)=>{
    rpcCalls++;
    if(name==='google_play_register_account_link_v1'){accountLinks.set(args.p_obfuscated_account_id,args.p_account_id);return {data:null,error:null};}
    if(name==='google_play_purchase_owner_v1')return {data:purchases.get(args.p_purchase_token)?.p_account_id??historicalOwners.get(args.p_purchase_token)??null,error:null};
    if(name==='google_play_account_from_obfuscated_v1')return {data:accountLinks.get(args.p_obfuscated_account_id)??null,error:null};
    if(name==='google_play_rtdn_processed_v1'){
      if(rtdnLookupFailure)throw rtdnLookupFailure;
      return {data:processedMessages.has(args.p_message_id),error:null};
    }
    if(name==='google_play_mark_rtdn_processed_v1'){processedMessages.add(args.p_message_id);return {data:null,error:null};}
    if(name==='commerce_entitlements_self_v1')return {data:entitlements(),error:null};
    if(name==='google_play_tokens_for_account_v1')return {data:[...purchases.values()].filter(row=>row.p_account_id===args.p_account_id).map(row=>({purchase_token:row.p_purchase_token,product_id:row.p_product_id,product_type:row.p_product_type})),error:null};
    if(name==='google_play_record_purchase_v1'){
      if(!ledgerProducts.has(args.p_product_id))return {error:{message:'UNKNOWN_GOOGLE_PLAY_PRODUCT'}};
      const previous=purchases.get(args.p_purchase_token);
      if(previous&&previous.p_account_id!==args.p_account_id)return {error:{message:'GOOGLE_PLAY_PURCHASE_ALREADY_BOUND'}};
      if(args.p_obfuscated_account_id&&accountLinks.get(args.p_obfuscated_account_id)!==args.p_account_id)return {error:{message:'GOOGLE_PLAY_ACCOUNT_MISMATCH'}};
      recordCalls++;
      purchases.set(args.p_purchase_token,args);return {error:null};
    }
    if(name==='profile_cosmetic_grant_server_v1'){
      if(cosmeticGrantFailure)return {data:null,error:{message:cosmeticGrantFailure}};
      assert.ok(purchases.get(args.p_idempotency_key.slice('play:'.length))?.p_entitlement_active,'Grant only after recording active access');
      assert.equal(args.p_source,'verified_google_play');
      const key=args.p_account_id+'|'+args.p_idempotency_key,replayed=cosmeticGrants.has(key);
      if(!replayed)cosmeticGrants.set(key,args);
      return {data:{applied:!replayed,replayed},error:null};
    }
    throw new Error('Unexpected RPC '+name);
  },
};
const context=vm.createContext({console:runtimeConsole,Response,Request,URL,URLSearchParams,TextEncoder,TextDecoder,Uint8Array,Date,Error,atob,btoa,crypto:webcrypto,
  Deno:{env:{get:name=>env[name]},serve:fn=>{handler=fn;}},
  fetch:async(url,init)=>{
    networkCalls++;
    if(url==='https://oauth2.googleapis.com/token'){oauthRequests++;return Response.json({access_token:'test-token',expires_in:3600});}
    if(url==='https://www.googleapis.com/oauth2/v3/certs'){jwksRequests++;return Response.json({keys:[oidcKey]});}
    assert.ok(url.startsWith('https://androidpublisher.googleapis.com/'),'Unexpected external request');
    if(url.endsWith(':acknowledge')){
      const token=decodeURIComponent(url.split('/tokens/')[1].slice(0,-':acknowledge'.length));
      assert.ok(purchases.get(token)?.p_entitlement_active,'Acknowledge only after recording active access');
      acknowledgements++;
      const body=googleResponses.get(token)?.body;
      if(body){body.acknowledgementState='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED';delete body.outOfAppPurchaseContext;}
      return new Response(null,{status:204});
    }
    const token=decodeURIComponent(url.split('/tokens/')[1]);
    const fixture=googleResponses.get(token);
    assert.ok(fixture,'No Google fixture for '+token);
    return Response.json(fixture.body,{status:fixture.status??200});
  },
});
const cache=new Map();
function load(file){
  if(cache.has(file))return cache.get(file).exports;
  const module={exports:{}};cache.set(file,module);
  const js=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const fn=vm.runInContext('(function(require,module,exports){'+js+'\n})',context,{filename:file});
  fn(id=>id.startsWith('npm:@supabase/supabase-js')?{createClient:()=>client}:load(path.resolve(path.dirname(file),id)),module,module.exports);
  return module.exports;
}
const google=load(path.join(root,'backend/supabase/functions/_shared/google-play.ts'));
assert.deepEqual([...ledgerProducts].sort(),Object.keys(google.GOOGLE_PLAY_PRODUCTS).sort(),'Every product on sale is accepted by the purchase table');
assert.deepEqual(recordProducts,[...ledgerProducts].filter(id=>id.startsWith('profile_cosmetic_')),'Every cosmetic set is accepted by the record function');
load(path.join(root,'backend/supabase/functions/play-billing/index.ts'));
const billingHandler=handler;
function oneTime(token,productId,state='PURCHASED',owner=obfuscated){
  googleResponses.set(token,{body:{productLineItem:[{productId}],purchaseStateContext:{purchaseState:state},obfuscatedExternalAccountId:owner,acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING'}});
  return {purchaseToken:token,productId,productType:'in-app'};
}
async function call(body){
  const response=await billingHandler(new Request('https://test.invalid/play-billing',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify(body)}));
  return {status:response.status,body:await response.json()};
}
// A catalog may load on-device even while the verification service is unconfigured.
// Account status must still work, but no new checkout may open in that state.
const configuredCredentials=env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
for(const invalidCredentials of [undefined,'{"private_key":"fixture-secret-fragment"',JSON.stringify({client_email:'fixture@example.invalid'})]){
  if(invalidCredentials===undefined)delete env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  else env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON=invalidCredentials;
  const status=await call({action:'context'});
  assert.equal(status.status,200,'Existing account benefits do not require Google credentials');
  assert.equal(status.body.checkoutAvailable,false,'Unconfigured checkout is explicit');
  assert.equal(status.body.entitlements.vip,false,'Unavailable billing never grants benefits');
  const prepared=await call({action:'prepare',productId:'vip'});
  assert.equal(prepared.status,400,'Unconfigured verification blocks new checkout');
  assert.equal(prepared.body.error,'GOOGLE_PLAY_BILLING_NOT_CONFIGURED');
  assert.ok(!JSON.stringify(prepared.body).includes('fixture-secret-fragment'),'Credential fragments never escape');
}
assert.equal(oauthRequests,0,'Invalid credential configuration never contacts Google');
env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON=JSON.stringify({client_email:'fixture@example.invalid',private_key:'-----BEGIN PRIVATE KEY-----\nnot-a-key\n-----END PRIVATE KEY-----'});
assert.equal((await call({action:'prepare',productId:'vip'})).body.error,'GOOGLE_PLAY_BILLING_NOT_CONFIGURED','Invalid signing keys block checkout before payment');
env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON=configuredCredentials;
assert.equal((await call({action:'context'})).body.checkoutAvailable,true,'Configured checkout is declared separately from owned benefits');
await assert.rejects(()=>google.verifyGooglePubSubOidc(new Request('https://test.invalid/play-billing-rtdn')),/GOOGLE_PLAY_RTDN_PUSH_SERVICE_ACCOUNT_EMAIL/,'Default audience never removes the required notification sender');

const vip=oneTime('vip-token','vip'),plus=oneTime('plus-token','vip_plus');
assert.equal((await call({action:'prepare',productId:'vip_plus'})).status,200);
assert.equal((await call({action:'prepare',productId:'vip_plus_upgrade'})).status,400,'Retired upgrade cannot open checkout');
assert.equal((await call({action:'verify',purchase:{...vip,productId:'vip_plus_upgrade'}})).status,400,'Retired upgrade cannot be recorded');
let result=await call({action:'restore',purchases:[plus,vip]});
assert.equal(result.status,200);assert.equal(result.body.entitlements.vipPlus,true);
assert.equal(acknowledgements,2,'Both purchases acknowledged after recording');
assert.equal((await call({action:'prepare',productId:'vip_plus'})).status,400,'Owned VIP+ blocked');
assert.equal((await call({action:'prepare',productId:'vip'})).status,400,'Owned VIP blocked');
assert.equal((await call({action:'restore',purchases:[plus,vip]})).status,200,'Duplicate restore is safe');
assert.equal(purchases.size,2,'Duplicate callbacks do not duplicate tokens');
oneTime('vip-token','vip','CANCELLED');
result=await call({action:'status'});
assert.equal(result.status,200);assert.equal(result.body.entitlements.vip,false,'VIP refund removes only VIP');
assert.equal(result.body.entitlements.vipPlus,true,'VIP refund preserves independently purchased VIP+');
purchases.clear();
result=await call({action:'verify',purchase:plus});
assert.equal(result.body.entitlements.vip,false,'VIP+ alone does not grant VIP');
assert.equal(result.body.entitlements.vipPlus,true,'VIP+ is independent');
assert.equal((await call({action:'prepare',productId:'vip'})).status,200,'VIP+ owner may buy VIP independently');
purchases.clear();
const pending=oneTime('pending','vip','PENDING');
const before=acknowledgements;
result=await call({action:'restore',purchases:[pending]});
assert.equal(result.body.entitlements.vip,false);assert.equal(result.body.verifiedProductIds.length,0,'Pending is not reported as restored');
assert.equal(acknowledgements,before,'Pending must never be acknowledged');
oneTime('pending','vip');
result=await call({action:'verify',purchase:pending});
assert.equal(result.body.entitlements.vip,true,'Completed pending payment grants VIP');
assert.equal((await call({action:'prepare',productId:'vip_plus'})).status,200,'VIP owner may buy VIP+ independently');
googleResponses.set('pending',{status:503,body:{error:'outage'}});
assert.equal((await call({action:'prepare',productId:'vip_plus'})).status,400,'Outage fails checkout closed');
assert.equal((await call({action:'status'})).status,400,'Status must not silently claim successful refresh');
googleResponses.set('pending',{status:404,body:{error:'missing'}});
result=await call({action:'status'});assert.equal(result.body.entitlements.vip,false,'Missing purchase revokes access');
const wrongAccount=oneTime('wrong-account','vip','PURCHASED','different-account');
assert.equal((await call({action:'verify',purchase:wrongAccount})).status,409,'Account binding enforced');
assert.ok(!purchases.has('wrong-account'));
assert.equal((await call({action:'verify',purchase:{...vip,productType:'subs'}})).status,409,'Wrong product type rejected');
anonymous=true;assert.equal((await call({action:'context'})).status,403);anonymous=false;
authValid=false;assert.equal((await call({action:'context'})).status,401);authValid=true;

const future=new Date(Date.now()+3600000).toISOString(),past=new Date(Date.now()-3600000).toISOString();
for(const [state,expiry,active] of [
  ['SUBSCRIPTION_STATE_ACTIVE',future,true],['SUBSCRIPTION_STATE_IN_GRACE_PERIOD',future,true],
  ['SUBSCRIPTION_STATE_CANCELED',future,true],['SUBSCRIPTION_STATE_ON_HOLD',future,false],
  ['SUBSCRIPTION_STATE_PAUSED',future,false],['SUBSCRIPTION_STATE_PENDING',future,false],
  ['SUBSCRIPTION_STATE_EXPIRED',past,false],['SUBSCRIPTION_STATE_ACTIVE',past,false],
  ['SUBSCRIPTION_STATE_ACTIVE','invalid',false],
]){
  googleResponses.set('sub',{body:{subscriptionState:state,externalAccountIdentifiers:{obfuscatedExternalAccountId:obfuscated},lineItems:[{productId:'supporter_monthly',expiryTime:expiry,offerDetails:{basePlanId:'monthly'}}]}});
  const parsed=await google.verifyGooglePlayPurchase('sub','subs','supporter_monthly');
  assert.equal(parsed.entitlementActive,active,state+' with '+expiry);
}

// Verify the configured project audience without trusting the incoming URL/Host.
env.GOOGLE_PLAY_RTDN_PUSH_SERVICE_ACCOUNT_EMAIL='pubsub@example.invalid';
load(path.join(root,'backend/supabase/functions/play-billing-rtdn/index.ts'));
const rtdnHandler=handler;
const issuedAt=Math.floor(Date.now()/1000);
const jwtPart=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const defaultAudience='https://test.invalid/functions/v1/play-billing-rtdn';
function signedOidc(overrides={},headerOverrides={}){
  const claims={iss:'https://accounts.google.com',aud:defaultAudience,email:'pubsub@example.invalid',email_verified:true,iat:issuedAt,exp:issuedAt+3600,...overrides};
  const unsigned=jwtPart({alg:'RS256',kid:oidcKey.kid,...headerOverrides})+'.'+jwtPart(claims);
  return unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),privateKey).toString('base64url');
}
let nextMessage=0;
const testNotification=Buffer.from(JSON.stringify({packageName:'com.elroybenjamins.veldryn',testNotification:{version:'1.0'}})).toString('base64');
function notificationRequest(token=signedOidc(),url=defaultAudience,headers={}){
  return new Request(url,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json',...headers},body:JSON.stringify({message:{data:testNotification,messageId:'audience-message-'+(++nextMessage)}})});
}
async function rejectedNotification(token,pattern,status=401,url=defaultAudience,headers={},beforeNetwork=false){
  const beforeRpc=rpcCalls,beforeFetch=networkCalls;
  await assert.rejects(()=>google.verifyGooglePubSubOidc(notificationRequest(token,url,headers)),pattern);
  const response=await rtdnHandler(notificationRequest(token,url,headers));
  assert.equal(response.status,status,'Invalid audience/authentication must not reach notification processing');
  assert.match(await response.text(),pattern);
  assert.equal(rpcCalls,beforeRpc,'Rejected notification must never reach the database');
  if(beforeNetwork)assert.equal(networkCalls,beforeFetch,'Invalid server configuration must fail before any network request');
}
const configuredBase=env.SUPABASE_URL;
assert.equal(jwksRequests,0,'Configuration rejection cases run before the first signing-key request');
for(const invalidBase of [undefined,'','   ','not-a-url','http://test.invalid','https://user@test.invalid','https://:password@test.invalid','https://user:password@test.invalid','https://test.invalid/nested','https://test.invalid?query=value','https://test.invalid?','https://test.invalid#fragment','https://test.invalid#']){
  if(invalidBase===undefined)delete env.SUPABASE_URL;else env.SUPABASE_URL=invalidBase;
  const pattern=!invalidBase?.trim()?/Missing server secret: SUPABASE_URL/:/Invalid server configuration: SUPABASE_URL must be an HTTPS origin/;
  await rejectedNotification(signedOidc(),pattern,500,defaultAudience,{},true);
}
env.SUPABASE_URL=configuredBase;
for(const missingSender of [undefined,'   ']){
  if(missingSender===undefined)delete env.GOOGLE_PLAY_RTDN_PUSH_SERVICE_ACCOUNT_EMAIL;else env.GOOGLE_PLAY_RTDN_PUSH_SERVICE_ACCOUNT_EMAIL=missingSender;
  await rejectedNotification(signedOidc(),/GOOGLE_PLAY_RTDN_PUSH_SERVICE_ACCOUNT_EMAIL/,500,defaultAudience,{},true);
}
env.GOOGLE_PLAY_RTDN_PUSH_SERVICE_ACCOUNT_EMAIL='pubsub@example.invalid';
assert.equal(jwksRequests,0,'Missing base/sender never requests Google keys');
for(const [audienceSetting,base] of [[undefined,'https://test.invalid'],['   ','https://test.invalid/'],[undefined,' https://test.invalid/ ']]){
  if(audienceSetting===undefined)delete env.GOOGLE_PLAY_RTDN_AUDIENCE;else env.GOOGLE_PLAY_RTDN_AUDIENCE=audienceSetting;
  env.SUPABASE_URL=base;
  assert.equal((await google.verifyGooglePubSubOidc(notificationRequest())).aud,defaultAudience,'Unset/blank audience derives the canonical project endpoint');
  assert.equal((await rtdnHandler(notificationRequest())).status,204,'Default audience accepts an authenticated Play test notification');
}
const explicitAudience='https://custom.invalid/approved-push-endpoint';
env.GOOGLE_PLAY_RTDN_AUDIENCE='  '+explicitAudience+'  ';
env.SUPABASE_URL='not-an-origin';
assert.equal((await google.verifyGooglePubSubOidc(notificationRequest(signedOidc({aud:explicitAudience})))).aud,explicitAudience,'Trimmed explicit audience takes precedence over base URL');
env.SUPABASE_URL=configuredBase;
assert.equal((await rtdnHandler(notificationRequest(signedOidc({aud:explicitAudience})))).status,204,'Handler honors explicit audience');
await rejectedNotification(signedOidc(),/Invalid Pub\/Sub OIDC audience/);
delete env.GOOGLE_PLAY_RTDN_AUDIENCE;
const spoofHeaders={host:'host-spoof.invalid',forwarded:'proto=https;host=forwarded.invalid','x-forwarded-host':'forwarded.invalid','x-forwarded-proto':'https'};
const spoofUrl='https://request-spoof.invalid/arbitrary-route';
assert.equal((await google.verifyGooglePubSubOidc(notificationRequest(signedOidc(),spoofUrl,spoofHeaders))).aud,defaultAudience,'Host/forwarded headers and request URL do not replace the configured project');
assert.equal((await rtdnHandler(notificationRequest(signedOidc(),spoofUrl,spoofHeaders))).status,204,'Handler authenticates against server configuration, not routing headers');
for(const aud of [spoofUrl,'https://host-spoof.invalid/functions/v1/play-billing-rtdn','https://forwarded.invalid/functions/v1/play-billing-rtdn'])await rejectedNotification(signedOidc({aud}),/Invalid Pub\/Sub OIDC audience/,401,spoofUrl,spoofHeaders);
for(const [claims,pattern] of [
  [{aud:'https://wrong.invalid'},/Invalid Pub\/Sub OIDC audience/],
  [{email:'other@example.invalid'},/Invalid Pub\/Sub OIDC service account/],
  [{iss:'https://wrong-issuer.invalid'},/Invalid Pub\/Sub OIDC issuer/],
  [{exp:issuedAt-60},/Expired Pub\/Sub OIDC token/],
  [{email_verified:false},/Invalid Pub\/Sub OIDC service account/],
])await rejectedNotification(signedOidc(claims),pattern);
const badSignature=signedOidc().split('.'),signatureBytes=Buffer.from(badSignature[2],'base64url');
signatureBytes[0]^=0xff;badSignature[2]=signatureBytes.toString('base64url');
await rejectedNotification(badSignature.join('.'),/Invalid Pub\/Sub OIDC signature/);

// Log only allowlisted reason codes. The existing response and database gates
// remain unchanged, including when an arbitrary error resembles an auth error.
for(const [token,message,reason] of [
  ['', 'Missing Pub/Sub OIDC bearer token','missing_bearer'],
  [signedOidc({}, {alg:'HS256'}),'Invalid Pub/Sub OIDC algorithm','invalid_algorithm'],
  [signedOidc({}, {kid:'unknown-fixture-key'}),'Unknown Pub/Sub OIDC signing key','unknown_signing_key'],
  [badSignature.join('.'),'Invalid Pub/Sub OIDC signature','invalid_signature'],
  [signedOidc({iss:'https://private-issuer.invalid'}),'Invalid Pub/Sub OIDC issuer','invalid_issuer'],
  [signedOidc({exp:issuedAt-60}),'Expired Pub/Sub OIDC token','invalid_time'],
  [signedOidc({aud:'https://private-audience.invalid/secret'}),'Invalid Pub/Sub OIDC audience','audience_mismatch'],
  [signedOidc({email:'private-sender@example.invalid'}),'Invalid Pub/Sub OIDC service account','service_account_mismatch'],
]){
  const beforeLogs=runtimeLogs.length,beforeRpc=rpcCalls,beforeRecords=recordCalls,beforeJournal=processedMessages.size;
  const response=await rtdnHandler(notificationRequest(token));
  assert.equal(response.status,401,'Diagnostics must preserve authentication rejection');
  assert.equal(await response.text(),message,'Diagnostics must preserve the existing response body');
  assert.deepEqual(runtimeLogs.slice(beforeLogs),[{level:'warn',args:['[play-billing-rtdn] Authentication rejected: '+reason]}],'Each rejection logs exactly one static reason code');
  assert.equal(rpcCalls,beforeRpc,'Rejected authentication must not reach the database');
  assert.equal(recordCalls,beforeRecords);assert.equal(processedMessages.size,beforeJournal,'Rejected authentication must not write to the notification journal');
}
const privateError='Invalid Pub/Sub OIDC audience private-error-token private-sender@example.invalid';
const beforeUnknownLogs=runtimeLogs.length,beforeUnknownRecords=recordCalls,beforeUnknownJournal=processedMessages.size;
rtdnLookupFailure=new Error(privateError);
const unknownErrorResponse=await rtdnHandler(notificationRequest());
rtdnLookupFailure=null;
assert.equal(unknownErrorResponse.status,401,'Existing error classification is unchanged');
assert.equal(await unknownErrorResponse.text(),privateError,'Existing arbitrary-error response is unchanged');
assert.equal(runtimeLogs.length,beforeUnknownLogs,'A partial message match must never log arbitrary errors');
assert.equal(recordCalls,beforeUnknownRecords);assert.equal(processedMessages.size,beforeUnknownJournal);

const beforeAcceptedLogs=runtimeLogs.length;
const acceptedRequest=notificationRequest(),duplicateRequest=acceptedRequest.clone();
assert.equal((await rtdnHandler(acceptedRequest)).status,204);
assert.deepEqual(runtimeLogs.slice(beforeAcceptedLogs),[{level:'log',args:['[play-billing-rtdn] Test notification accepted']}],'Accepted tests have a static diagnostic after successful journal recording');
const afterAcceptedLogs=runtimeLogs.length,afterAcceptedJournal=processedMessages.size;
assert.equal((await rtdnHandler(duplicateRequest)).status,204);
assert.equal(runtimeLogs.length,afterAcceptedLogs,'Duplicates retain their early return without a second acceptance marker');
assert.equal(processedMessages.size,afterAcceptedJournal);
const pendingRefundData=Buffer.from(JSON.stringify({packageName:'com.elroybenjamins.veldryn',pendingRefundReviewNotification:{}})).toString('base64');
const pendingRefundRequest=new Request(defaultAudience,{method:'POST',headers:{authorization:'Bearer '+signedOidc(),'content-type':'application/json'},body:JSON.stringify({message:{data:pendingRefundData,messageId:'isolated-pending-refund-review'}})});
assert.equal((await rtdnHandler(pendingRefundRequest)).status,204);
assert.equal(runtimeLogs.length,afterAcceptedLogs,'Pending refund review does not emit a test-acceptance marker');
assert.ok(processedMessages.has('isolated-pending-refund-review'),'Pending refund review retains normal journal processing');

// Google omits linkedPurchaseToken for re-subscriptions bought in the Play Store
// after expiry. Its owner hints disappear after acknowledgement, so exercise the
// actual webhook and client handler before and after that transition.
env.GOOGLE_PLAY_RTDN_AUDIENCE='https://test.invalid/play-billing-rtdn';
const oidcToken=signedOidc({aud:env.GOOGLE_PLAY_RTDN_AUDIENCE});
async function rtdn(token,authorization='Bearer '+oidcToken){
  const data=Buffer.from(JSON.stringify({packageName:'com.elroybenjamins.veldryn',subscriptionNotification:{notificationType:4,purchaseToken:token}})).toString('base64');
  const response=await rtdnHandler(new Request('https://test.invalid/play-billing-rtdn',{method:'POST',headers:{authorization,'content-type':'application/json'},body:JSON.stringify({message:{data,messageId:'isolated-message-'+(++nextMessage)}})}));
  return {status:response.status,text:await response.text()};
}
function subscription(token,overrides={}){
  googleResponses.set(token,{body:{subscriptionState:'SUBSCRIPTION_STATE_ACTIVE',acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',lineItems:[{productId:'supporter_monthly',expiryTime:future,offerDetails:{basePlanId:'monthly'}}],...overrides}});
  return {purchaseToken:token,productId:'supporter_monthly',productType:'subs'};
}
const accountB='other-account',obfuscatedB=await google.googlePlayObfuscatedAccountId(accountB);
accountLinks.set(obfuscatedB,accountB);
historicalOwners.set('expired-a',accountId);
historicalOwners.set('expired-b',accountB);
historicalOwners.set('linked-a',accountId);
historicalOwners.set('linked-b',accountB);
purchases.clear();

const expiredTokenPurchase=subscription('resubscribe-expired-token',{outOfAppPurchaseContext:{expiredPurchaseToken:'expired-a'}});
const beforeRtdnAuth=rpcCalls;
assert.equal((await rtdn(expiredTokenPurchase.purchaseToken,'Bearer invalid')).status,401,'The webhook authenticates before resolving any owner');
assert.equal(rpcCalls,beforeRtdnAuth,'An unauthenticated notification never reaches the database');
assert.equal((await rtdn(expiredTokenPurchase.purchaseToken)).status,204,'Known expired token binds a Play Store re-subscription');
const bound=purchases.get(expiredTokenPurchase.purchaseToken);
assert.equal(bound.p_account_id,accountId);
assert.equal(bound.p_obfuscated_account_id,obfuscated,'The canonical account link is persisted before acknowledgement');
assert.equal(googleResponses.get(expiredTokenPurchase.purchaseToken).body.outOfAppPurchaseContext,undefined,'Google removes the temporary owner context after acknowledgement');
assert.equal((await call({action:'verify',purchase:expiredTokenPurchase})).status,200,'Client verification can use the saved token owner after Google removes context');
assert.equal((await call({action:'status'})).status,200,'Later account refresh accepts the already-bound subscription');
assert.equal((await rtdn(expiredTokenPurchase.purchaseToken)).status,204,'Later notifications resolve the saved token owner');
signedInAccount=accountB;
const savedRecordCalls=recordCalls,savedAcknowledgements=acknowledgements;
assert.equal((await call({action:'verify',purchase:expiredTokenPurchase})).status,409,'An arbitrary caller cannot claim a saved subscription with no current Google account ID');
assert.equal(recordCalls,savedRecordCalls);assert.equal(acknowledgements,savedAcknowledgements);
signedInAccount=accountId;

const expiredIdPurchase=subscription('resubscribe-expired-id',{outOfAppPurchaseContext:{expiredExternalAccountIdentifiers:{obfuscatedExternalAccountId:obfuscated}}});
assert.equal((await call({action:'verify',purchase:expiredIdPurchase})).status,200,'Registered expired external ID can bind through authenticated verification');
assert.equal((await call({action:'restore',purchases:[expiredIdPurchase]})).status,200,'Restore works after the temporary context has gone');
const allAgree=subscription('resubscribe-all-agree',{externalAccountIdentifiers:{obfuscatedExternalAccountId:obfuscated},linkedPurchaseToken:'linked-a',outOfAppPurchaseContext:{expiredPurchaseToken:'expired-a',expiredExternalAccountIdentifiers:{obfuscatedExternalAccountId:obfuscated}}});
assert.equal((await rtdn(allAgree.purchaseToken)).status,204,'All owner evidence may consistently name the same account');

for(const [name,overrides,existingOwner] of [
  ['current-versus-expired-id',{externalAccountIdentifiers:{obfuscatedExternalAccountId:obfuscatedB},outOfAppPurchaseContext:{expiredExternalAccountIdentifiers:{obfuscatedExternalAccountId:obfuscated}}}],
  ['expired-token-versus-id',{outOfAppPurchaseContext:{expiredPurchaseToken:'expired-b',expiredExternalAccountIdentifiers:{obfuscatedExternalAccountId:obfuscated}}}],
  ['linked-token-versus-id',{linkedPurchaseToken:'linked-b',outOfAppPurchaseContext:{expiredExternalAccountIdentifiers:{obfuscatedExternalAccountId:obfuscated}}}],
  ['existing-token-versus-id',{outOfAppPurchaseContext:{expiredExternalAccountIdentifiers:{obfuscatedExternalAccountId:obfuscated}}},accountB],
  ['current-id-versus-expired-token',{externalAccountIdentifiers:{obfuscatedExternalAccountId:obfuscatedB},outOfAppPurchaseContext:{expiredPurchaseToken:'expired-a'}}],
  ['unmapped-current-id-versus-token',{externalAccountIdentifiers:{obfuscatedExternalAccountId:'f'.repeat(64)},outOfAppPurchaseContext:{expiredPurchaseToken:'expired-a'}}],
]){
  const purchase=subscription('conflict-'+name,overrides);
  if(existingOwner)historicalOwners.set(purchase.purchaseToken,existingOwner);
  const recordsBefore=recordCalls,acksBefore=acknowledgements;
  assert.equal((await call({action:'verify',purchase})).status,409,name+' must reject client verification');
  const notification=await rtdn(purchase.purchaseToken);
  assert.equal(notification.status,500,name+' must reject notification processing');
  assert.equal(notification.text,'GOOGLE_PLAY_ACCOUNT_MISMATCH');
  assert.equal(recordCalls,recordsBefore,name+' must never write a purchase');
  assert.equal(acknowledgements,acksBefore,name+' must never acknowledge');
}
const unknown=subscription('unlinked-resubscribe',{outOfAppPurchaseContext:{expiredPurchaseToken:'unknown-expired-token'}});
const unknownRecords=recordCalls,unknownAcks=acknowledgements;
assert.equal((await rtdn(unknown.purchaseToken)).status,503,'Unknown owners remain retryable and ungranted');
assert.equal((await call({action:'verify',purchase:{...unknown,expiredPurchaseToken:'expired-a',obfuscatedAccountId:obfuscated}})).status,409,'Caller-supplied owner hints cannot replace Google-verified context');
assert.equal(recordCalls,unknownRecords);assert.equal(acknowledgements,unknownAcks);

const pendingResubscribe=subscription('pending-resubscribe',{subscriptionState:'SUBSCRIPTION_STATE_PENDING',outOfAppPurchaseContext:{expiredPurchaseToken:'expired-a'}});
const beforePendingAck=acknowledgements;
assert.equal((await rtdn(pendingResubscribe.purchaseToken)).status,204);
assert.equal(purchases.get(pendingResubscribe.purchaseToken).p_entitlement_active,false,'Resolving a known owner never grants pending access');
assert.equal(acknowledgements,beforePendingAck,'Pending re-subscriptions remain unacknowledged');

// A notification alone must deliver a paid cosmetic set, even if the app closed
// before checkout finished, and must never deliver it twice.
async function rtdnOneTimeResponse(token,sku,messageId='isolated-one-time-'+(++nextMessage)){
  const data=Buffer.from(JSON.stringify({packageName:'com.elroybenjamins.veldryn',oneTimeProductNotification:{notificationType:1,purchaseToken:token,sku}})).toString('base64');
  return rtdnHandler(new Request('https://test.invalid/play-billing-rtdn',{method:'POST',headers:{authorization:'Bearer '+oidcToken,'content-type':'application/json'},body:JSON.stringify({message:{data,messageId}})}));
}
const rtdnOneTime=async(...args)=>(await rtdnOneTimeResponse(...args)).status;
const cosmeticSkus=[...ledgerProducts].filter(id=>id.startsWith('profile_cosmetic_'));
assert.equal(cosmeticSkus.length,10);
for(const sku of cosmeticSkus){
  const token='rtdn-'+sku,purchase=oneTime(token,sku),grantsBefore=cosmeticGrants.size;
  assert.equal(await rtdnOneTime(token,sku),204,sku+' notification accepted');
  assert.equal(purchases.get(token).p_acknowledgement_state,'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',sku+' acknowledged');
  assert.equal(cosmeticGrants.get(accountId+'|play:'+token)?.p_sku,sku,sku+' granted from the notification');
  assert.equal(await rtdnOneTime(token,sku),204);
  assert.equal((await call({action:'verify',purchase})).status,200,'The app may verify the same purchase afterwards');
  assert.equal(cosmeticGrants.size,grantsBefore+1,sku+' is granted once across notification and app');
}
const sakura='profile_cosmetic_sakura_luxe_set_v1';
oneTime('unlinked-set',sakura,'PURCHASED','e'.repeat(64));
const beforeUnlinkedLogs=runtimeLogs.length,beforeUnlinkedRecords=recordCalls;
const unlinkedResponse=await rtdnOneTimeResponse('unlinked-set',sakura);
assert.equal(unlinkedResponse.status,503,'A buyer without a linked account stays retryable');
assert.equal(unlinkedResponse.headers.get('retry-after'),'60');
assert.equal(recordCalls,beforeUnlinkedRecords);
assert.deepEqual(runtimeLogs.slice(beforeUnlinkedLogs),[{level:'warn',args:['[play-billing-rtdn] Owner not resolved for in-app purchase ('+sakura+')']}],'The warning names only the product, never the token or account');
const settledGrants=cosmeticGrants.size;
oneTime('pending-set',sakura,'PENDING');
assert.equal(await rtdnOneTime('pending-set',sakura),204);
assert.equal(cosmeticGrants.size,settledGrants,'Pending payment never grants a set');
oneTime('plain-vip','vip');
assert.equal(await rtdnOneTime('plain-vip','vip'),204);
assert.equal(cosmeticGrants.size,settledGrants,'Other products never reach the cosmetic grant');
oneTime('retry-set',sakura);
cosmeticGrantFailure='temporary database failure';
assert.equal(await rtdnOneTime('retry-set',sakura,'retry-message'),500,'A failed grant stays retryable');
assert.ok(!processedMessages.has('retry-message'));
cosmeticGrantFailure=null;
assert.equal(await rtdnOneTime('retry-set',sakura,'retry-message'),204);
assert.ok(cosmeticGrants.has(accountId+'|play:retry-set'),'The retry delivers an already acknowledged purchase');
oneTime('no-game-set',sakura);
cosmeticGrantFailure='game_not_loaded';
assert.equal(await rtdnOneTime('no-game-set',sakura,'no-game-message'),204,'An account without a game does not cause endless retries');
assert.ok(processedMessages.has('no-game-message')&&!cosmeticGrants.has(accountId+'|play:no-game-set'));
cosmeticGrantFailure=null;
assert.equal((await call({action:'status'})).status,200);
assert.ok(cosmeticGrants.has(accountId+'|play:no-game-set'),'The next account refresh delivers the deferred set');

console.log('PASS: cosmetic set delivery from notifications; real billing and RTDN handlers + Google parser, mocked transports: allowlisted auth diagnostics and static test acceptance, default/explicit RTDN audiences, server-origin validation, signed OIDC rejection and routing-header isolation, credential readiness, independent tiers, retired products, pending/acknowledgement, refunds/outages, 9 subscription states, authenticated Play Store re-subscription, ownership persistence after acknowledgement, conflicting owner rejection and unknown-owner retries');
