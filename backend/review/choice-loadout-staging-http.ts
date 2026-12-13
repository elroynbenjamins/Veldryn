/** Environment-bound choice persistence entry. Combat consumes only confirmed
 * server-owned selections through its existing authority path. Restrict to
 * authenticated accounts and the exact project; never use caller-supplied identity. */
import {handlePrivateChoiceLoadoutV2} from '../src/server/combat/v2/choice-loadout-api-review';
import {transactionalChoiceLoadoutsV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import type {CombatV2SqlPool} from '../src/server/combat/v2/solo-reward-transactional-store';
import {createCanonicalChoiceContextResolverV2} from './choice-loadout-canonical-context';
import {resolveCanonicalFirstChoiceV2} from './choice-loadout-initializer';
import {readStagingChoiceActivityV2,readProductionChoiceActivityV2} from './choice-loadout-activity-sql';
export const STAGING_CHOICE_PROJECT_URL='https://iqfmmpvwanvvmxcftfxw.supabase.co';
export const PRODUCTION_CHOICE_PROJECT_URL='https://nyjwigipamnvpdvpauuv.supabase.co';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const reply=(status:number,error:string,definitive=false)=>new Response(JSON.stringify({ok:false,error,definitive}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
type Dependencies={projectUrl:string;anonKey:string;enabled:()=>boolean;allowlistedAccounts:readonly string[];allowAllAccounts?:boolean;pool:CombatV2SqlPool;fetchUser:typeof fetch};
const MAX_BODY_BYTES=16384;
/** Both build slots, but only once the character's own row exists.
 *
 * The first resolve for a character must report a single slot 0, because that
 * is what lets the initializer create the opening build and, in production,
 * inherit the live combat gear into it. Open both from the start and a brand
 * new character fails default_slot_policy and cannot be set up at all.
 *
 * After that row exists the inheritance has already happened and is refused
 * anyway, so slot 1 costs nothing and the account gains its second build. The
 * single-slot pilot also stopped forcing the saved build to be the active one;
 * with two slots the client says which is active through the activate action,
 * which the request validator, the build planner and its gear and extras guards
 * all already accept.
 *
 * This reads the table rather than entitlements on purpose: the slot is not
 * sold, and an account whose commerce row cannot be resolved still fails
 * closed earlier, in readCanonicalChoiceCommerceV2. */
async function resolveApprovedCombatSlotsV2(tx:{query:<T>(sql:string,params:readonly unknown[])=>Promise<{rows:readonly T[]}>},
 evidence:{accountId:string;characterId:string}):Promise<readonly (0|1)[]>{
 const result=await tx.query<{present:boolean}>(
  'select true as present from private.combat_v2_choice_loadouts_review_v1 where character_id=$1::uuid and account_id=$2::uuid',
  [evidence.characterId,evidence.accountId]);
 if(result.rows.length>1)throw Error('choice_slot_rows');
 return result.rows.length===1?[0,1]:[0];
}
async function boundedBody(req:Request){
 const declared=req.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX_BODY_BYTES))throw Error('too_large');
 const reader=req.body?.getReader();
 if(!reader)throw Error('invalid_json');
 let length=0;const chunks:Uint8Array[]=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>MAX_BODY_BYTES){await reader.cancel();throw Error('too_large');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
function createSaveOnlyChoiceHttpV2(deps:Dependencies,expectedProject:string){
 const accounts=new Set(deps.allowlistedAccounts);
 const configured=deps.projectUrl===expectedProject&&!!deps.anonKey&&(deps.allowAllAccounts===true||(accounts.size>0&&[...accounts].every(x=>uuid.test(x))));
 const enabled=()=>configured&&deps.enabled()===true;
 const store=transactionalChoiceLoadoutsV2({pool:deps.pool,
  resolveContext:createCanonicalChoiceContextResolverV2({
   // Both builds, once the character is set up. Existing activity presets are
   // still not mutated, and no slot is sold.
   resolveCombatSlots:resolveApprovedCombatSlotsV2,
   inheritSingleSlotEquipment:expectedProject===PRODUCTION_CHOICE_PROJECT_URL,
   readActivity:expectedProject===PRODUCTION_CHOICE_PROJECT_URL?readProductionChoiceActivityV2:readStagingChoiceActivityV2,
  }),resolveInitial:resolveCanonicalFirstChoiceV2});
 return async(req:Request)=>{
  if(!enabled())return reply(404,'feature_disabled');
  if(req.method!=='POST')return reply(405,'method_not_allowed');
  if(new URL(req.url).search)return reply(400,'invalid_route',true);
  const authorization=req.headers.get('authorization')??undefined;
  if(!authorization||authorization.length>8192||!/^Bearer [^\s]+$/.test(authorization))return reply(401,'auth_required');
  let session:{accountId:string}|null=null;
  try{
   const user=await deps.fetchUser(expectedProject+'/auth/v1/user',{headers:{Authorization:authorization,apikey:deps.anonKey},signal:AbortSignal.timeout(8000)});
   if(!user.ok)return reply(user.status===401||user.status===403?401:503,user.status===401||user.status===403?'auth_required':'loadout_unavailable');
   const identity:unknown=await user.json();
   if(!identity||typeof identity!=='object'||!('id' in identity)||typeof identity.id!=='string'||!uuid.test(identity.id))return reply(401,'auth_required');
   if(!deps.allowAllAccounts&&!accounts.has(identity.id))return reply(404,'feature_disabled');
   session={accountId:identity.id};
  }catch{return reply(503,'loadout_unavailable');}
  if(!enabled())return reply(404,'feature_disabled');
  if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply(415,'invalid_content_type');
  let body:unknown;
  try{body=await boundedBody(req);}catch(e){return reply(e instanceof Error&&e.message==='too_large'?413:400,e instanceof Error&&e.message==='too_large'?'request_too_large':'invalid_json',true);}
  // Production saves activate the sole combat preset atomically. Accept the
  // explicit activate action as well for older clients and previously saved
  // inactive builds. Equipment and extras remain owned by existing gameplay.
  const allowedActions=['create','tree','tree_route','skills','activate'];
  if(body&&typeof body==='object'&&'request' in body&&body.request&&typeof body.request==='object'&&'action' in body.request&&
     !allowedActions.includes(String(body.request.action)))return reply(409,'staging_action_disabled',true);
  const result=await handlePrivateChoiceLoadoutV2({store,enabled,policyVersion:CONSTELLATION_POLICY_VERSION_V2,authenticate:async token=>token===authorization.slice(7)?session:null,eligible:async id=>deps.allowAllAccounts===true||accounts.has(id)},authorization,body);
  return new Response(JSON.stringify(result.body),{status:result.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 };
}

/** Staging and production have independent deployment flags and account allowlists. */
export function createStagingChoiceHttpV2(deps:Dependencies){return createSaveOnlyChoiceHttpV2(deps,STAGING_CHOICE_PROJECT_URL);}
export function createProductionChoiceHttpV2(deps:Dependencies){return createSaveOnlyChoiceHttpV2(deps,PRODUCTION_CHOICE_PROJECT_URL);}
