/** Hidden Party Event B. One boss plus two authored bodyguards, selected once
 * from the private event seed; no live targeting or new reward schedule.
 * Call only after a locked event explicitly selects this ruleset. */
import {createHash} from 'node:crypto';
import type {AbilityDefinition,AbilityEffect,CombatantDefinition,CombatInput,CombatResult} from '../combat/types';
import {simulateCombatWithServerAuthoritiesV2} from '../combat/engine';
import type {PrivateDamageGemAuthorityV2} from '../combat/v2/effect-gem-private-damage-authority';
import {PARTY_EVENT_FORMATION_VERSION,PARTY_EVENT_FORMATION_ENEMY_IDS,PARTY_EVENT_DEFAULT_TARGET_ORDER,PARTY_EVENT_TARGET_ORDERS,isPartyEventTargetOrderV1,issuePartyEventTargetAuthorityV1,readPartyEventHealthFramesV1,type PartyEventHealthFrameV1,type PartyEventEnemyRoleV1,type PartyEventTargetOrderV1} from '../combat/v2/party-event-target-authority-v1';
import {PARTY_EVENT_BOSS_NAMES,type WeeklyPartyFamily} from './weekly-party-events-v2';
import {partyEventPathEdge} from './weekly-party-path-v1';
export {PARTY_EVENT_FORMATION_VERSION,PARTY_EVENT_DEFAULT_TARGET_ORDER,PARTY_EVENT_TARGET_ORDERS,isPartyEventTargetOrderV1,type PartyEventEnemyRoleV1,type PartyEventTargetOrderV1};
export interface PartyEventFormationEnemyV1 {
 readonly enemyId:string;readonly name:string;readonly role:PartyEventEnemyRoleV1;readonly position:0|1|2;
}
export interface PartyEventFormationV1 {
 readonly version:typeof PARTY_EVENT_FORMATION_VERSION;readonly family:WeeklyPartyFamily;
 readonly enemies:readonly [PartyEventFormationEnemyV1,PartyEventFormationEnemyV1,PartyEventFormationEnemyV1];
}
export interface PartyEventLockedFormationStrategyV1 {
 readonly formationVersion:typeof PARTY_EVENT_FORMATION_VERSION;readonly targetOrder:PartyEventTargetOrderV1;
}
type GuardRole=Exclude<PartyEventEnemyRoleV1,'boss'>;
type GuardNames=Readonly<Record<GuardRole,string>>;
const names:Readonly<Record<WeeklyPartyFamily,GuardNames>>={
 broken_caravan:{healer:'Raider Field Medic',buffer:'Raider Shield Captain',ranger:'Raider Archer',fighter:'Raider Bladeguard'},
 nightfall_hunt:{healer:'Moonfang Mender',buffer:'Moonfang Howler',ranger:'Nightfall Stalker',fighter:'Moonfang Bruiser'},
 broken_wards:{healer:'Ward Restorer',buffer:'Runic Sentinel',ranger:'Blight Caster',fighter:'Wardbound Knight'},
 lost_reliquary:{healer:'Relic Keeper',buffer:'Relic Warder',ranger:'Hollow Sentry',fighter:'Vault Defender'},
};
const pairs:Readonly<Record<WeeklyPartyFamily,readonly (readonly [GuardRole,GuardRole])[]>>={
 broken_caravan:[['healer','ranger'],['buffer','fighter'],['ranger','fighter']],
 nightfall_hunt:[['healer','fighter'],['buffer','ranger'],['healer','buffer']],
 broken_wards:[['healer','buffer'],['buffer','fighter'],['healer','ranger']],
 lost_reliquary:[['buffer','ranger'],['healer','fighter'],['ranger','fighter']],
};
export function derivePartyEventFormationV1(input:{eventId:string;family:WeeklyPartyFamily;seed:number}):PartyEventFormationV1{
 if(typeof input.eventId!=='string'||!input.eventId||input.eventId.length>128||!Number.isSafeInteger(input.seed)||input.seed<0||!Object.hasOwn(pairs,input.family))
  throw Error('party_event_formation_invalid_identity');
 // Domain separated from existing combat, path and variation rolls. The
 // secret event seed and the unrevealed descriptors remain server-only.
 const pick=createHash('sha256').update(JSON.stringify([PARTY_EVENT_FORMATION_VERSION,input.eventId,input.seed,input.family])).digest();
 const pair=pairs[input.family][pick[0]!%pairs[input.family].length]!;
 const ordered=pick[1]!%2?[pair[1],pair[0]]:pair;
 return Object.freeze({version:PARTY_EVENT_FORMATION_VERSION,family:input.family,enemies:Object.freeze([
  Object.freeze({enemyId:PARTY_EVENT_FORMATION_ENEMY_IDS[0],name:PARTY_EVENT_BOSS_NAMES[input.family],role:'boss',position:0}),
  Object.freeze({enemyId:PARTY_EVENT_FORMATION_ENEMY_IDS[1],name:names[input.family][ordered[0]!],role:ordered[0]!,position:1}),
  Object.freeze({enemyId:PARTY_EVENT_FORMATION_ENEMY_IDS[2],name:names[input.family][ordered[1]!],role:ordered[1]!,position:2}),
 ] as const)});
}
function validateFormation(formation:PartyEventFormationV1){
 if(formation.version!==PARTY_EVENT_FORMATION_VERSION||!Object.hasOwn(pairs,formation.family)||formation.enemies.length!==3||
  formation.enemies.some((e,i)=>e.enemyId!==PARTY_EVENT_FORMATION_ENEMY_IDS[i]||e.position!==i||(i===0?e.role!=='boss'||e.name!==PARTY_EVENT_BOSS_NAMES[formation.family]:e.role==='boss'||names[formation.family][e.role]!==e.name))||
  !pairs[formation.family].some(pair=>pair.every(role=>formation.enemies.slice(1).some(e=>e.role===role))))
  throw Error('party_event_formation_invalid_shape');
}
/** Only already-decided nodes are accepted; use rows read from the same
 * event's SQL lock, never raw client votes or hidden fork candidates.
 * Clues reveal one bodyguard each; an elite victory reveals both. There
 * is always a default target order, so missing clues cannot gate play. */
export function revealPartyEventFormationV1(formation:PartyEventFormationV1,decidedPath:readonly string[]){
 validateFormation(formation);
 if(!Array.isArray(decidedPath))throw Error('party_event_formation_invalid_path');
 partyEventPathEdge(decidedPath); // same strict known-node and day bound as the existing path
 let discovered=0;
 for(const node of decidedPath){
  if(node==='elite_won')discovered=2;
  else if(['cache','camp','shrine','encounter_won'].includes(node))discovered=Math.min(2,discovered+1);
 }
 // No array of unknown slots with hidden IDs/roles or attack data.
 return {version:PARTY_EVENT_FORMATION_VERSION,knownEnemies:formation.enemies.slice(0,1+discovered).map(e=>({...e})),unknownCount:2-discovered};
}
const guardSkill=(enemy:PartyEventFormationEnemyV1,key:string,name:string,cooldownMs:number,castTimeMs:number,target:AbilityDefinition['target'],effects:AbilityEffect[],condition?:AbilityDefinition['aiCondition']):AbilityDefinition=>({
 id:enemy.enemyId+'_'+key,name,cooldownMs,castTimeMs,target,effects,priority:85,interruptible:castTimeMs>0,...(condition?{aiCondition:condition}:{})
});
function guardAbilities(family:WeeklyPartyFamily,e:PartyEventFormationEnemyV1,totalHp:number):AbilityDefinition[]{
 const amount=(pct:number)=>Math.max(1,Math.floor(totalHp*pct));
 if(e.role==='healer'){
  const healing:AbilityEffect[]=family==='nightfall_hunt'?[{kind:'hot',flat:amount(.006),durationMs:4000,tickMs:2000,tag:'moonmend'}]:[{kind:'heal',flat:amount(.012)}];
  return [guardSkill(e,'MEND',family==='nightfall_hunt'?'Moonmend':'Field Mend',12000,1200,'lowest_hp_ally',healing,'ally_below_80')];
 }
 if(e.role==='buffer'){
  // Single support actor per formation; 14s cooldown and at most six seconds
  // of buff, or one tiny bounded shield. No permanent/stacking aura.
  if(family==='broken_wards'||family==='lost_reliquary')
   return [guardSkill(e,'WARD','Guard Ward',15000,1000,'lowest_hp_ally',[{kind:'shield',flat:amount(.010)}],'ally_below_80')];
  return [guardSkill(e,'RALLY',family==='nightfall_hunt'?'Pack Howl':'Rallying Banner',14000,1000,'all_allies',
   [{kind:'buff',tag:family==='nightfall_hunt'?'haste':'damage_done',value:.08,durationMs:6000}])];
 }
 if(e.role==='ranger')return [guardSkill(e,'VOLLEY','Piercing Volley',9000,900,'all_enemies',[{kind:'damage',coeff:.30,damageType:family==='broken_wards'?'arcane':'physical'}])];
 if(e.role==='fighter')return [guardSkill(e,'STRIKE','Heavy Strike',7500,500,'current_target',[{kind:'damage',coeff:1.10,damageType:'physical'}])];
 throw Error('party_event_formation_invalid_guard');
}
function guardDefinition(boss:CombatantDefinition,formation:PartyEventFormationV1,e:PartyEventFormationEnemyV1,maxHp:number,totalHp:number):CombatantDefinition{
 const support=e.role==='healer'||e.role==='buffer';
 return {id:e.enemyId,name:e.name,team:'enemies',role:'enemy',boss:false,level:boss.level,
  stats:{maxHp,attackPower:Math.max(1,Math.round(boss.stats.attackPower*(support ? .15 : e.role==='ranger' ? .20 : .25))),healingPower:0,
   defense:Math.max(1,Math.round(boss.stats.defense*(support ? .56 : e.role==='ranger' ? .68 : .90))),
   accuracy:boss.stats.accuracy,evasion:boss.stats.evasion,critChance:boss.stats.critChance,critMultiplier:boss.stats.critMultiplier,haste:0},
  basicAttackMs:support?4200:e.role==='ranger'?3300:2800,basicAttackCoeff:.68,
  abilities:guardAbilities(formation.family,e,totalHp),tags:[PARTY_EVENT_FORMATION_VERSION,'party-event:guard-role:'+e.role]};
}
/** No additional health is minted by the formation. Existing boss HP,
 * difficulty/path preparation/tiers are supplied by the unchanged caller.
 * B's split and attack coefficients are isolated provisional authoring. */
export function buildPartyEventFormationEnemiesV1(boss:CombatantDefinition,formation:PartyEventFormationV1):CombatantDefinition[]{
 validateFormation(formation);
 if(boss.id!==PARTY_EVENT_FORMATION_ENEMY_IDS[0]||boss.name!==formation.enemies[0].name||!boss.boss||boss.team!=='enemies'||boss.role!=='enemy'||!Number.isSafeInteger(boss.stats.maxHp)||boss.stats.maxHp<10)
  throw Error('party_event_formation_invalid_boss');
 const total=boss.stats.maxHp,guardHp=Math.max(1,Math.floor(total*.14)),bossHp=total-2*guardHp;
 const clone=structuredClone(boss);
 // Existing authored shields scale down with the boss portion of the budget.
 const scaleShield=(effects:AbilityEffect[])=>effects.map(e=>e.kind==='shield'&&typeof e.flat==='number'?{...e,flat:Math.round(e.flat*bossHp/total)}:e);
 const primary:CombatantDefinition={...clone,stats:{...clone.stats,maxHp:bossHp,attackPower:Math.max(1,Math.round(clone.stats.attackPower*.76))},
  abilities:clone.abilities.map(a=>({...a,effects:scaleShield(a.effects)})),
  ...(clone.phases?{phases:clone.phases.map(p=>({...p,effects:scaleShield(p.effects)}))}:{}),
  tags:[...(clone.tags??[]),PARTY_EVENT_FORMATION_VERSION]};
 return [primary,...formation.enemies.slice(1).map(e=>guardDefinition(boss,formation,e,guardHp,total))];
}
/** Input is built from trusted formation + verified server actors; do not
 * expose this adapter as a public CombatInput simulator. */
export function simulatePartyEventFormationV1(input:CombatInput,formation:PartyEventFormationV1,order:PartyEventTargetOrderV1,privateDamageGem?:PrivateDamageGemAuthorityV2):CombatResult&{formationFrames:readonly PartyEventHealthFrameV1[]}{
 validateFormation(formation);
 if(!isPartyEventTargetOrderV1(order)||input.enemies.some((enemy,i)=>enemy.id!==formation.enemies[i]?.enemyId||enemy.name!==formation.enemies[i]?.name||!enemy.tags?.includes(PARTY_EVENT_FORMATION_VERSION)))
  throw Error('party_event_formation_invalid_simulation');
 const roles=Object.fromEntries(formation.enemies.map(e=>[e.enemyId,e.role]));
 const targetAuthority=issuePartyEventTargetAuthorityV1(input,order,roles);
 const result=simulateCombatWithServerAuthoritiesV2(input,{partyEventTargetOrder:targetAuthority,...(privateDamageGem?{privateDamageGem}:{})});
 return {...result,formationFrames:readPartyEventHealthFramesV1(targetAuthority)};
}
