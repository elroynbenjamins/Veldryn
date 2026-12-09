/** Private 2.0 choice progression. Nothing here mounts a route or verifies real DB ownership. */
import policy from './choice-progression-policy.json';
import {CONSTELLATION_POLICY_VERSION_V2,compileConstellationV2} from './stat-tree-constellation-authority';
import {SIMPLIFIED_STAT_TAG_V2,simplifiedSpeedProjectionQA} from './simplified-speed-policy';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import type {CombatInput,CombatantDefinition,DamageType} from '../types';
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import {CLASS_NAMES_V2} from './skill-catalog';
import {normalizeCombatInput,ROOTBOUND_ROLE_REFERENCES} from '../../coop/normalization';
import type {PersistentActorState} from '../types';
import {applyWorldBossStartingHpReviewV2,createWorldBossGuardRuntimeReviewV2,deriveWorldBossPreparationReviewV2,type WorldBossPreparationReviewV2,type WorldBossGuardPortReviewV2} from './world-boss-preparation-review';
import {COMBINED_ELEMENTAL_DAMAGE_CAP_BPS,COMBINED_ELEMENTAL_RESISTANCE_CAP_BPS,isCompiledElementalGearV2,type ElementalGearEvidenceV2,type Element} from './choice-elemental-equipment';
export const CHOICE_POLICY_VERSION=policy.version;
const channels=['physical','fire','ice','shadow','arcane','nature'] as const;
type Channel=typeof channels[number];
type ChannelMap=Readonly<Partial<Record<Channel,number>>>;
type Nodes=Readonly<Record<string,number>>;

const caps:Readonly<Record<string,number>>=Object.freeze({...policy.caps});

const fail=(reason:string):never=>{throw Error('combat_v2_choice_'+reason);};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
interface ClassTreeProfile{readonly name:string;readonly paths:readonly string[];readonly roots:readonly string[];readonly rotationSpokes:number;readonly overrides:Readonly<Record<string,{stat:string;amount:number;kind?:string;name?:string;tradeoff?:{stat:string;amount:number}}>>;readonly links:readonly (readonly string[])[]}
const profiles:Readonly<Record<ClassIdV2,ClassTreeProfile>>=policy.classTrees;
type LocalNode=typeof policy.nodes[number]&{name?:string;tradeoff?:{stat:string;amount:number}};
const scopedId=(cls:ClassIdV2,localId:string)=>cls+':'+localId;
/** One immutable, class-owned graph. Common lattice is content reuse, not a shared player tree. */
export function classChoiceTreeV2(classId:ClassIdV2){
 if(!Object.hasOwn(CLASS_ROLES_V2,classId))return fail('budget_or_class');
 const profile=profiles[classId],local=new Map<string,LocalNode>(policy.nodes.map(n=>[n.id,{...n,...profile.overrides[n.id],neighbors:[...n.neighbors]}]));
 // A keystone is one larger bonus paid for with one authored penalty.
 for(const n of local.values()){
  const t=n.tradeoff;
  if(!Object.hasOwn(caps,n.stat)||!Number.isSafeInteger(n.amount)||n.amount<=0||(n.kind==='keystone')!==Boolean(t)||
   t&&(!Object.hasOwn(caps,t.stat)||t.stat===n.stat||!Number.isSafeInteger(t.amount)||t.amount>=0||t.amount< -1000))return fail('invalid_class_tree');
 }
 for(const [a,b] of profile.links){
  const one=local.get(a),two=local.get(b);
  if(!one||!two||a===b||one.neighbors.includes(b)||two.neighbors.includes(a))return fail('invalid_class_tree');
  one.neighbors.push(b);two.neighbors.push(a);
 }
 const nodes=Object.freeze([...local.values()].map(n=>Object.freeze({...n,id:scopedId(classId,n.id),spoke:(n.spoke+profile.rotationSpokes)%36,neighbors:Object.freeze(n.neighbors.map(v=>scopedId(classId,v)))})));
 return Object.freeze({classId,version:CHOICE_POLICY_VERSION,name:profile.name,paths:Object.freeze([...profile.paths]),roots:Object.freeze(profile.roots.map(v=>scopedId(classId,v))),nodes});
}
const classTrees=new Map((Object.keys(CLASS_ROLES_V2) as ClassIdV2[]).map(cls=>{
 const tree=classChoiceTreeV2(cls);
 return [cls,{tree,map:new Map(tree.nodes.map(n=>[n.id,n]))}] as const;
}));
export function compileChoiceNodesV2(classId:ClassIdV2,level:number,selected:readonly string[]):Nodes{
 if(!Object.hasOwn(CLASS_ROLES_V2,classId)||!Number.isSafeInteger(level)||level<1||level>100||!Array.isArray(selected)||selected.length>level-1)fail('budget_or_class');
 const {tree,map}=classTrees.get(classId)!;
 const ids=new Set(selected);
 if(ids.size!==selected.length||selected.some(n=>typeof n!=='string'||!map.has(n)))fail('node_identity');
 const reached=new Set<string>(),pending=tree.roots.filter(n=>ids.has(n));
 while(pending.length){const n=pending.pop()!;if(reached.has(n))continue;reached.add(n);for(const other of map.get(n)!.neighbors)if(ids.has(other)&&!reached.has(other))pending.push(other);}
 if(reached.size!==ids.size)fail('disconnected_nodes');
 const result:Record<string,number>=Object.create(null);
 // Sum first, cap once: a keystone penalty must not depend on selection order.
 for(const n of ids){const row=map.get(n)!;result[row.stat]=(result[row.stat]??0)+row.amount;if(row.tradeoff)result[row.tradeoff.stat]=(result[row.tradeoff.stat]??0)+row.tradeoff.amount;}
 for(const k of Object.keys(result))result[k]=Math.min(caps[k],result[k]);
 return Object.freeze(result);
}
/** Version-specific compiler: old review rows never silently become new nodes. */
export function compileVersionedChoiceNodesV2(version:string,classId:ClassIdV2,level:number,selected:readonly string[]):Nodes{
 if(version===CONSTELLATION_POLICY_VERSION_V2)return compileConstellationV2(classId,level,selected);
 if(version===CHOICE_POLICY_VERSION)return compileChoiceNodesV2(classId,level,selected);
 return fail('policy_version');
}
export interface ChoicePlayerSource{
 readonly actorId:string;readonly accountId:string;readonly characterId:string;
 readonly classId:ClassIdV2;readonly level:number;readonly revision:number;
 readonly selectedNodeIds:readonly string[];
 readonly policyVersion:string;
}
export interface ChoiceEnemySource{
 readonly actorId:string;readonly kitId:string;readonly revision:number;
 readonly resistanceBps:ChannelMap;
}
interface ChannelProfile{readonly outgoing:ChannelMap;readonly resistance:ChannelMap;readonly damageReductionBps:number;readonly retaliationBps:number;readonly permanentIncomingMultiplier?:number;readonly ordinaryIds:readonly string[]}
const ordinaryIds=(a:CombatantDefinition)=>Object.freeze(['BASIC',...a.abilities.map(x=>x.id),...(a.phases??[]).map(x=>x.id)]);
const brand:unique symbol=Symbol('choice-progression-private');
export type ChoiceEngineAuthority=Readonly<{readonly [brand]:true}>;
interface Scope{readonly digest:string;readonly profiles:ReadonlyMap<string,ChannelProfile>}
const issued=new WeakMap<object,Scope>();
const get=(nodes:Nodes,key:string)=>nodes[key]??0;
const mult=(nodes:Nodes,key:string)=>1+get(nodes,key)/10000;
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
  const speed=round(t.speed+get(nodes,'hasteBps')/10000+get(nodes,'evasionFlat')/1400);
  const abilityPower=round(t.abilityPower+(get(nodes,'shieldStrengthBps')+get(nodes,'healingPowerBps'))/10000);
  if(abilityPower<0||abilityPower>1)return fail('simplified_output_cap');
  const projected=simplifiedSpeedProjectionQA(speed),prior=simplifiedSpeedProjectionQA(t.speed);
  return {...actor,stats:{...s,maxHp:(s.maxHp+get(nodes,'maxHpFlat'))*mult(nodes,'maxHpBps'),attackPower:s.attackPower+get(nodes,'attackFlat'),
   defense:(s.defense+get(nodes,'defenseFlat'))*mult(nodes,'defenseBps'),healingPower:s.healingPower+get(nodes,'healingPowerFlat'),
   accuracy:s.accuracy+get(nodes,'accuracyFlat'),critChance:get(nodes,'critChanceBps')>0?Math.min(.75,s.critChance+get(nodes,'critChanceBps')/10000):s.critChance,critMultiplier:Math.max(1,s.critMultiplier+get(nodes,'critDamageBps')/10000),
   haste:round(s.haste+projected.haste-prior.haste)},
   combatV2:{...meta,simplifiedStatTotalsQA:{speed,abilityPower},equipmentEffects:{...e,
    wardPp:Math.min(1,e.wardPp+get(nodes,'wardBps')/10000),penetrationPp:Math.min(1,e.penetrationPp+get(nodes,'penetrationBps')/10000),evasionPp:projected.evasionPp,abilityDamagePct:abilityPower,forgeHealingPowerPct:abilityPower}}};
 }
 return {...actor,stats:{...s,maxHp:(s.maxHp+get(nodes,'maxHpFlat'))*mult(nodes,'maxHpBps'),attackPower:s.attackPower+get(nodes,'attackFlat'),defense:(s.defense+get(nodes,'defenseFlat'))*mult(nodes,'defenseBps'),healingPower:(s.healingPower+get(nodes,'healingPowerFlat'))*mult(nodes,'healingPowerBps'),accuracy:s.accuracy+get(nodes,'accuracyFlat'),evasion:s.evasion+get(nodes,'evasionFlat'),critChance:get(nodes,'critChanceBps')>0?Math.min(.75,s.critChance+get(nodes,'critChanceBps')/10000):s.critChance,critMultiplier:Math.max(1,s.critMultiplier+get(nodes,'critDamageBps')/10000),haste:s.haste+get(nodes,'hasteBps')/10000},
  // Ward and shield modifiers combine with the existing verified equipment
  // effects in the same channel, rather than installing a second Ward pass.
  combatV2:{...actor.combatV2!,equipmentEffects:{
   accuracyPp:0,evasionPp:0,hexPotencyPct:0,
   ...actor.combatV2?.equipmentEffects,
   wardPp:Math.min(1,(actor.combatV2?.equipmentEffects?.wardPp??0)+get(nodes,'wardBps')/10000),
   penetrationPp:Math.min(1,(actor.combatV2?.equipmentEffects?.penetrationPp??0)+get(nodes,'penetrationBps')/10000),
   shieldStrengthPct:(actor.combatV2?.equipmentEffects?.shieldStrengthPct??0)+get(nodes,'shieldStrengthBps')/10000,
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
  const nodes=compileVersionedChoiceNodesV2(p.policyVersion,p.classId,p.level,p.selectedNodeIds);
  const outgoing:Partial<Record<Channel,number>>={},resistance:Partial<Record<Channel,number>>={};
  const equipment=gear.find(g=>g.actorId===a.id);
  for(const ch of channels){
   outgoing[ch]=ch==='physical'?get(nodes,ch+'DamageBps'):Math.min(COMBINED_ELEMENTAL_DAMAGE_CAP_BPS,get(nodes,ch+'DamageBps')+(equipment?.outgoing[ch as Element]??0));
   resistance[ch]=ch==='physical'?0:Math.min(COMBINED_ELEMENTAL_RESISTANCE_CAP_BPS,get(nodes,ch+'ResistanceBps')+(equipment?.resistance[ch as Element]??0));
  }
  const permanentIncomingMultiplier=a.combatV2?.choicePermanentIncomingMultiplier;
  if(permanentIncomingMultiplier!==undefined&&(process.env.NODE_ENV==='production'||!a.tags?.includes('choice-live-equipment-compatibility-v2')||!Number.isFinite(permanentIncomingMultiplier)||permanentIncomingMultiplier<.75||permanentIncomingMultiplier>1))fail('permanent_incoming_scope');
  profiles.set(a.id,Object.freeze({outgoing:Object.freeze(outgoing),resistance:Object.freeze(resistance),damageReductionBps:get(nodes,'damageReductionBps'),retaliationBps:get(nodes,'retaliationBps'),...(permanentIncomingMultiplier===undefined?{}:{permanentIncomingMultiplier}),ordinaryIds:ordinaryIds(a)}));
  return applyStats(a,nodes);
 });
 for(const a of input.enemies){
  const matches=enemies.filter(e=>e.actorId===a.id),e=matches[0];
  if(matches.length!==1||!e||a.team!=='enemies'||!id(e.kitId)||!Number.isSafeInteger(e.revision)||e.revision<1||!e.resistanceBps||Object.entries(e.resistanceBps).some(([k,v])=>!channels.includes(k as Channel)||k==='physical'||typeof v!=='number'||!Number.isSafeInteger(v)||v< -2000||v>3000))fail('enemy_source');
  profiles.set(a.id,Object.freeze({outgoing:Object.freeze({}),resistance:Object.freeze({...e.resistanceBps}),damageReductionBps:0,retaliationBps:0,ordinaryIds:ordinaryIds(a)}));
 }
 const final={...input,players:compiled},digest=enemyV2SnapshotDigest(final);
 const effectDigest=enemyV2SnapshotDigest({version:players.every(p=>p.policyVersion===CHOICE_POLICY_VERSION)?CHOICE_POLICY_VERSION:CONSTELLATION_POLICY_VERSION_V2,players,enemies,gear,profiles:[...profiles.entries()]});
 let verified=false;try{verified=verify(input,players,enemies,digest,gear,effectDigest)===true;}catch{}
 if(!verified)fail('unverified_source');
 // Scope freezes the compiled digest and derived values, not mutable client input.
 const token=Object.freeze({[brand]:true}) as ChoiceEngineAuthority;
 issued.set(token,Object.freeze({digest,profiles}));return {input:final,authority:token};
}
/** Private live-dungeon rehearsal. Apply choices before the EXISTING dungeon
 * normalization so tree and talent stats cannot bypass its soft/hard budgets.
 * Reissue an authority for the exact normalized room and carried HP/cooldowns,
 * never for arbitrary mutated input. Solo authority still rejects carry. */
export type ChoicePartyNormalizationV2={actorId:string;calibrationLevel:number;syncLevel:number};
export function prepareChoicePartyRoomReviewV2(
 input:CombatInput,players:readonly ChoicePlayerSource[],enemies:readonly ChoiceEnemySource[],
 normalization:readonly ChoicePartyNormalizationV2[],carry:Readonly<Record<string,PersistentActorState>>|undefined,
 verify:(proof:{originalDigest:string;compiledDigest:string;effectDigest:string;normalizationDigest:string})=>boolean,reviewOnly=false,
):{input:CombatInput;authority:ChoiceEngineAuthority}{
 if(reviewOnly!==true||process.env.NODE_ENV==='production'||typeof verify!=='function')return fail('party_review_disabled');
 if(input.initialPlayerState!==undefined||input.enemyDamageProfile!==undefined||players.length!==4||normalization.length!==4||
  new Set(players.map(p=>p.accountId)).size!==4||new Set(normalization.map(n=>n.actorId)).size!==4)return fail('party_scope');
 const roles=players.map(p=>CLASS_ROLES_V2[p.classId]);
 if(roles.filter(r=>r==='tank').length!==1||roles.filter(r=>r==='damage').length!==2||roles.filter(r=>r==='support').length!==1||
  new Set(players.filter(p=>CLASS_ROLES_V2[p.classId]==='damage').map(p=>p.classId)).size!==2)return fail('party_roles');
 const originalDigest=enemyV2SnapshotDigest({input,players,enemies,normalization,carry:carry??null});
 let effectDigest='';
 const raw=prepareChoiceEncounterV2(input,players,enemies,(_i,_p,_e,_c,_g,e)=>{effectDigest=e;return true;});
 const profile=issued.get(raw.authority);if(!profile)return fail('party_authority');
 const normalized=raw.input.players.map(actor=>{
  const n=normalization.find(x=>x.actorId===actor.id),source=players.find(p=>p.actorId===actor.id)!;
  const role=CLASS_ROLES_V2[source.classId];
  if(!n||!Number.isInteger(n.calibrationLevel)||n.calibrationLevel<1||n.calibrationLevel>100||
   !Number.isInteger(n.syncLevel)||n.syncLevel<1||n.syncLevel>100)return fail('party_normalization');
  const snapshot={...actor.stats,characterId:source.characterId,classId:CLASS_NAMES_V2[source.classId],role,level:n.calibrationLevel};
  const scaled=normalizeCombatInput(snapshot,actor.abilities,n.syncLevel,ROOTBOUND_ROLE_REFERENCES[role]);
  const s=scaled.snapshot;
  return {...actor,classId:CLASS_NAMES_V2[source.classId],level:scaled.effectiveLevel,abilities:scaled.abilities,
   stats:{...actor.stats,maxHp:s.maxHp,attackPower:s.attackPower,healingPower:s.healingPower,defense:s.defense,accuracy:s.accuracy,evasion:s.evasion}};
 });
 const final:CombatInput={...raw.input,players:normalized};
 if(carry!==undefined){
  if(Object.keys(carry).length!==4)return fail('party_carry_roster');
  for(const actor of normalized){
   const state=carry[actor.id];
   if(!state||!Number.isFinite(state.hp)||state.hp<0||state.hp>actor.stats.maxHp||typeof state.downed!=='boolean'||state.downed!==(state.hp===0)||
    !Number.isFinite(state.basicAttackRemainingMs)||state.basicAttackRemainingMs<0||state.basicAttackRemainingMs>300000||
    !state.cooldownRemainingMs||typeof state.cooldownRemainingMs!=='object'||Array.isArray(state.cooldownRemainingMs)||
    Object.entries(state.cooldownRemainingMs).some(([key,ms])=>!actor.abilities.some(a=>a.id===key)||!Number.isFinite(ms)||ms<0||ms>300000))return fail('party_carry_state');
  }
  final.initialPlayerState=structuredClone(carry);
 }
 const digest=enemyV2SnapshotDigest(final);
 const proof={originalDigest,compiledDigest:digest,effectDigest,normalizationDigest:enemyV2SnapshotDigest(normalization)};
 let verified=false;try{verified=verify(Object.freeze(proof))===true;}catch{}
 if(!verified||enemyV2SnapshotDigest({input,players,enemies,normalization,carry:carry??null})!==originalDigest||enemyV2SnapshotDigest(final)!==digest)return fail('party_unverified_source');
 const token=Object.freeze({[brand]:true}) as ChoiceEngineAuthority;
 issued.set(token,Object.freeze({digest,profiles:profile.profiles}));
 return {input:final,authority:token};
}
/** Rebind only inside the private, digest-pinned dungeon domain adapter.
 * The room pipeline has already applied boons, artifacts, tonic effects,
 * safety AI and companion counters to the once-normalized party. Do not
 * reapply tree or talent stats. Enemies must be the same authored scaled
 * definitions that produced the room profiles. */
export function bindChoicePartyDomainRoomReviewV2(
 baseline:ReturnType<typeof prepareChoicePartyRoomReviewV2>,room:CombatInput,
 verify:(proof:{baselineDigest:string;roomDigest:string})=>boolean,reviewOnly=false,
):ChoiceEngineAuthority{
 if(reviewOnly!==true||process.env.NODE_ENV==='production'||typeof verify!=='function')return fail('party_review_disabled');
 const scope=issued.get(baseline.authority);
 if(!scope||scope.digest!==enemyV2SnapshotDigest(baseline.input)||baseline.input.players.length!==4||room.players.length!==4||
  room.enemyDamageProfile!==undefined||room.seed!==baseline.input.seed||enemyV2SnapshotDigest(room.enemies)!==enemyV2SnapshotDigest(baseline.input.enemies))return fail('party_domain_scope');
 const ids=new Set<string>(),profiles=new Map(scope.profiles);
 for(const actor of room.players){
  const before=baseline.input.players.find(p=>p.id===actor.id);
  if(!before||ids.has(actor.id)||actor.team!==before.team||actor.role!==before.role||actor.classId!==before.classId||actor.level!==before.level||
   enemyV2SnapshotDigest(actor.combatV2)!==enemyV2SnapshotDigest(before.combatV2)||
   actor.abilities.some(a=>!before.abilities.some(b=>a.id===b.id))||
   Object.values(actor.stats).some(v=>typeof v!=='number'||!Number.isFinite(v)))return fail('party_domain_actor');
  ids.add(actor.id);
  const p=profiles.get(actor.id);if(!p)return fail('party_domain_profile');
  profiles.set(actor.id,Object.freeze({...p,ordinaryIds:ordinaryIds(actor)}));
 }
 if(!room.initialPlayerState||Object.keys(room.initialPlayerState).length!==4)return fail('party_domain_carry');
 for(const actor of room.players){
  const c=room.initialPlayerState[actor.id];
  if(!c||!Number.isFinite(c.hp)||c.hp<0||typeof c.downed!=='boolean'||c.downed!==(c.hp===0)||
   !Number.isFinite(c.basicAttackRemainingMs)||c.basicAttackRemainingMs<0||!c.cooldownRemainingMs||
   Object.entries(c.cooldownRemainingMs).some(([k,v])=>!baseline.input.players.find(p=>p.id===actor.id)!.abilities.some(a=>a.id===k)||!Number.isFinite(v)||v<0))return fail('party_domain_carry');
 }
 const digest=enemyV2SnapshotDigest(room),proof={baselineDigest:scope.digest,roomDigest:digest};
 let verified=false;try{verified=verify(Object.freeze(proof))===true;}catch{}
 if(!verified||enemyV2SnapshotDigest(room)!==digest)return fail('party_domain_unverified');
 const token=Object.freeze({[brand]:true}) as ChoiceEngineAuthority;
 issued.set(token,Object.freeze({digest,profiles}));return token;
}
/** Q-Mode has exactly one owned choice actor. Legacy Echo/NPC definitions
 * remain frozen and do not acquire another account's private tree authority.
 * The controller is compiled once, then normalized using the live host policy. */
export function prepareChoiceQModeControllerReviewV2(actor:CombatantDefinition,source:ChoicePlayerSource,
 enemies:CombatantDefinition[],enemySources:readonly ChoiceEnemySource[],seed:string,calibrationLevel:number,syncLevel:number,visibleLevel:number|undefined,reviewOnly=false){
 if(reviewOnly!==true||process.env.NODE_ENV==='production')return fail('qmode_review_disabled');
 const raw=prepareChoiceEncounterV2({players:[actor],enemies,seed},[source],enemySources,()=>true);
 const chosen=raw.input.players[0],role=CLASS_ROLES_V2[source.classId];
 const scaled=normalizeCombatInput({...chosen.stats,characterId:source.characterId,classId:CLASS_NAMES_V2[source.classId],role,level:calibrationLevel},chosen.abilities,syncLevel,ROOTBOUND_ROLE_REFERENCES[role],undefined,visibleLevel);
 const s=scaled.snapshot;
 const controller={...chosen,classId:CLASS_NAMES_V2[source.classId],level:scaled.effectiveLevel,abilities:scaled.abilities,stats:{...chosen.stats,maxHp:s.maxHp,attackPower:s.attackPower,healingPower:s.healingPower,defense:s.defense,accuracy:s.accuracy,evasion:s.evasion}};
 return {controller,raw};
}
/** A trusted Q-Mode domain owns the complete frozen party and applies normal
 * room modifiers before invoking this port. Only the controller has earned
 * choices; legacy allies get neutral channel profiles, preserving the
 * controller's mitigation against ordinary authored hits. */
export function bindChoiceQModeRoomReviewV2(raw:ReturnType<typeof prepareChoiceEncounterV2>,room:CombatInput,frozenParty:readonly CombatantDefinition[],controllerId:string,
 verify:(proof:{roomDigest:string;partyDigest:string})=>boolean,reviewOnly=false):ChoiceEngineAuthority{
 if(reviewOnly!==true||process.env.NODE_ENV==='production'||typeof verify!=='function')return fail('qmode_review_disabled');
 const scope=issued.get(raw.authority);
 if(!scope||scope.digest!==enemyV2SnapshotDigest(raw.input)||raw.input.players.length!==1||raw.input.players[0].id!==controllerId||
  room.enemyDamageProfile!=='qmode-v1'||room.seed!==raw.input.seed||enemyV2SnapshotDigest(room.enemies)!==enemyV2SnapshotDigest(raw.input.enemies)||
  room.players.length!==4||frozenParty.length!==4||!room.initialPlayerState||Object.keys(room.initialPlayerState).length!==4)return fail('qmode_scope');
 const ids=new Set<string>(),profiles=new Map(scope.profiles);
 for(const actor of room.players){
  const before=frozenParty.find(a=>a.id===actor.id);
  if(!before||ids.has(actor.id)||actor.team!=='players'||actor.role!==before.role||actor.classId!==before.classId||actor.level!==before.level||
   enemyV2SnapshotDigest(actor.combatV2??null)!==enemyV2SnapshotDigest(before.combatV2??null)||actor.abilities.some(a=>!before.abilities.some(b=>a.id===b.id))||
   Object.values(actor.stats).some(v=>typeof v!=='number'||!Number.isFinite(v))||(actor.id!==controllerId&&actor.combatV2!==undefined))return fail('qmode_actor');
  ids.add(actor.id);
  const c=room.initialPlayerState[actor.id];
  if(!c||!Number.isFinite(c.hp)||c.hp<0||typeof c.downed!=='boolean'||c.downed!==(c.hp===0)||!Number.isFinite(c.basicAttackRemainingMs)||c.basicAttackRemainingMs<0||
   !c.cooldownRemainingMs||Object.entries(c.cooldownRemainingMs).some(([k,v])=>!before.abilities.some(a=>a.id===k)||!Number.isFinite(v)||v<0))return fail('qmode_carry');
  const p=profiles.get(actor.id);
  if(actor.id===controllerId&&!p)return fail('qmode_controller');
  profiles.set(actor.id,Object.freeze(p?{...p,ordinaryIds:ordinaryIds(actor)}:{outgoing:Object.freeze({}),resistance:Object.freeze({}),damageReductionBps:0,retaliationBps:0,ordinaryIds:ordinaryIds(actor)}));
 }
 const roles=room.players.map(a=>a.role);
 if(roles.filter(r=>r==='tank').length!==1||roles.filter(r=>r==='damage').length!==2||roles.filter(r=>r==='support').length!==1||
  new Set(room.players.filter(a=>a.role==='damage').map(a=>a.classId?.toUpperCase().replace(/ /g,'_'))).size!==2)return fail('qmode_roles');
 const digest=enemyV2SnapshotDigest(room),partyDigest=enemyV2SnapshotDigest(frozenParty);
 let verified=false;try{verified=verify(Object.freeze({roomDigest:digest,partyDigest}))===true;}catch{}
 if(!verified||enemyV2SnapshotDigest(room)!==digest||enemyV2SnapshotDigest(frozenParty)!==partyDigest)return fail('qmode_unverified');
 const token=Object.freeze({[brand]:true}) as ChoiceEngineAuthority;issued.set(token,Object.freeze({digest,profiles}));return token;
}
/** Exact combined choice + World Boss preparation scope. Independent
 * equipment authority remains mandatory. Never authorize general mixing. */
const choiceWorldBossGuards=new WeakMap<object,{digest:string;port:WorldBossGuardPortReviewV2}>();
export function prepareChoiceWorldBossReviewV2(input:CombatInput,sources:readonly ChoicePlayerSource[],accountId:string,preparation:WorldBossPreparationReviewV2,reviewOnly=false){
 if(reviewOnly!==true||process.env.NODE_ENV==='production'||!id(accountId)||input.players.length<1||input.players.length>3||
  sources.length!==input.players.length||sources.some(s=>s.accountId!==accountId)||input.enemies.length!==1||
  !input.enemies[0].boss||input.enemies[0].id!==preparation?.bossId||input.tickMs!==100||
  !Number.isSafeInteger(input.maxDurationMs)||input.maxDurationMs!<1000||input.maxDurationMs!>180000||
  input.initialPlayerState!==undefined||input.enemyDamageProfile!==undefined)return fail('world_boss_scope');
 const effects=deriveWorldBossPreparationReviewV2(preparation,preparation);
 const raw=prepareChoiceEncounterV2(input,sources,[{actorId:input.enemies[0].id,kitId:input.enemies[0].id,revision:1,resistanceBps:{}}],()=>true);
 const scope=issued.get(raw.authority);if(!scope)return fail('world_boss_authority');
 // Camp starting HP applies AFTER tree and equipment exactly once.
 const final=structuredClone(applyWorldBossStartingHpReviewV2(raw.input,effects));
 const digest=enemyV2SnapshotDigest(final),guardRuntime=createWorldBossGuardRuntimeReviewV2(preparation.bossId,effects);
 const token=Object.freeze({[brand]:true}) as ChoiceEngineAuthority;
 issued.set(token,Object.freeze({digest,profiles:scope.profiles}));
 Object.freeze(guardRuntime.port);
 choiceWorldBossGuards.set(token,Object.freeze({digest,port:guardRuntime.port}));
 return {input:final,authority:token,guardRuntime,unpreparedPlayers:raw.input.players};
}
export function isChoiceWorldBossGuardReviewV2(input:CombatInput,token:ChoiceEngineAuthority,port:WorldBossGuardPortReviewV2):boolean{
 if(process.env.NODE_ENV==='production')return false;
 const scope=choiceWorldBossGuards.get(token);
 return !!scope&&scope.port===port&&scope.digest===enemyV2SnapshotDigest(input);
}
export function authorizeChoiceEngineV2(input:CombatInput,token?:ChoiceEngineAuthority):ReadonlyMap<string,ChannelProfile>{
 if(token===undefined)return new Map();
 const scope=token&&issued.get(token);
 if(!scope||scope.digest!==enemyV2SnapshotDigest(input))return fail('invalid_authority');
 return new Map(scope.profiles);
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
