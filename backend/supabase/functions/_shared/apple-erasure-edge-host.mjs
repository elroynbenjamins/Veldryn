// Server-only host. No provider or DB access unless explicitly enabled in the
// exact approved project and restricted to a deliberately disposable account.
import {createStagingAppleErasureCaptureHandler} from './apple-erasure-capture-http.mjs';
import {appleErasureScopeEnabled} from './apple-erasure-scope.mjs';
const CLIENT='com.elroybenjamins.veldryn';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLE={capture:'veldryn_apple_erasure_capture',approval:'veldryn_apple_erasure_approval'};
const unavailable=()=>Response.json({status:'unavailable'},{status:404,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const roleMatches=(value,role,project)=>value===role||value===role+'.'+project;
function validConnection(value,role,project){
 try{
  const u=new URL(value),user=decodeURIComponent(u.username);
  return ['postgres:','postgresql:'].includes(u.protocol)&&roleMatches(user,role,project)&&!!u.password&&u.pathname==='/postgres'&&
   (u.hostname==='db.'+project+'.supabase.co'||(u.hostname.endsWith('.pooler.supabase.com')&&user===role+'.'+project));
 }catch{return false;}
}
function readScope(env){
 const supabaseUrl=env('SUPABASE_URL'),qaAccountId=env('VELDRYN_APPLE_ERASURE_QA_ACCOUNT_ID');
 const config={supabaseUrl,qaAccountId,clientId:CLIENT,enabled:env('VELDRYN_APPLE_ERASURE_ENABLED')==='true',
  productionPilot:env('VELDRYN_APPLE_ERASURE_PRODUCTION_PILOT')==='true'};
 return appleErasureScopeEnabled(config)&&UUID.test(qaAccountId??'')?config:null;
}
export function readAppleErasureHostConfig(env){
 const scope=readScope(env);if(!scope)return null;
 const accountId=scope.qaAccountId,project=new URL(scope.supabaseUrl).hostname.split('.')[0];
 const captureUrl=env('VELDRYN_APPLE_ERASURE_CAPTURE_DB_URL'),approvalUrl=env('VELDRYN_APPLE_ERASURE_APPROVAL_DB_URL');
 const teamId=env('VELDRYN_APPLE_SIGNIN_TEAM_ID'),keyId=env('VELDRYN_APPLE_SIGNIN_KEY_ID'),privateKey=env('VELDRYN_APPLE_SIGNIN_PRIVATE_KEY');
 const keyName=env('VELDRYN_APPLE_ERASURE_VAULT_KEY_ID'),keyHex=env('VELDRYN_APPLE_ERASURE_VAULT_KEY_HEX'),anonKey=env('SUPABASE_ANON_KEY');
 if(!UUID.test(accountId??'')||!validConnection(captureUrl,ROLE.capture,project)||!validConnection(approvalUrl,ROLE.approval,project)||
  !/^[A-Z0-9]{10}$/.test(teamId??'')||! /^[A-Z0-9]{10}$/.test(keyId??'')||
  typeof privateKey!=='string'||!/^-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----\s*$/.test(privateKey)||
  !/^[A-Za-z0-9_-]{1,64}$/.test(keyName??'')||!/^[a-fA-F0-9]{64}$/.test(keyHex??'')||!anonKey)return null;
 return {config:{...scope,teamId,keyId,privateKey},accountId:accountId.toLowerCase(),captureUrl,approvalUrl,keyName,keyHex,anonKey};
}
// Check the actual role, not just the URI. No administrator/service role fallback.
async function scopedPool(pool,role){
 const {rows}=await pool.query('select current_user::text as role, session_user::text as session_role, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb from pg_roles where rolname=current_user',[]);
 const r=rows?.length===1?rows[0]:null;
 if(r?.role!==role||r?.session_role!==role||r.rolsuper!==false||r.rolbypassrls!==false||r.rolcreaterole!==false||r.rolcreatedb!==false)throw Error('APPLE_ERASURE_ROLE_UNAVAILABLE');
 return pool;
}
export function createAppleErasureEdgeHost({env,openPool,createAuth,fetcher=fetch}){
 let cached,cachedScope;
 return async request=>{
  // Do not open a database connection, read keys or initialize Auth when held.
  const scope=readScope(env);if(!scope)return unavailable();
  const scopeKey=scope.supabaseUrl+':'+scope.qaAccountId.toLowerCase();
  if(cached&&cachedScope!==scopeKey)return unavailable();
  try{
   if(!cached){
    const settings=readAppleErasureHostConfig(env);if(!settings)return unavailable();
    const start=(async()=>{
     const pools=[];
     try{
     // Verify the dedicated signing key parses before connecting to either DB.
     const pem=settings.config.privateKey.replace('-----BEGIN PRIVATE KEY-----','').replace('-----END PRIVATE KEY-----','').replace(/\s/g,'');
     await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
     const capturePool=openPool(settings.captureUrl);pools.push(capturePool);
     const approvalConnection=openPool(settings.approvalUrl);pools.push(approvalConnection);
     const [pool,approvalPool]=await Promise.all([scopedPool(capturePool,ROLE.capture),scopedPool(approvalConnection,ROLE.approval)]);
     const key=await crypto.subtle.importKey('raw',Uint8Array.from(settings.keyHex.match(/../g),v=>parseInt(v,16)),{name:'AES-GCM'},false,['encrypt','decrypt']);
     const auth=createAuth(settings.config.supabaseUrl,settings.anonKey);
     // Restrict all verified sessions to the explicit QA account, including
     // approval routes. The real handler independently verifies JWT/user/DB.
     const gatedAuth={getClaims:async token=>{
      const result=await auth.getClaims(token);
      return result?.data?.claims?.sub?.toLowerCase()===settings.accountId?result:{data:null,error:new Error('denied')};
     },getUser:token=>auth.getUser(token)};
     return createStagingAppleErasureCaptureHandler({config:settings.config,auth:gatedAuth,pool,approvalPool,
      resolveEncryptionKey:async()=>({keyId:settings.keyName,key}),fetcher});
     }catch(error){await Promise.allSettled(pools.map(p=>Promise.resolve().then(()=>p.close?.())));throw error;}
    })();
    cached=start;cachedScope=scopeKey;
    try{await start;}catch{if(cached===start)cached=undefined;return unavailable();}
   }
   const handler=await cached;
   const current=readScope(env);
   if(!current||current.supabaseUrl+':'+current.qaAccountId.toLowerCase()!==cachedScope)return unavailable();
   return await handler(request);
  }catch{return unavailable();}
 };
}
