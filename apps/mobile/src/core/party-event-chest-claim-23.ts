import {isPartyGearTierOffered23} from '../../../../backend/src/server/party/weekly-party-gear-tier-policy-23';
/** Narrow private UI contract. Never accepts account, source key, RNG,
 * item tier, reward amount or entitlement proof from a client command. */
export const PARTY_CHEST_VIEW_23='party-event-chest-view-23-review' as const;
export const PARTY_CHEST_OPEN_23='party-event-chest-open-23-review-v2' as const;
export const PARTY_CHEST_KINDS_23=['participation','preparation','finale'] as const;
export type PartyChestKind23=typeof PARTY_CHEST_KINDS_23[number];
export type PartyChestRequest23={kind:'read';weekStartMs:number}|{kind:'open';weekStartMs:number;chestKind:PartyChestKind23}|{kind:'history';beforeWeekStartMs:number|null};
export const PARTY_CHEST_GUIDE_23=[
 {kind:'participation',title:'Adventure Chest',hint:'Earn at least 15 recurring activity Event Points.',sigils:8,gold:200,dust:2,essence:4,odds:[12,14,16]},
 {kind:'preparation',title:'Preparation Chest',hint:'Meet the activity requirement, donate and complete the optional preparation goal.',sigils:10,gold:300,dust:3,essence:5,odds:[16,18,20]},
 {kind:'finale',title:'Victory Chest',hint:'Meet the activity requirement and win the verified finale.',sigils:16,gold:500,dust:5,essence:8,odds:[24,27,29]},
] as const;
export const PARTY_CHEST_FAMILIES_23={
 broken_caravan:['PE_WAYFARERS_PACT','PE_SMUGGLERS_GUILE'],
 nightfall_hunt:['PE_MOONFANG_PURSUIT','PE_PREDATORS_MARK'],
 broken_wards:['PE_RUNEBOUND_VIGIL','PE_WARDENS_SEAL'],
 lost_reliquary:['PE_ECHOHEART_VESTMENT','PE_CURATORS_OATH'],
} as const;
type Family=keyof typeof PARTY_CHEST_FAMILIES_23;
type Difficulty='standard'|'veteran'|'heroic';
type State='locked'|'awaiting_entitlement'|'earned'|'future_tier'|'claimed';
export interface PartyChestView23{
 readonly schema:typeof PARTY_CHEST_VIEW_23;readonly accountId:string;readonly weekStartMs:number;
 readonly family:Family;readonly difficulty:Difficulty;readonly gearTier:number;readonly serverTimeMs:number;
 readonly sigilsBalance:number;
 readonly chests:readonly {kind:PartyChestKind23;state:State;route:'v61'|'v70'|null}[];
 readonly reviewOnly:true;
}
export interface PartyChestOpened23{
 readonly schema:typeof PARTY_CHEST_OPEN_23;readonly accountId:string;readonly weekStartMs:number;
 readonly chestKind:PartyChestKind23;readonly family:Family;readonly gearTier:number;readonly gearPieceId:string|null;
 readonly replayed:boolean;readonly reviewOnly:true;readonly committed:true;
}
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const whole=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
export function isPartyChestWeek23(v:unknown):v is number{
 return whole(v,1_000_000_000_000,9_999_999_999_999)&&v%86400000===0&&new Date(v).getUTCDay()===1;
}
const kind=(v:unknown):v is PartyChestKind23=>PARTY_CHEST_KINDS_23.some(k=>k===v);
const family=(v:unknown):v is Family=>typeof v==='string'&&Object.prototype.hasOwnProperty.call(PARTY_CHEST_FAMILIES_23,v);
export function parsePartyChestRequest23(v:unknown):PartyChestRequest23|null{
 if(!record(v))return null;
 const keys=Object.keys(v);
 if(v.kind==='history')return keys.length===2&&(v.beforeWeekStartMs===null||isPartyChestWeek23(v.beforeWeekStartMs))?
  {kind:'history',beforeWeekStartMs:v.beforeWeekStartMs}:null;
 if(!isPartyChestWeek23(v.weekStartMs))return null;
 if(v.kind==='read'&&keys.length===2)return {kind:'read',weekStartMs:v.weekStartMs};
 if(v.kind==='open'&&keys.length===3&&kind(v.chestKind))return {kind:'open',weekStartMs:v.weekStartMs,chestKind:v.chestKind};
 return null;
}
export function decodePartyChestView23(v:unknown,accountId:string,week:number,now:number):PartyChestView23|null{
 if(!record(v)||v.schema!==PARTY_CHEST_VIEW_23||!uuid(accountId)||v.accountId!==accountId||
  !isPartyChestWeek23(week)||v.weekStartMs!==week||v.reviewOnly!==true||
  !family(v.family)||(v.difficulty!=='standard'&&v.difficulty!=='veteran'&&v.difficulty!=='heroic')||
  !whole(v.gearTier,1,9)||(v.gearTier<=5&&!isPartyGearTierOffered23(v.family,v.gearTier))||!whole(v.sigilsBalance,0,2147483647)||
  !whole(now,0,8640000000000000)||!whole(v.serverTimeMs,week+608400000,8640000000000000)||
  now-v.serverTimeMs>120000||v.serverTimeMs-now>30000||!Array.isArray(v.chests)||v.chests.length!==3)return null;
 const chests:PartyChestView23['chests'][number][]=[];
 for(let i=0;i<3;i++){
  const c=v.chests[i];
  if(!record(c)||c.kind!==PARTY_CHEST_KINDS_23[i]||
   (typeof c.state!=='string'||!['locked','awaiting_entitlement','earned','future_tier','claimed'].includes(c.state))||
   (c.state==='claimed'?(c.route!=='v61'&&c.route!=='v70'):c.route!==null)||
   (c.state==='earned'&&v.gearTier>5)||(c.state==='future_tier'&&v.gearTier<=5))return null;
  chests.push({kind:PARTY_CHEST_KINDS_23[i],state:c.state as State,route:c.route as 'v61'|'v70'|null});
 }
 return {schema:PARTY_CHEST_VIEW_23,accountId,weekStartMs:week,family:v.family,difficulty:v.difficulty,
  gearTier:v.gearTier,sigilsBalance:v.sigilsBalance,serverTimeMs:v.serverTimeMs,chests,reviewOnly:true};
}
export function decodePartyChestOpened23(v:unknown,accountId:string,week:number,chestKind:PartyChestKind23,expectedFamily:Family):PartyChestOpened23|null{
 if(!record(v)||v.schema!==PARTY_CHEST_OPEN_23||!uuid(accountId)||v.accountId!==accountId||
  !isPartyChestWeek23(week)||v.weekStartMs!==week||v.chestKind!==chestKind||!kind(chestKind)||
  !family(v.family)||v.family!==expectedFamily||v.reviewOnly!==true||v.committed!==true||typeof v.replayed!=='boolean')return null;
 const [a,b]=PARTY_CHEST_FAMILIES_23[expectedFamily];
 const pieces=[...['BOOTS','GLOVES','CAPE'].map(s=>a+'_'+s),...['RING','AMULET'].map(s=>b+'_'+s)];
 if(!whole(v.gearTier,1,5)||!isPartyGearTierOffered23(expectedFamily,v.gearTier)||
  (v.gearPieceId!==null&&(typeof v.gearPieceId!=='string'||!pieces.includes(v.gearPieceId))))return null;
 return {schema:PARTY_CHEST_OPEN_23,accountId,weekStartMs:week,chestKind,family:expectedFamily,
  gearTier:v.gearTier,gearPieceId:v.gearPieceId as string|null,replayed:v.replayed,reviewOnly:true,committed:true};
}

/** Archive lists only recorded ledger states, not fresh eligibility.
 * Each selected week still uses the full proof-checked reward read. */
export const PARTY_HISTORY_PAGE_SIZE_23=8;
export const PARTY_HISTORY_SCHEMA_23='party-event-history-23-review-v2' as const;
export type PartyHistoryRow23={
 readonly weekStartMs:number;readonly family:Family;readonly difficulty:Difficulty;
 readonly status:'closed'|'settled';
 readonly recordedUnopened:number;readonly recordedClaimed:number;
 readonly futureTierUnopened:number;
 readonly skippedTierRecords:number;
};
export interface PartyHistoryPage23{
 readonly schema:typeof PARTY_HISTORY_SCHEMA_23;
 readonly accountId:string;readonly beforeWeekStartMs:number|null;
 readonly nextBeforeWeekStartMs:number|null;readonly serverTimeMs:number;
 readonly rows:readonly PartyHistoryRow23[];readonly reviewOnly:true;
}
export function decodePartyHistoryPage23(v:unknown,accountId:string,before:number|null,now:number):PartyHistoryPage23|null{
 if(!record(v)||v.schema!==PARTY_HISTORY_SCHEMA_23||v.reviewOnly!==true||
  !uuid(accountId)||v.accountId!==accountId||v.beforeWeekStartMs!==before||
  (before!==null&&!isPartyChestWeek23(before))||
  !whole(now,0,8640000000000000)||!whole(v.serverTimeMs,0,8640000000000000)||
  now-v.serverTimeMs>120000||v.serverTimeMs-now>30000||
  !Array.isArray(v.rows)||v.rows.length>PARTY_HISTORY_PAGE_SIZE_23)return null;
 const rows:PartyHistoryRow23[]=[];
 let last=before??Infinity;
 for(const r of v.rows){
  if(!record(r)||!isPartyChestWeek23(r.weekStartMs)||r.weekStartMs>=last||
   r.weekStartMs+604800000>v.serverTimeMs||!family(r.family)||
   (r.difficulty!=='standard'&&r.difficulty!=='veteran'&&r.difficulty!=='heroic')||
   (r.status!=='closed'&&r.status!=='settled')||
   !whole(r.recordedUnopened,0,3)||!whole(r.recordedClaimed,0,3)||
   !whole(r.futureTierUnopened,0,r.recordedUnopened)||!whole(r.skippedTierRecords,0,r.recordedUnopened+r.recordedClaimed)||
   r.recordedUnopened+r.recordedClaimed>3||
   (r.status==='closed'&&(r.recordedUnopened!==0||r.recordedClaimed!==0))||
   (r.status==='settled'&&r.weekStartMs+608400000>v.serverTimeMs))return null;
  rows.push({weekStartMs:r.weekStartMs,family:r.family,difficulty:r.difficulty,status:r.status,
   recordedUnopened:r.recordedUnopened,recordedClaimed:r.recordedClaimed,futureTierUnopened:r.futureTierUnopened,skippedTierRecords:r.skippedTierRecords});
  last=r.weekStartMs;
 }
 const next=v.nextBeforeWeekStartMs;
 if(next!==null&&(!isPartyChestWeek23(next)||rows.length!==PARTY_HISTORY_PAGE_SIZE_23||next!==last))return null;
 return {schema:PARTY_HISTORY_SCHEMA_23,accountId,beforeWeekStartMs:before,nextBeforeWeekStartMs:next,
  serverTimeMs:v.serverTimeMs,rows,reviewOnly:true};
}
