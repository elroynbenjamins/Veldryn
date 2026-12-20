/** Private 2.0 choice progression. Nothing here mounts a route or verifies real DB ownership.
 *
 * One tree: the Stat Tree a player saves is the constellation in
 * stat-tree-constellation.generated.ts, and that is the only graph this
 * authority compiles. The earlier 216-node lattice is retired; a source naming
 * its policy version is refused rather than translated, because no conversion
 * of lattice node ids is permitted. */
import {CONSTELLATION_POLICY_VERSION_V2,compileConstellationV2,compileConstellationEffectFamiliesV2} from './stat-tree-constellation-authority';
import {KEYSTONE_EFFECT_GRADE_V2} from './stat-tree-constellation.generated';
import {SIMPLIFIED_STAT_TAG_V2,simplifiedSpeedProjectionQA} from './simplified-speed-policy';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import type {CombatInput,CombatantDefinition,DamageType} from '../types';
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import {CLASS_NAMES_V2} from './skill-catalog';
import {COMBINED_ELEMENTAL_DAMAGE_CAP_BPS,COMBINED_ELEMENTAL_RESISTANCE_CAP_BPS,isCompiledElementalGearV2,type ElementalGearEvidenceV2,type Element} from './choice-elemental-equipment';
/** The one accepted Stat Tree policy. Kept under its original name so every
 * caller that defaults to it now defaults to the live tree. */
export const CHOICE_POLICY_VERSION=CONSTELLATION_POLICY_VERSION_V2;
const channels=['physical','fire','ice','shadow','arcane','nature'] as const;
type Channel=typeof channels[number];
type ChannelMap=Readonly<Partial<Record<Channel,number>>>;
type Nodes=Readonly<Record<string,number>>;

const fail=(reason:string):never=>{throw Error('combat_v2_choice_'+reason);};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
export interface ChoicePlayerSource{
 readonly actorId:string;readonly accountId:string;readonly characterId:string;
 readonly classId:ClassIdV2;readonly level:number;readonly revision:number;
 readonly selectedNodeIds:readonly string[];
 readonly policyVersion:string;
 /** Level that funds Stat Tree points: the combined class-combat skill level.
  * Character `level` still has to match the actor, and can run past the
  * tree's ceiling on a legacy character, so the two are separate facts.
  * Absent means the same number serves both. */
 readonly treeLevel?:number;
}
export interface ChoiceEnemySource{
 readonly actorId:string;readonly kitId:string;readonly revision:number;
 readonly resistanceBps:ChannelMap;
}
/** Gems 2.0 effect families the build's keystones grant, each one copy at
 * `effectGrade`. Frozen under the same token and digest as the stat channels,
 * so an encounter can never bind stats from one selection and effects from
 * another. This authority carries them; it does not execute them. */
interface ChannelProfile{readonly outgoing:ChannelMap;readonly resistance:ChannelMap;readonly damageReductionBps:number;readonly retaliationBps:number;readonly ordinaryIds:readonly string[];readonly effectFamilies:readonly string[];readonly effectGrade:typeof KEYSTONE_EFFECT_GRADE_V2}
const NO_FAMILIES:readonly string[]=Object.freeze([]);
const ordinaryIds=(a:CombatantDefinition)=>Object.freeze(['BASIC',...a.abilities.map(x=>x.id),...(a.phases??[]).map(x=>x.id)]);
const brand:unique symbol=Symbol('choice-progression-private');
export type ChoiceEngineAuthority=Readonly<{readonly [brand]:true}>;
interface Scope{readonly digest:string;readonly profiles:ReadonlyMap<string,ChannelProfile>}
const issued=new WeakMap<object,Scope>();
const get=(nodes:Nodes,key:string)=>nodes[key]??0;
const mult=(nodes:Nodes,key:string)=>1+get(nodes,key)/10000;
/** The constellation authors accuracy and evasion in basis points of hit
 * chance; the engine resolves both as ratings over an accuracy scale of 1400,
 * so 100 bps (one percentage point) is 14 rating. The Flat keys are the same
 * stats already in rating. */
const rating=(nodes:Nodes,stat:'accuracy'|'evasion')=>get(nodes,stat+'Flat')+get(nodes,stat+'Bps')*1400/10000;
/** Keystones are authored with one penalty each (-2% Speed, -2 Armor, -200 bps
 * Shield Strength and so on). A penalty takes a stat to zero and no further:
 * a character with no Speed to lose simply has none, exactly as the hunt lane's
 * treeSpeedDeltaV2 floors it. Without the floor a legally saved keystone
 * drives the stat negative and the encounter's final-stat boundary refuses
 * the whole fight. */
const floor=(n:number)=>Math.max(0,n);
function applyStats(actor:CombatantDefinition,nodes:Nodes):CombatantDefinition{
 if(!Object.keys(nodes).length)return actor;
 const s=actor.stats;
 if(actor.tags?.includes(SIMPLIFIED_STAT_TAG_V2)){
  const meta=actor.combatV2,t=meta?.simplifiedStatTotalsQA,e=meta?.equipmentEffects;
  if(process.env.NODE_ENV==='production'||!actor.id.startsWith('QA_PLAYER_')||!meta||!t||!e)return fail('simplified_actor_scope');
  if(e.evasionPp!==simplifiedSpeedProjectionQA(t.speed).evasionPp||e.abilityDamagePct!==t.abilityPower||e.forgeHealingPowerPct!==t.abilityPower||e.shieldStrengthPct!==0)return fail('simplified_actor_projection');
  // Existing authenticated selection and original per-channel ceilings
  // remain unchanged; each earned node contributes once. Conversion
  // matches the provisional permanent skill-tree ratio (14 rating = 1%).
  const round=(n:number)=>Math.round(n*100000)/100000;
  const speed=round(floor(t.speed+get(nodes,'hasteBps')/10000+rating(nodes,'evasion')/1400));
  const abilityPower=round(floor(t.abilityPower+(get(nodes,'shieldStrengthBps')+get(nodes,'healingPowerBps'))/10000));
  if(abilityPower>1)return fail('simplified_output_cap');
  const projected=simplifiedSpeedProjectionQA(speed),prior=simplifiedSpeedProjectionQA(t.speed);
  return {...actor,stats:{...s,maxHp:Math.max(1,(s.maxHp+get(nodes,'maxHpFlat'))*mult(nodes,'maxHpBps')),attackPower:floor(s.attackPower+get(nodes,'attackFlat')),
   defense:floor(s.defense+get(nodes,'defenseFlat'))*mult(nodes,'defenseBps'),healingPower:floor(s.healingPower+get(nodes,'healingPowerFlat')),
   accuracy:floor(s.accuracy+rating(nodes,'accuracy')),critChance:get(nodes,'critChanceBps')>0?Math.min(.75,s.critChance+get(nodes,'critChanceBps')/10000):s.critChance,critMultiplier:Math.max(1,s.critMultiplier+get(nodes,'critDamageBps')/10000),
   haste:round(floor(s.haste+projected.haste-prior.haste))},
   combatV2:{...meta,simplifiedStatTotalsQA:{speed,abilityPower},equipmentEffects:{...e,
    wardPp:Math.min(1,floor(e.wardPp+get(nodes,'wardBps')/10000)),penetrationPp:Math.min(1,floor(e.penetrationPp+get(nodes,'penetrationBps')/10000)),evasionPp:projected.evasionPp,abilityDamagePct:abilityPower,forgeHealingPowerPct:abilityPower}}};
 }
 return {...actor,stats:{...s,maxHp:Math.max(1,(s.maxHp+get(nodes,'maxHpFlat'))*mult(nodes,'maxHpBps')),attackPower:floor(s.attackPower+get(nodes,'attackFlat')),defense:floor(s.defense+get(nodes,'defenseFlat'))*mult(nodes,'defenseBps'),healingPower:floor(s.healingPower+get(nodes,'healingPowerFlat'))*mult(nodes,'healingPowerBps'),accuracy:floor(s.accuracy+rating(nodes,'accuracy')),evasion:floor(s.evasion+rating(nodes,'evasion')),critChance:get(nodes,'critChanceBps')>0?Math.min(.75,s.critChance+get(nodes,'critChanceBps')/10000):s.critChance,critMultiplier:Math.max(1,s.critMultiplier+get(nodes,'critDamageBps')/10000),haste:floor(s.haste+get(nodes,'hasteBps')/10000)},
  // Ward and shield modifiers combine with the existing verified equipment
  // effects in the same channel, rather than installing a second Ward pass.
  combatV2:{...actor.combatV2!,equipmentEffects:{
   accuracyPp:0,evasionPp:0,hexPotencyPct:0,
   ...actor.combatV2?.equipmentEffects,
   wardPp:Math.min(1,floor((actor.combatV2?.equipmentEffects?.wardPp??0)+get(nodes,'wardBps')/10000)),
   penetrationPp:Math.min(1,floor((actor.combatV2?.equipmentEffects?.penetrationPp??0)+get(nodes,'penetrationBps')/10000)),
   shieldStrengthPct:floor((actor.combatV2?.equipmentEffects?.shieldStrengthPct??0)+get(nodes,'shieldStrengthBps')/10000),
  }}};
}
export function prepareChoiceEncounterV2(input:CombatInput,players:readonly ChoicePlayerSource[],enemies:readonly ChoiceEnemySource[],
 verify:(original:CombatInput,playerSources:readonly ChoicePlayerSource[],enemySources:readonly ChoiceEnemySource[],compiledDigest:string,gear:readonly ElementalGearEvidenceV2[],effectDigest:string)=>boolean,
 gear:readonly ElementalGearEvidenceV2[]=[],
):{input:CombatInput;authority:ChoiceEngineAuthority}{
 if(typeof verify!=='function'||!input||!Array.isArray(input.players)||!Array.isArray(input.enemies)||!input.players.length||!input.enemies.length||
 input.initialPlayerState&&Object.keys(input.initialPlayerState).length>0||input.enemyDamageProfile!==undefined||!Array.isArray(players)||!Array.isArray(enemies)||players.length!==input.players.length||enemies.length!==input.enemies.length)fail('complete_new_encounter_required');
 const ids=[...input.players,...input.enemies].map(a=>a.id);
 if(ids.some(x=>!id(x))||new Set(ids).size!==ids.length)fail('actor_identity');
 const profiles=new Map<string,ChannelProfile>(),characters=new Set<string>();
 if(!Array.isArray(gear)||gear.some(g=>!isCompiledElementalGearV2(g))||new Set(gear.map(g=>g.actorId)).size!==gear.length||gear.some(g=>!players.some(p=>p.actorId===g.actorId&&p.characterId===g.characterId)))fail('gear_identity');
 const compiled=input.players.map(a=>{
  const matches=players.filter(p=>p.actorId===a.id);const p=matches[0];
  if(matches.length!==1||!p||!id(p.accountId)||!id(p.characterId)||characters.has(p.characterId)||!Number.isSafeInteger(p.revision)||p.revision<1||a.team!=='players'||a.combatV2?.version!==2||
   !Object.hasOwn(CLASS_ROLES_V2,p.classId)||a.role!==CLASS_ROLES_V2[p.classId]||a.classId!==CLASS_NAMES_V2[p.classId]&&a.classId!==p.classId||a.level!==p.level)fail('player_source');
  characters.add(p.characterId);
  if(p.policyVersion!==CHOICE_POLICY_VERSION)fail('policy_version');
  if(p.treeLevel!==undefined&&(!Number.isSafeInteger(p.treeLevel)||p.treeLevel<1))fail('player_source');
  const treeLevel=p.treeLevel??p.level;
  const nodes:Nodes=compileConstellationV2(p.classId,treeLevel,p.selectedNodeIds);
  // Same selection, compiled through the stat path first: a build the stat
  // compiler rejects has already thrown, so it can grant no family either.
  const effectFamilies=compileConstellationEffectFamiliesV2(p.classId,treeLevel,p.selectedNodeIds);
  const outgoing:Partial<Record<Channel,number>>={},resistance:Partial<Record<Channel,number>>={};
  const equipment=gear.find(g=>g.actorId===a.id);
  for(const ch of channels){
   outgoing[ch]=ch==='physical'?get(nodes,ch+'DamageBps'):Math.min(COMBINED_ELEMENTAL_DAMAGE_CAP_BPS,get(nodes,ch+'DamageBps')+(equipment?.outgoing[ch as Element]??0));
   resistance[ch]=ch==='physical'?0:Math.min(COMBINED_ELEMENTAL_RESISTANCE_CAP_BPS,get(nodes,ch+'ResistanceBps')+(equipment?.resistance[ch as Element]??0));
  }
  profiles.set(a.id,Object.freeze({outgoing:Object.freeze(outgoing),resistance:Object.freeze(resistance),damageReductionBps:get(nodes,'damageReductionBps'),retaliationBps:get(nodes,'retaliationBps'),ordinaryIds:ordinaryIds(a),effectFamilies,effectGrade:KEYSTONE_EFFECT_GRADE_V2}));
  return applyStats(a,nodes);
 });
 for(const a of input.enemies){
  const matches=enemies.filter(e=>e.actorId===a.id),e=matches[0];
  if(matches.length!==1||!e||a.team!=='enemies'||!id(e.kitId)||!Number.isSafeInteger(e.revision)||e.revision<1||!e.resistanceBps||Object.entries(e.resistanceBps).some(([k,v])=>!channels.includes(k as Channel)||k==='physical'||typeof v!=='number'||!Number.isSafeInteger(v)||v< -2000||v>3000))fail('enemy_source');
  profiles.set(a.id,Object.freeze({outgoing:Object.freeze({}),resistance:Object.freeze({...e.resistanceBps}),damageReductionBps:0,retaliationBps:0,ordinaryIds:ordinaryIds(a),effectFamilies:NO_FAMILIES,effectGrade:KEYSTONE_EFFECT_GRADE_V2}));
 }
 const final={...input,players:compiled},digest=enemyV2SnapshotDigest(final);
 const effectDigest=enemyV2SnapshotDigest({version:CHOICE_POLICY_VERSION,players,enemies,gear,profiles:[...profiles.entries()]});
 let verified=false;try{verified=verify(input,players,enemies,digest,gear,effectDigest)===true;}catch{}
 if(!verified)fail('unverified_source');
 // Scope freezes the compiled digest and derived values, not mutable client input.
 const token=Object.freeze({[brand]:true}) as ChoiceEngineAuthority;
 issued.set(token,Object.freeze({digest,profiles}));return {input:final,authority:token};
}
export function authorizeChoiceEngineV2(input:CombatInput,token?:ChoiceEngineAuthority):ReadonlyMap<string,ChannelProfile>{
 if(token===undefined)return new Map();
 const scope=token&&issued.get(token);
 if(!scope||scope.digest!==enemyV2SnapshotDigest(input))return fail('invalid_authority');
 return new Map(scope.profiles);
}
/** Keystone effect families an authorized actor's build grants, sorted, each
 * one copy at KEYSTONE_EFFECT_GRADE_V2. Reads only the frozen token scope. */
export function choiceEffectFamiliesV2(profiles:ReadonlyMap<string,ChannelProfile>,actorId:string):{readonly families:readonly string[];readonly grade:typeof KEYSTONE_EFFECT_GRADE_V2}{
 return {families:profiles.get(actorId)?.effectFamilies??NO_FAMILIES,grade:KEYSTONE_EFFECT_GRADE_V2};
}
export function choiceDamageMultiplierV2(profiles:ReadonlyMap<string,ChannelProfile>,sourceId:string,targetId:string,type:DamageType|undefined,abilityId:string):number{
 // Use exact original ability/phase IDs from the frozen source, not a broad
 // V2_ prefix: genuine enemy abilities may start V2_ENEMY_. Generated
 // counters, gems and other secondary effects never appear in this list.
 const profile=profiles.get(sourceId);
 if(!profile?.ordinaryIds.includes(abilityId)||abilityId.startsWith('V2_CAPSTONE')||abilityId.startsWith('V2_PASSIVE')||abilityId.startsWith('V2_COUNTER')||abilityId.startsWith('V2_EQUIPMENT')||abilityId.startsWith('GEM_')||abilityId.startsWith('COMPANION_'))return 1;
 // Untyped ordinary authored damage already uses physical mitigation and
 // bypasses Ward. Give it the same passive treatment as explicit physical.
 const resolved=type??'physical';
 if(!channels.includes(resolved as Channel))return 1;
 const ch=resolved as Channel;
 return (1+(profiles.get(sourceId)?.outgoing[ch]??0)/10000)*(1-(profiles.get(targetId)?.resistance[ch]??0)/10000)*(1-(profiles.get(targetId)?.damageReductionBps??0)/10000);
}
