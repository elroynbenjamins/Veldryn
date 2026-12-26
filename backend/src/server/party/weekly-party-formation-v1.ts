/** Hidden Party Event B. One boss plus two authored bodyguards, selected once
 * from the private event seed; no live targeting or new reward schedule.
 * Call only after a locked event explicitly selects this ruleset. */
import {createHash} from 'node:crypto';
import type {AbilityDefinition,AbilityEffect,CombatantDefinition,CombatInput,CombatResult} from '../combat/types';
import {simulateCombatWithServerAuthoritiesV2} from '../combat/engine';
import type {PartyEventMitigationPolicyV1,PartyEventMitigationStatsV1} from './party-event-mitigation-v1';
import type {PrivateDamageGemAuthorityV2} from '../combat/v2/effect-gem-private-damage-authority';
import {PARTY_EVENT_FORMATION_VERSION,PARTY_EVENT_FORMATION_ENEMY_IDS,PARTY_EVENT_DEFAULT_TARGET_ORDER,PARTY_EVENT_TARGET_ORDERS,isPartyEventTargetOrderV1,issuePartyEventTargetAuthorityV1,readPartyEventHealthFramesV1,type PartyEventHealthFrameV1,type PartyEventEnemyRoleV1,type PartyEventTargetOrderV1} from '../combat/v2/party-event-target-authority-v1';
import {PARTY_EVENT_BOSS_NAMES,type WeeklyPartyFamily} from './weekly-party-events-v2';
import {partyEventPathEdge} from './weekly-party-path-v1';
export {PARTY_EVENT_FORMATION_VERSION,PARTY_EVENT_DEFAULT_TARGET_ORDER,PARTY_EVENT_TARGET_ORDERS,isPartyEventTargetOrderV1,type PartyEventEnemyRoleV1,type PartyEventTargetOrderV1};
export interface PartyEventGuardAbilityPreviewV1 {
 readonly abilityId:string;readonly name:string;readonly kind:'heal'|'shield'|'buff'|'damage'|'debuff';
 readonly description:string;readonly cooldownMs:number;readonly castTimeMs:number;readonly target:AbilityDefinition['target'];
}
export interface PartyEventFormationEnemyV1 {
 readonly enemyId:string;readonly name:string;readonly role:PartyEventEnemyRoleV1;readonly position:0|1|2;
 /** Semantic art key and authored ability metadata only for bodyguards.
  * A key is not a claim that the corresponding bitmap is shipped. */
 readonly artKey?:string;readonly abilities?:readonly PartyEventGuardAbilityPreviewV1[];readonly clue?:string;
}
export interface PartyEventFormationV1 {
 readonly version:typeof PARTY_EVENT_FORMATION_VERSION;readonly family:WeeklyPartyFamily;
 readonly enemies:readonly [PartyEventFormationEnemyV1,PartyEventFormationEnemyV1,PartyEventFormationEnemyV1];
}
export interface PartyEventLockedFormationStrategyV1 {
 readonly formationVersion:typeof PARTY_EVENT_FORMATION_VERSION;readonly targetOrder:PartyEventTargetOrderV1;
 /** Trusted base event seed from the event lock, never the retry-adjusted
  * fight seed and never part of a public DTO. */
 readonly formationSeed?:number;
 readonly mitigationPolicy?:PartyEventMitigationPolicyV1;
}
type GuardRole=Exclude<PartyEventEnemyRoleV1,'boss'>;
type GuardNames=Readonly<Record<GuardRole,string>>;
const names:Readonly<Record<WeeklyPartyFamily,GuardNames>>={
 broken_caravan:{healer:'Raider Field Medic',buffer:'Raider Bannerbearer',ranger:'Raider Archer',fighter:'Raider Shield Captain'},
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
  guardDescriptor(input.family,ordered[0]!,1),
  guardDescriptor(input.family,ordered[1]!,2),
 ] as const)});
}
function validateFormation(formation:PartyEventFormationV1){
 if(formation.version!==PARTY_EVENT_FORMATION_VERSION||!Object.hasOwn(pairs,formation.family)||formation.enemies.length!==3||
  formation.enemies.some((e,i)=>e.enemyId!==PARTY_EVENT_FORMATION_ENEMY_IDS[i]||e.position!==i||(i===0?e.role!=='boss'||e.name!==PARTY_EVENT_BOSS_NAMES[formation.family]||e.artKey!==undefined||e.abilities!==undefined||e.clue!==undefined:e.role==='boss'||names[formation.family][e.role]!==e.name||
    JSON.stringify(e.abilities)!==JSON.stringify(guardDescriptor(formation.family,e.role,i as 1|2).abilities)||e.artKey!==guardDescriptor(formation.family,e.role,i as 1|2).artKey||e.clue!==guardDescriptor(formation.family,e.role,i as 1|2).clue))||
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
type GuardKitSpec={
 readonly signature:string;readonly name:string;readonly kind:PartyEventGuardAbilityPreviewV1['kind'];readonly description:string;
 readonly clue:string;readonly cooldownMs:number;readonly castTimeMs:number;readonly target:AbilityDefinition['target'];
 readonly condition?:AbilityDefinition['aiCondition'];readonly effects:(totalHp:number)=>AbilityEffect[];
};
const budget=(total:number,pct:number)=>Math.max(1,Math.floor(total*pct));
const dmg=(coeff:number,damageType:NonNullable<AbilityEffect['damageType']>='physical'):AbilityEffect=>({kind:'damage',coeff,damageType});
const heal=(total:number,pct:number):AbilityEffect=>({kind:'heal',flat:budget(total,pct)});
const shield=(total:number,pct:number,target?:AbilityEffect['target']):AbilityEffect=>({kind:'shield',flat:budget(total,pct),...(target?{target}:{})});
const hot=(total:number,pct:number,tag:string):AbilityEffect=>({kind:'hot',flat:budget(total,pct),durationMs:4000,tickMs:2000,tag});
const dot=(coeff:number,damageType:NonNullable<AbilityEffect['damageType']>,tag:string):AbilityEffect=>({kind:'dot',coeff,damageType,tag,durationMs:4000,tickMs:2000,removable:true});
const debuff=(tag:string,value:number):AbilityEffect=>({kind:'debuff',tag,value,durationMs:4000,removable:true});
const rally=(tag:string):AbilityEffect=>({kind:'buff',tag,value:.08,durationMs:6000});
/** Every family has its own actual kit, not a reskinned shared ability.
 * One signature per guard; healing amounts are fractions of the conserved
 * formation HP, NOT the recipient's max HP or a scaling bonus. A full single
 * heal/HoT or two-target heal is at most 1.2% of formation HP per cast.
 * Durations are shorter than cooldowns; shields are small fixed-budget grants. */
const GUARD_KITS:Readonly<Record<WeeklyPartyFamily,Readonly<Record<GuardRole,GuardKitSpec>>>>={
 broken_caravan:{
  healer:{signature:'FIELD_DRESSING',name:'Field Dressing',kind:'heal',description:'Restores up to 1.2% of the starting formation HP to the weakest ally below 80% HP.',clue:'Bloodied bandages and medicine kits in a raider cache.',cooldownMs:12000,castTimeMs:1200,target:'lowest_hp_ally',condition:'ally_below_80',effects:t=>[heal(t,.012)]},
  buffer:{signature:'RALLYING_BANNER',name:'Rallying Banner',kind:'buff',description:'Rallies all enemies with 8% increased damage for 6 seconds.',clue:'A torn captain’s banner marks the raider formation.',cooldownMs:14000,castTimeMs:1000,target:'all_allies',effects:()=>[rally('damage_done')]},
  ranger:{signature:'COVERING_VOLLEY',name:'Covering Volley',kind:'damage',description:'A telegraphed arrow volley strikes the whole party.',clue:'Bundles of fletched arrows beside the road.',cooldownMs:9000,castTimeMs:900,target:'all_enemies',effects:()=>[dmg(.30)]},
  fighter:{signature:'SUNDERING_CLEAVE',name:'Sundering Cleave',kind:'debuff',description:'A heavy cleave leaves its target briefly exposed to incoming damage.',clue:'Deep cleaver cuts along the caravan’s broken shields.',cooldownMs:8000,castTimeMs:700,target:'current_target',effects:()=>[dmg(.98),debuff('damage_taken',.04)]},
 },
 nightfall_hunt:{
  healer:{signature:'MOONMEND',name:'Moonmend',kind:'heal',description:'Heals the weakest packmate over 4 seconds, up to 1.2% of starting formation HP.',clue:'Moonlit pawprints beside medicinal herbs.',cooldownMs:12000,castTimeMs:1200,target:'lowest_hp_ally',condition:'ally_below_80',effects:t=>[hot(t,.006,'moonmend')]},
  buffer:{signature:'PACK_HOWL',name:'Pack Howl',kind:'buff',description:'The whole pack gains 8% speed for 6 seconds.',clue:'Other creatures answer a distinct howl from the den.',cooldownMs:14000,castTimeMs:1000,target:'all_allies',effects:()=>[rally('haste')]},
  ranger:{signature:'MOONSHOT',name:'Moonshot',kind:'damage',description:'A moonlit projectile picks a random party member and leaves a short bleed.',clue:'Silver quills and traces of blood away from the trail.',cooldownMs:10000,castTimeMs:900,target:'random_enemy',effects:()=>[dmg(.78,'shadow'),dot(.05,'physical','bleed')]},
  fighter:{signature:'RENDING_LUNGE',name:'Rending Lunge',kind:'damage',description:'A pouncing attack wounds its target, followed by two bleed ticks.',clue:'Heavy claw marks and torn scraps of armor near the lair.',cooldownMs:8500,castTimeMs:600,target:'current_target',effects:()=>[dmg(.92),dot(.06,'physical','bleed')]},
 },
 broken_wards:{
  healer:{signature:'RUNIC_STITCH',name:'Runic Stitch',kind:'heal',description:'Repairs the weakest injured ally immediately and in two restorative pulses, up to 1.2% of starting formation HP.',clue:'Broken wards stitched together with restorative runes.',cooldownMs:12500,castTimeMs:1400,target:'lowest_hp_ally',condition:'ally_below_80',effects:t=>[heal(t,.006),hot(t,.003,'runic_stitch')]},
  buffer:{signature:'SENTINEL_WARD',name:'Sentinel Ward',kind:'shield',description:'Shields the weakest injured enemy for 1% of starting formation HP; interrupt the cast to prevent it.',clue:'A warding sigil pulses around a sentinel’s stone imprint.',cooldownMs:15000,castTimeMs:1000,target:'lowest_hp_ally',condition:'ally_below_80',effects:t=>[shield(t,.010)]},
  ranger:{signature:'BLIGHT_BOLT',name:'Blight Bolt',kind:'damage',description:'A long cast deals arcane damage and leaves a short shadow blight on its target.',clue:'Scorched rune holes in old stone, left by blight projectiles.',cooldownMs:9500,castTimeMs:1300,target:'current_target',effects:()=>[dmg(.55,'arcane'),dot(.08,'shadow','dissonance')]},
  fighter:{signature:'FRACTURING_SLAM',name:'Fracturing Slam',kind:'debuff',description:'An arcane hammer strike weakens its target’s outgoing damage for 4 seconds.',clue:'A fractured rune on a dented knight’s hammer.',cooldownMs:9000,castTimeMs:800,target:'current_target',effects:()=>[dmg(.95,'arcane'),debuff('damage_done',-.05)]},
 },
 lost_reliquary:{
  healer:{signature:'SHARED_RELIQUARY',name:'Shared Reliquary',kind:'heal',description:'Restores up to 0.6% of starting formation HP to each of the two weakest living enemies.',clue:'Two empty reliquary vessels, connected by a ritual thread.',cooldownMs:13500,castTimeMs:1500,target:'two_lowest_hp_allies',condition:'ally_below_80',effects:t=>[heal(t,.006)]},
  buffer:{signature:'MIRROR_WARD',name:'Mirror Ward',kind:'shield',description:'Grants each living enemy a shield for 0.3% of starting formation HP.',clue:'A polished warding mirror reflecting the guardian’s entourage.',cooldownMs:16000,castTimeMs:1400,target:'all_allies',effects:t=>[shield(t,.003)]},
  ranger:{signature:'ECHO_DART',name:'Echo Dart',kind:'debuff',description:'A shadow dart hits a random member and weakens their outgoing damage briefly.',clue:'Hollow echo marks on the vault walls at impossible angles.',cooldownMs:10500,castTimeMs:900,target:'random_enemy',effects:()=>[dmg(.80,'shadow'),debuff('damage_done',-.04)]},
  fighter:{signature:'VAULT_HAMMER',name:'Vault Hammer',kind:'damage',description:'A crushing hammer strike grants its wielder a tiny barrier.',clue:'Traces of a heavy hammer and a protective seal on the vault floor.',cooldownMs:11000,castTimeMs:1000,target:'current_target',effects:t=>[dmg(1.13),shield(t,.003,'self')]},
 },
};
function guardDescriptor(family:WeeklyPartyFamily,role:GuardRole,position:1|2):PartyEventFormationEnemyV1{
 const kit=GUARD_KITS[family][role],enemyId=PARTY_EVENT_FORMATION_ENEMY_IDS[position];
 const ability:PartyEventGuardAbilityPreviewV1=Object.freeze({
  abilityId:enemyId+'_'+kit.signature,name:kit.name,kind:kit.kind,description:kit.description,
  cooldownMs:kit.cooldownMs,castTimeMs:kit.castTimeMs,target:kit.target,
 });
 return Object.freeze({enemyId,name:names[family][role],role,position,artKey:'party_event_guard_'+family+'_'+role,abilities:Object.freeze([ability]),clue:kit.clue});
}
function guardAbilities(family:WeeklyPartyFamily,e:PartyEventFormationEnemyV1,totalHp:number):AbilityDefinition[]{
 if(e.role==='boss')throw Error('party_event_formation_invalid_guard');
 const kit=GUARD_KITS[family][e.role];
 return [{id:e.enemyId+'_'+kit.signature,name:kit.name,cooldownMs:kit.cooldownMs,castTimeMs:kit.castTimeMs,target:kit.target,effects:kit.effects(totalHp),priority:85,
  interruptible:kit.castTimeMs>0,...(kit.condition?{aiCondition:kit.condition}:{})}];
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
export function simulatePartyEventFormationV1(input:CombatInput,formation:PartyEventFormationV1,order:PartyEventTargetOrderV1,privateDamageGem?:PrivateDamageGemAuthorityV2,mitigation?:Readonly<Record<string,PartyEventMitigationStatsV1>>):CombatResult&{formationFrames:readonly PartyEventHealthFrameV1[]}{
 validateFormation(formation);
 if(!isPartyEventTargetOrderV1(order)||input.enemies.some((enemy,i)=>enemy.id!==formation.enemies[i]?.enemyId||enemy.name!==formation.enemies[i]?.name||!enemy.tags?.includes(PARTY_EVENT_FORMATION_VERSION)))
  throw Error('party_event_formation_invalid_simulation');
 const roles=Object.fromEntries(formation.enemies.map(e=>[e.enemyId,e.role]));
 const targetAuthority=issuePartyEventTargetAuthorityV1(input,order,roles,mitigation);
 const result=simulateCombatWithServerAuthoritiesV2(input,{partyEventTargetOrder:targetAuthority,...(privateDamageGem?{privateDamageGem}:{})});
 return {...result,formationFrames:readPartyEventHealthFramesV1(targetAuthority)};
}
