/** Private, exact-input Party Event B pre-battle target policy.
 * Nothing in CombatInput or a player command grants this authority. */
import type {CombatInput,CombatantState} from '../types';
import {assertPartyEventMitigationStatsV1,type PartyEventMitigationStatsV1} from '../../party/party-event-mitigation-v1';
export const PARTY_EVENT_FORMATION_VERSION='party-event-formation-v1' as const;
export const PARTY_EVENT_TARGET_ORDERS=['healers_first','buffers_first','damage_first','boss_first'] as const;
export type PartyEventTargetOrderV1=typeof PARTY_EVENT_TARGET_ORDERS[number];
export type PartyEventEnemyRoleV1='boss'|'healer'|'buffer'|'ranger'|'fighter';
export const PARTY_EVENT_DEFAULT_TARGET_ORDER:PartyEventTargetOrderV1='healers_first';
export const PARTY_EVENT_FORMATION_ENEMY_IDS=['PARTY_EVENT_BOSS','PARTY_EVENT_GUARD_1','PARTY_EVENT_GUARD_2'] as const;
const priorities:Readonly<Record<PartyEventTargetOrderV1,readonly PartyEventEnemyRoleV1[]>>={
 healers_first:['healer','buffer','ranger','fighter','boss'],
 buffers_first:['buffer','healer','ranger','fighter','boss'],
 damage_first:['ranger','fighter','healer','buffer','boss'],
 boss_first:['boss','healer','buffer','ranger','fighter'],
};
export function isPartyEventTargetOrderV1(value:unknown):value is PartyEventTargetOrderV1{
 return typeof value==='string'&&(PARTY_EVENT_TARGET_ORDERS as readonly string[]).includes(value);
}
const brand:unique symbol=Symbol('PartyEventTargetAuthorityV1');
export interface PartyEventTargetAuthorityV1{readonly [brand]:true}
export interface PartyEventHealthFrameV1{
 readonly atMs:number;readonly eventCount:number;readonly enemyHp:readonly number[];readonly partyHp:readonly number[];
}
type Grant={input:CombatInput;snapshot:string;used:boolean;order:readonly string[];enemyIds:readonly string[];frames:PartyEventHealthFrameV1[];mitigation?:Readonly<Record<string,PartyEventMitigationStatsV1>>};
const grants=new WeakMap<PartyEventTargetAuthorityV1,Grant>();
export function issuePartyEventTargetAuthorityV1(input:CombatInput,order:PartyEventTargetOrderV1,roles:Readonly<Record<string,PartyEventEnemyRoleV1>>,mitigation?:Readonly<Record<string,PartyEventMitigationStatsV1>>):PartyEventTargetAuthorityV1{
 if(!isPartyEventTargetOrderV1(order)||input.players.length<2||input.players.length>4||
  input.players.some(p=>p.team!=='players'||p.role==='enemy')||
  new Set(input.players.map(p=>p.id)).size!==input.players.length||
  input.enemies.length!==3||input.initialPlayerState!==undefined||input.enemyDamageProfile!==undefined||
  !Number.isSafeInteger(input.maxDurationMs)||input.maxDurationMs!<=0||input.maxDurationMs!>120000||
  input.tickMs!==undefined&&(!Number.isSafeInteger(input.tickMs)||input.tickMs<100||input.tickMs>1000)||
  input.enemies.some((e,i)=>e.team!=='enemies'||e.role!=='enemy'||e.id!==PARTY_EVENT_FORMATION_ENEMY_IDS[i]||Boolean(e.boss)!==(i===0))||
  input.players.some(p=>input.enemies.some(e=>e.id===p.id))||
  Object.keys(roles).length!==3||roles[PARTY_EVENT_FORMATION_ENEMY_IDS[0]]!=='boss'||
  input.enemies.slice(1).some(e=>!priorities[order].includes(roles[e.id])||roles[e.id]==='boss')||
  new Set(Object.values(roles)).size!==3)
  throw Error('party_event_formation_invalid_target_authority');
 if(mitigation!==undefined){
  if(!mitigation||Object.keys(mitigation).length!==input.players.length||input.players.some(p=>!Object.hasOwn(mitigation,p.id)))throw Error('party_event_invalid_mitigation_snapshot');
  for(const row of Object.values(mitigation))assertPartyEventMitigationStatsV1(row);
 }
 const rank=priorities[order];
 const sorted=[...input.enemies].sort((a,b)=>rank.indexOf(roles[a.id])-rank.indexOf(roles[b.id])||a.id.localeCompare(b.id)).map(e=>e.id);
 const authority=Object.freeze({[brand]:true as const});
 grants.set(authority,{input,snapshot:JSON.stringify(input),used:false,order:Object.freeze(sorted),enemyIds:Object.freeze(input.enemies.map(e=>e.id)),frames:[],...(mitigation?{mitigation:Object.freeze(Object.fromEntries(Object.entries(mitigation).map(([id,row])=>[id,Object.freeze({...row})])))}:{})});
 return authority;
}
export function authorizePartyEventTargetOrderV1(input:CombatInput,authority:PartyEventTargetAuthorityV1|undefined):readonly string[]|undefined{
 if(authority===undefined)return undefined;
 const grant=grants.get(authority);
 if(!grant||grant.used||grant.input!==input||grant.snapshot!==JSON.stringify(input)||grant.enemyIds.some((id,i)=>input.enemies[i]?.id!==id)||input.enemies.length!==grant.enemyIds.length)
  throw Error('party_event_formation_invalid_target_authority');
 grant.used=true;
 return grant.order;
}
/** Accessible only after consuming an exact-input target authority. */
export function readPartyEventMitigationV1(authority:PartyEventTargetAuthorityV1|undefined):Readonly<Record<string,PartyEventMitigationStatsV1>>|undefined{
 if(authority===undefined)return undefined;
 const grant=grants.get(authority);
 if(!grant||!grant.used)throw Error('party_event_formation_invalid_target_authority');
 return grant.mitigation;
}
/** Living-only fallback in preselected order. Never changes ally support,
 * random-target or interruption rules. */
export function partyEventOrderedEnemyV1(actor:CombatantState,enemies:CombatantState[],order:readonly string[]|undefined):CombatantState|undefined{
 return actor.definition.team==='players'&&order?order.map(id=>enemies.find(e=>e.alive&&e.definition.id===id)).find(Boolean):undefined;
}

/** Exact engine HP at the end of the completed tick, stored only on the
 * opaque B authority; no event-delta approximation or legacy result changes. */
export function capturePartyEventHealthFrameV1(authority:PartyEventTargetAuthorityV1|undefined,atMs:number,eventCount:number,players:readonly CombatantState[],enemies:readonly CombatantState[],terminal=false){
 if(!authority)return;
 const grant=grants.get(authority);
 if(!grant)throw Error('party_event_formation_invalid_target_authority');
 const previous=grant.frames.at(-1);
 if(previous&&atMs<previous.atMs)throw Error('party_event_formation_frame_order');
 if(!terminal&&previous?.eventCount===eventCount)return;
 if(grant.frames.length>=1202)throw Error('party_event_formation_frame_limit');
 const hp=(actor:CombatantState)=>Math.round(Math.max(0,Math.min(1,actor.hp/actor.definition.stats.maxHp))*1000);
 const frame:PartyEventHealthFrameV1={atMs,eventCount,partyHp:players.map(hp),enemyHp:enemies.map(hp)};
 if(previous?.atMs===atMs)grant.frames[grant.frames.length-1]=frame;
 else grant.frames.push(frame);
}
export function readPartyEventHealthFramesV1(authority:PartyEventTargetAuthorityV1):readonly PartyEventHealthFrameV1[]{
 const grant=grants.get(authority);
 if(!grant)throw Error('party_event_formation_invalid_target_authority');
 return structuredClone(grant.frames);
}
