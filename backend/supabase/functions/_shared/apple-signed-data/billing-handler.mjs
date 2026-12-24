// GENERATED COPY of backend/apple-signed-data/billing-handler.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Unmounted authenticated server handler contract. Hosting, JWT verification,
// live-session lookup, provider secrets and committed database adapters required.
import {settleApplePurchase} from './purchase-settlement.mjs';
import {appleDeploymentKnown} from '../apple-deployment.mjs';
import {isAppleSupporterProduct} from '../apple-commerce-policy.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const validOwner=o=>o&&uuid.test(o.accountId??'')&&uuid.test(o.sessionId??'')&&uuid.test(o.expectedAppAccountToken??'')&&o.live===true&&o.writeFenced===false&&o.recoverable===true;
const same=(a,b)=>validOwner(b)&&['accountId','sessionId','expectedAppAccountToken'].every(k=>a[k]===b[k]);
const response=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function handleAppleBilling(request,deps){
 if(deps.config?.enabled!==true||!appleDeploymentKnown(deps.config.supabaseUrl))return response(503,{error:'APPLE_BILLING_DISABLED'});
 if(request.method!=='POST')return response(405,{error:'METHOD_NOT_ALLOWED'});
 const authorization=request.headers.get('authorization')??'';
 if(!/^Bearer [A-Za-z0-9_.-]{1,16384}$/.test(authorization))return response(401,{error:'APPLE_SESSION_REQUIRED'});
 const credential=authorization.slice(7);
 try{
  const owner=await deps.sessions.resolve(credential);
  if(!validOwner(owner))return response(401,{error:'APPLE_SESSION_REQUIRED'});
  // Host enforces a streaming request size limit before invoking this handler.
  const text=await request.text();if(text.length>70000)return response(413,{error:'INVALID_INPUT'});
  let body;try{body=JSON.parse(text)}catch{return response(400,{error:'INVALID_INPUT'})}
  if(!body||typeof body!=='object'||Array.isArray(body))return response(400,{error:'INVALID_INPUT'});
  const keys=Object.keys(body);
  if(body.action==='context'&&keys.every(k=>['action','productId'].includes(k))&&(body.productId===undefined||['vip','vipplus','Supporter','SupporterQuarterly','SupporterSemiAnnual'].includes(body.productId))){
   const context=await deps.readContext(owner,body.productId);
   if(!same(owner,await deps.sessions.resolve(credential)))return response(409,{error:'ACCOUNT_CHANGED'});
   if(!context||['vip','vipPlus','supporter','checkoutAvailable','restoreAvailable'].some(k=>typeof context[k]!=='boolean'))return response(503,{error:'APPLE_CONTEXT_UNAVAILABLE'});
   const supporterAvailable=deps.config.supporterConfirmed===true&&context.supporterAvailable===true;
   return response(200,{accountId:owner.accountId,sessionId:owner.sessionId,appAccountToken:owner.expectedAppAccountToken,
    vip:context.vip,vipPlus:context.vipPlus,supporter:context.supporter,supporterAvailable,
    checkoutAvailable:context.checkoutAvailable&&(!isAppleSupporterProduct(body.productId)||supporterAvailable),restoreAvailable:context.restoreAvailable});
  }
  if(body.action==='settle'&&keys.length===2&&keys.includes('signedTransaction')&&typeof body.signedTransaction==='string'){
   // Prevent identity change between handler entry and every coordinator read.
   const scoped={...deps,sessions:{resolve:async c=>{const current=await deps.sessions.resolve(c);if(!same(owner,current))throw Error('account_changed');return current}}};
   const receipt=await settleApplePurchase(body.signedTransaction,credential,scoped);
   return response(200,receipt);
  }
  return response(400,{error:'INVALID_INPUT'});
 }catch(e){return response(e?.message==='account_changed'?409:503,{error:e?.message==='account_changed'?'ACCOUNT_CHANGED':'APPLE_SETTLEMENT_UNAVAILABLE'})}
}
