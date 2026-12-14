// Server-only, deliberately not wired to an HTTP endpoint or deletion job.
const APPLE_ORIGIN='https://appleid.apple.com';
export const APPLE_NATIVE_CLIENT_ID='com.elroybenjamins.veldryn';
import {APPLE_ERASURE_STAGING_URL,appleErasureScopeEnabled} from './apple-erasure-scope.mjs';
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const MAX_TOKEN=16384;
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
function decode(part){
 if(typeof part!=='string'||!part||part.length>MAX_TOKEN||!/^[A-Za-z0-9_-]+$/.test(part)||part.length%4===1)throw new AppleGrantError('invalid_identity');
 const raw=atob(part.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-part.length%4)%4));
 return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
function jsonPart(value){return b64url(encoder.encode(JSON.stringify(value)));}
function nonempty(value,max=MAX_TOKEN){return typeof value==='string'&&value.length>0&&value.length<=max&&!/[\x00-\x20\x7f]/.test(value);}
function object(value){return value&&typeof value==='object'&&!Array.isArray(value);}
export class AppleGrantError extends Error{
 constructor(code){super(code);this.name='AppleGrantError';this.code=code;}
}
function requireScope(config){
 if(!appleErasureScopeEnabled(config))throw new AppleGrantError('disabled');
}
function requireConfig(config){
 requireScope(config);
 if(!/^[A-Z0-9]{10}$/.test(config.teamId??'')||!/^[A-Z0-9]{10}$/.test(config.keyId??'')||typeof config.privateKey!=='string')throw new AppleGrantError('configuration');
}
function jwtParts(jwt){
 try{
  if(!nonempty(jwt,MAX_TOKEN))throw Error();
  const parts=jwt.split('.');if(parts.length!==3)throw Error();
  const header=JSON.parse(decoder.decode(decode(parts[0]))),claims=JSON.parse(decoder.decode(decode(parts[1])));
  if(!object(header)||!object(claims)||header.alg!=='RS256'||!nonempty(header.kid,128)||header.crit!==undefined)throw Error();
  return {header,claims,signed:encoder.encode(parts[0]+'.'+parts[1]),signature:decode(parts[2])};
 }catch{throw new AppleGrantError('invalid_identity');}
}
async function request(fetcher,path,params){
 try{
  return await fetcher(APPLE_ORIGIN+path,{method:params?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(10000),...(params?{headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params)}:{})});
 }catch{throw new AppleGrantError('provider_unavailable');}
}
async function responseJson(response){
 try{
  const reader=response.body?.getReader();
  if(!reader)throw Error();
  const maxBytes=65536;
  let bytes=0,raw='';
  const bodyDecoder=new TextDecoder('utf-8',{fatal:true});
  try{
   for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    bytes+=value.byteLength;
    if(bytes>maxBytes){void reader.cancel().catch(()=>{});throw Error();}
    raw+=bodyDecoder.decode(value,{stream:true});
   }
   raw+=bodyDecoder.decode();
  }finally{reader.releaseLock();}
  const data=JSON.parse(raw);if(!object(data))throw Error();return data;
 }catch{throw new AppleGrantError('provider_response');}
}
async function checkedResponse(response){
 if(response.ok)return;
 if(response.status===429||response.status>=500)throw new AppleGrantError('provider_unavailable');
 let data;
 try{data=await responseJson(response);}catch{throw new AppleGrantError('provider_response');}
 if(data.error==='invalid_grant')throw new AppleGrantError('fresh_authorization_required');
 if(data.error==='invalid_client'||data.error==='unauthorized_client')throw new AppleGrantError('configuration');
 throw new AppleGrantError('provider_rejected');
}
async function appleKeys(fetcher){
 const response=await request(fetcher,'/auth/keys');
 await checkedResponse(response);
 const data=await responseJson(response);
 if(!Array.isArray(data.keys)||data.keys.length>32)throw new AppleGrantError('provider_response');
 return data.keys;
}
async function verifyIdentity(jwt,keys,expectedSubject,nonceDigest,now,requireNonce){
 const {header,claims,signed,signature}=jwtParts(jwt);
 const matches=keys.filter(k=>object(k)&&k.kid===header.kid&&k.kty==='RSA'&&(k.use===undefined||k.use==='sig')&&(k.alg===undefined||k.alg==='RS256'));
 if(matches.length!==1)throw new AppleGrantError('invalid_identity');
 let valid=false;
 try{
  const key=await crypto.subtle.importKey('jwk',matches[0],{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  valid=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,signature,signed);
 }catch{throw new AppleGrantError('invalid_identity');}
 if(!valid||claims.iss!==APPLE_ORIGIN||claims.aud!==APPLE_NATIVE_CLIENT_ID||claims.sub!==expectedSubject||
 !Number.isSafeInteger(claims.exp)||claims.exp<=now||!Number.isSafeInteger(claims.iat)||claims.iat>now+60||claims.iat<now-300||
 (claims.nbf!==undefined&&(!Number.isSafeInteger(claims.nbf)||claims.nbf>now+60))||
 ((requireNonce||claims.nonce!==undefined)&&claims.nonce!==nonceDigest))throw new AppleGrantError('invalid_identity');
}
/** Fresh reauthentication only. Does not exchange a code or revoke a token.
 * The trusted caller must consume a server-owned, request-bound nonce first.
 */
export async function verifyAppleErasureApproval(config,input,fetcher=fetch){
 requireScope(config);
 const {expectedSubject,rawNonce,identityToken}=input??{};
 if(!nonempty(expectedSubject,512)||typeof rawNonce!=='string'||!/^[a-f0-9]{64}$/.test(rawNonce)||!nonempty(identityToken))throw new AppleGrantError('invalid_identity');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(rawNonce))),b=>b.toString(16).padStart(2,'0')).join('');
 const keys=await appleKeys(fetcher);
 await verifyIdentity(identityToken,keys,expectedSubject,digest,Math.floor(Date.now()/1000),true);
 return {verified:true};
}
async function clientSecret(config,now){
 requireConfig(config);
 try{
  const pem=config.privateKey.trim();
  if(!/^-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----$/.test(pem))throw Error();
  const raw=atob(pem.replace('-----BEGIN PRIVATE KEY-----','').replace('-----END PRIVATE KEY-----','').replace(/\s/g,''));
  const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(raw,c=>c.charCodeAt(0)),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const unsigned=jsonPart({alg:'ES256',kid:config.keyId,typ:'JWT'})+'.'+jsonPart({iss:config.teamId,iat:now,exp:now+300,aud:APPLE_ORIGIN,sub:APPLE_NATIVE_CLIENT_ID});
  const signature=new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,encoder.encode(unsigned)));
  if(signature.length!==64)throw Error();
  return unsigned+'.'+b64url(signature);
 }catch{throw new AppleGrantError('configuration');}
}
/**
 * PRECONDITIONS: caller has checked live Supabase session, fresh deletion intent,
 * server-owned Apple subject, single-use server nonce and exact account UUID.
 * Never use user_metadata or a request-supplied subject as ownership authority.
 * Do not call until an idempotent deletion job and encrypted credential storage
 * exist. This function returns sensitive grant material to the server only.
 */
export async function exchangeAppleDeletionGrant(config,input,fetcher=fetch){
 requireConfig(config);
 const {expectedSubject,rawNonce,identityToken,authorizationCode}=input??{};
 if(!nonempty(expectedSubject,512)||typeof rawNonce!=='string'||!/^[a-f0-9]{64}$/.test(rawNonce)||!nonempty(authorizationCode,4096)||!nonempty(identityToken))throw new AppleGrantError('invalid_identity');
 const now=Math.floor(Date.now()/1000);
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(rawNonce))),b=>b.toString(16).padStart(2,'0')).join('');
 const keys=await appleKeys(fetcher);
 await verifyIdentity(identityToken,keys,expectedSubject,digest,now,true);
 const secret=await clientSecret(config,now);
 const response=await request(fetcher,'/auth/token',{client_id:APPLE_NATIVE_CLIENT_ID,client_secret:secret,code:authorizationCode,grant_type:'authorization_code'});
 await checkedResponse(response);
 const data=await responseJson(response);
 // Verify the identity returned from the code exchange independently, before
 // storing or using any Apple token. A mismatched code cannot revoke a third party.
 await verifyIdentity(data.id_token,keys,expectedSubject,digest,now,false);
 if(nonempty(data.refresh_token))return {subject:expectedSubject,token:data.refresh_token,tokenType:'refresh_token'};
 if(nonempty(data.access_token))return {subject:expectedSubject,token:data.access_token,tokenType:'access_token'};
 throw new AppleGrantError('provider_response');
}
/**
 * PRECONDITIONS: grant loaded from encrypted, server-owned deletion job state;
 * subject already verified by exchangeAppleDeletionGrant. Never accept a raw
 * grant from a client. A 200 only acknowledges Apple revocation, not erasure.
 * Keep job state until this succeeds or the reviewed manual fallback is used.
 */
export async function revokeAppleDeletionGrant(config,expectedSubject,grant,fetcher=fetch){
 // Production worker activation remains separately held pending proof review.
 if(config?.supabaseUrl!==APPLE_ERASURE_STAGING_URL)throw new AppleGrantError('disabled');
 requireConfig(config);
 if(!nonempty(expectedSubject,512)||grant?.subject!==expectedSubject||!nonempty(grant.token)||!['refresh_token','access_token'].includes(grant.tokenType))throw new AppleGrantError('invalid_identity');
 const secret=await clientSecret(config,Math.floor(Date.now()/1000));
 const response=await request(fetcher,'/auth/revoke',{client_id:APPLE_NATIVE_CLIENT_ID,client_secret:secret,token:grant.token,token_type_hint:grant.tokenType});
 await checkedResponse(response);
 if(response.status!==200)throw new AppleGrantError('provider_response');
 return {revocationAcknowledged:true};
}
