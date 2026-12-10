/** Transport boundary for the combined loadout API. No default endpoint and no
 * public enable switch: the host must supply an approved authenticated route.
 * An uncertain response must never clear the repository's durable request. */
import type {LoadoutCommandV2,LoadoutReplyV2,LoadoutTransportV2} from './choice-loadout-repository-v2';
type Session={accountId:string;accessToken:string};
type HttpReply={status:number;ok:boolean;json():Promise<unknown>};
type Deps={accountId:string;characterId:string;policyVersion:string;session:()=>Promise<Session|null>;post:(body:unknown,token:string)=>Promise<HttpReply>};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const uncertain=():LoadoutReplyV2=>({ok:false,error:'loadout_unavailable',definitive:false});
export function createChoiceLoadoutTransportV2(deps:Deps):LoadoutTransportV2{
 async function request(body:{characterId:string;policyVersion:string}):Promise<LoadoutReplyV2>{
  if(body.characterId!==deps.characterId||body.policyVersion!==deps.policyVersion)throw Error('loadout_transport_scope');
  const session=await deps.session();
  if(!session||session.accountId!==deps.accountId||!session.accessToken)throw Error('loadout_transport_session');
  const res=await deps.post(body,session.accessToken);
  const payload=await res.json();
  // Do not display or acknowledge a response after the account has switched.
  const current=await deps.session();
  if(!current||current.accountId!==deps.accountId)throw Error('loadout_transport_session');
  if(!record(payload))return uncertain();
  if(res.ok&&res.status===200&&payload.ok===true&&record(payload.view)&&
   (payload.receiptRevision===null||Number.isSafeInteger(payload.receiptRevision)))return payload as LoadoutReplyV2;
  if(!res.ok&&payload.ok===false&&typeof payload.error==='string'&&typeof payload.definitive==='boolean'){
   // Auth, routing, throttling and uncertain server failures never settle a command.
   return {ok:false,error:payload.error,definitive:payload.definitive===true&&(res.status===400||res.status===409)};
  }
  return uncertain();
 }
 return {read:(characterId,policyVersion)=>request({characterId,policyVersion}),send:(command:LoadoutCommandV2)=>request(command)};
}
