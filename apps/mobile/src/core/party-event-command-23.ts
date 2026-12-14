/** Private 2.3 interaction contract. No public RPC or direct database writes.
 * The server derives account/party/character identity from trusted enrollment.
 * The client sends only week, stage, request key and the desired selection.
 */
export type PartyStage23=1|2|3;
type Base={readonly weekStartMs:number;readonly stage:PartyStage23;readonly requestId:string};
export type PartyEventCommand23=Base&(
 |{readonly kind:'donate';readonly itemId:string;readonly orderKind:'required'|'optional';readonly quantity:number}
 |{readonly kind:'vote';readonly choice:string}
 |{readonly kind:'resolve_vote'}
 |{readonly kind:'advance'}
 |{readonly kind:'save_loadout';readonly loadoutId:string;readonly revision:number}
);
export const PARTY_COMMAND_23_VERSION='party-event-command-23-review' as const;
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const positive=(x:unknown,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0&&x<=max;
export function parsePartyEventCommand23(raw:unknown):PartyEventCommand23|null{
 if(!record(raw)||!positive(raw.weekStartMs,9_999_999_999_999)||raw.weekStartMs<1_000_000_000_000||
  raw.weekStartMs%86400000!==0||new Date(raw.weekStartMs).getUTCDay()!==1||
  (raw.stage!==1&&raw.stage!==2&&raw.stage!==3)||
  typeof raw.requestId!=='string'||!/^[-a-zA-Z0-9_]{16,80}$/.test(raw.requestId))return null;
 const base:Base={weekStartMs:raw.weekStartMs,stage:raw.stage,requestId:raw.requestId};
 const keys=['weekStartMs','stage','requestId','kind'];
 const exact=(extra:string[])=>Object.keys(raw).length===keys.length+extra.length&&
  Object.keys(raw).every(k=>keys.includes(k)||extra.includes(k));
 switch(raw.kind){
  case 'donate':
   return exact(['itemId','orderKind','quantity'])&&typeof raw.itemId==='string'&&/^[A-Z0-9_]{3,100}$/.test(raw.itemId)&&
    (raw.orderKind==='required'||raw.orderKind==='optional')&&positive(raw.quantity,10000)?
    {...base,kind:'donate',itemId:raw.itemId,orderKind:raw.orderKind,quantity:raw.quantity}:null;
  case 'vote':
   return exact(['choice'])&&raw.stage!==1&&typeof raw.choice==='string'&&/^[a-z_]{3,80}$/.test(raw.choice)?
    {...base,kind:'vote',choice:raw.choice}:null;
  case 'resolve_vote':return exact([])&&raw.stage!==1?{...base,kind:'resolve_vote'}:null;
  case 'advance':return exact([])&&raw.stage!==3?{...base,kind:'advance'}:null;
  case 'save_loadout':
   return exact(['loadoutId','revision'])&&typeof raw.loadoutId==='string'&&/^[-a-zA-Z0-9_:]{1,128}$/.test(raw.loadoutId)&&positive(raw.revision,Number.MAX_SAFE_INTEGER)?
    {...base,kind:'save_loadout',loadoutId:raw.loadoutId,revision:raw.revision}:null;
  default:return null;
 }
}
export const PARTY_ROUTE_CHOICES23={
 caravan:{2:['safe_pass','fast_pass'],3:['brace_wagons','disrupt_raiders']},
 hunt:{2:['clear_trail','shadow_trail'],3:['hold_ground','hunt_alpha']},
 wards:{2:['ground_spires','charge_sigils'],3:['protect_wards','overload_wards']},
 reliquary:{2:['quiet_passage','deep_passage'],3:['preserve_seals','break_seals']},
} as const;
export type PartyCommandResult23={
 readonly schema:typeof PARTY_COMMAND_23_VERSION;
 readonly requestId:string;
 readonly accepted:true;
 readonly statusRaw:unknown;
 readonly reviewOnly:true;
};
