/** Unmounted review gateway. The host must supply its real verified session
 * resolver; never decode an unsigned JWT or trust an account ID in the body.
 * No route registration, deployment, or automatic runtime construction. */
import type {WorldBossRuntimeV110} from '../src/server/combat/v2/world-boss-runtime-v110';
export const WORLD_BOSS_GATEWAY_V131_LIVE=false as const;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIONS=new Set(['camp_screen','donate_points','premium_shop','buy_premium_set','contribution_rankings','overview','raid_screen','attack','pending_attack','resume_attack','reward_history','past_rewards','open_chest','sigil_shop','reward_delivery','buy','rankings','replay','gathering_collection','gathering_equip']);
const response=(status:number,body:unknown)=>({status,headers:{'Cache-Control':'no-store','Content-Type':'application/json'},body});
export function createWorldBossReviewGatewayV131(deps:{enabled:boolean;runtime:WorldBossRuntimeV110;
 verifyAccessToken:(token:string)=>Promise<{accountId:string}|null>}){
 if(deps.enabled!==true)throw Error('world_boss_gateway_disabled');
 return async(input:{method:string;authorization?:string;body:unknown})=>{
  if(input.method!=='POST')return response(405,{ok:false,code:'method_not_allowed'});
  const token=/^Bearer ([^\s]{1,8192})$/.exec(input.authorization??'')?.[1];
  if(!token)return response(401,{ok:false,code:'authentication_required'});
  const session=await deps.verifyAccessToken(token);
  if(!session||!UUID.test(session.accountId))return response(401,{ok:false,code:'authentication_required'});
  const body=input.body;
  if(!body||typeof body!=='object'||Array.isArray(body))return response(400,{ok:false,code:'invalid_request'});
  const cmd=body as Record<string,unknown>;
  if(typeof cmd.action!=='string'||!ACTIONS.has(cmd.action)||'accountId' in cmd||'account_id' in cmd||'principal' in cmd)
   return response(400,{ok:false,code:'invalid_request'});
  const result=await deps.runtime.handle({accountId:session.accountId},cmd);
  // Known rule errors are not transport failures. No storage errors or
  // internal secrets are serialized by this gateway; host handles faults.
  return response(200,{...result,accountId:session.accountId});
 };
}
