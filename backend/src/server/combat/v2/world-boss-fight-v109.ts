/**
 * Hidden World Boss V109 — one attempt on the shared Combat 2.0 engine for
 * ANY server-compiled characters.
 *
 * Until V109 the fight lived in a test harness that could only build the
 * synthetic ten-slot fixture. This module takes compiled characters as input
 * (class build, equipment runtime, verified receipt port), so the fixture and
 * a player's saved characters go through the very same code:
 *
 *   roster source  ->  fight (full party + every smaller subset)  ->  result + replay
 *
 * A character is "compiled" by the Combat 2.0 build compiler from server
 * data only. That compiler does not exist for live saves yet (Combat 2.0 and
 * Equipment 2.0 are unreleased); `WorldBossRosterSourceV109` is the one port
 * it has to implement. Nothing here is live.
 */
import type {CombatEvent,CombatInput,CombatantDefinition} from '../types';
import {makeWorldBossWarCampSnapshotV11,type WorldBossWarCampLevelsV11} from '../world-boss-war-camp-v11';
import {CLASS_ROLES_V2} from './build-contract';
import {compileExactEquipmentTraitSourceV2,type TrustedEquipmentTraitReceiptPortV2} from './equipment-trait-exact-copy-adapter';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import type {VerifiedSkillBuildV2} from './skill-effects';
import {simulateWorldBossSharedEngineReviewV2,type TrustedEquipmentRuntimeV2,type WorldBossSharedPreviewBindingV2,
 type WorldBossSharedRosterReviewV2} from './unified-equipment-encounter';
import {buildWorldBossAuthoredReviewV2,type WorldBossReviewId,type WorldBossReviewPhase} from './world-boss-authored-review';
import {WORLD_BOSS_ATTEMPT_DURATION_MS_V108,WORLD_BOSS_BALANCE_VERSION_V108,WORLD_BOSS_MAX_ROSTER_V108,WORLD_BOSS_TICK_MS_V108,
 worldBossGuardMaxV108,worldBossLocalProfileV108,worldBossMitigationConstantV108,type WorldBossRoleV108} from './world-boss-balance-v108';
import type {WorldBossReviewTactic} from './world-boss-preparation-review';
import type {PointCampSnapshotV123} from './world-boss-point-snapshot-v123';
import {WORLD_BOSS_MECHANICS_VERSION_V119,type WorldBossMechanicsVersionV119} from './world-boss-mechanics-v119';
import type {WorldBossFightResultV108} from './world-boss-season-v108';
import type {WorldBossFightRequestV109,WorldBossFrozenRosterV109,WorldBossPortsV109} from './world-boss-service-v109';

export const WORLD_BOSS_FIGHT_V109_LIVE=false as const;
export const WORLD_BOSS_CONTENT_VERSION_V109='wb_content_v108' as const;

/** One character exactly as the Combat 2.0 compiler produced it from server data. */
export interface WorldBossCompiledCharacterV109{
 readonly actor:CombatantDefinition;
 readonly build:VerifiedSkillBuildV2;
 readonly runtime:TrustedEquipmentRuntimeV2;
 /** Verified equipment receipts; `accountId` must be the attacking account. */
 readonly port:TrustedEquipmentTraitReceiptPortV2;
 /** Name shown on the fight screen; defaults to the actor's name. */
 readonly displayName?:string;
 /** Actual frozen snapshot provenance; legacy QA fixtures omit these. */
 readonly sourceRevision?:number;readonly sourceHash?:string;
 readonly choiceEvidence?:import('./world-boss-roster-live-v110').WorldBossChoiceEvidenceV114;
 readonly canonicalEquipment?:import('./world-boss-canonical-equipment-v116').WorldBossCanonicalEquipmentV116;
}
export interface WorldBossFightInputV109{
 readonly bossId:WorldBossReviewId;readonly phase:WorldBossReviewPhase;
 readonly worldRemainingBps?:number;
 readonly mechanicsVersion?:WorldBossMechanicsVersionV119;
 readonly characters:readonly WorldBossCompiledCharacterV109[];
 readonly seed:string;readonly accountId:string;readonly eventId:string;readonly attempt:number;
 readonly reservationId?:string;
 readonly tactic?:WorldBossReviewTactic;
 readonly camp?:WorldBossWarCampLevelsV11;
 readonly pointCamp?:PointCampSnapshotV123;
 /** Balance sweeps only. The service never passes these. */
 readonly pressure?:number;readonly durationMs?:number;readonly guardMax?:number;
}
const fail=(code:string):never=>{throw Error('world_boss_v109_'+code);};
const roleOf=(c:WorldBossCompiledCharacterV109)=>CLASS_ROLES_V2[c.build.verified.classId] as WorldBossRoleV108;

export function fightWorldBossRosterV109(input:WorldBossFightInputV109){
 const {bossId,phase,characters,accountId,eventId}=input;
 if(!Array.isArray(characters)||characters.length<1||characters.length>WORLD_BOSS_MAX_ROSTER_V108||
  new Set(characters.map(c=>c.actor.id)).size!==characters.length||
  new Set(characters.map(c=>c.runtime.characterId)).size!==characters.length)fail('invalid_fight_roster');
 if(characters.some(c=>c.port.accountId!==accountId||c.runtime.actorId!==c.actor.id))fail('foreign_character');
 const builds=characters.map(c=>c.build),runtime=characters.map(c=>c.runtime);
 const sources=characters.map(c=>compileExactEquipmentTraitSourceV2(c.build,c.runtime,c.port));
 const traitPorts=characters.map((c,i)=>({...c.port,verifyPersisted:(rs:readonly typeof sources[number][],digest:string)=>
  rs.length===1&&enemyV2SnapshotDigest(rs[0])===enemyV2SnapshotDigest(sources[i])&&/^[a-f0-9]{64}$/.test(digest)}));
 const guardMax=input.guardMax??worldBossGuardMaxV108(bossId,characters.length);
 if(input.mechanicsVersion!==undefined&&input.mechanicsVersion!==WORLD_BOSS_MECHANICS_VERSION_V119)return fail('unknown_mechanics_version');
 const boss=buildWorldBossAuthoredReviewV2({...worldBossLocalProfileV108(bossId,phase,characters.length,input.pressure??1),
  ...(input.mechanicsVersion?{mechanics:{version:input.mechanicsVersion,guardMax}}:{})}).definition;
 const combatInput:CombatInput={seed:input.seed,players:characters.map(c=>c.actor),enemies:[boss],
  maxDurationMs:input.durationMs??WORLD_BOSS_ATTEMPT_DURATION_MS_V108,tickMs:WORLD_BOSS_TICK_MS_V108,
  mitigationConstant:worldBossMitigationConstantV108(bossId)};
 const camp=input.pointCamp??makeWorldBossWarCampSnapshotV11({eventId,revision:1,
  levels:input.camp??{fortifications:0,fieldProvisions:0,siegecraft:0}});
 const scope:WorldBossSharedRosterReviewV2={accountId,eventId,reservationId:input.reservationId??'WB109_RESERVATION',
  attempt:input.attempt,entitlementRevision:1,unlockedCharacterSlots:3,
  rosterDigest:enemyV2SnapshotDigest(characters.map(c=>({characterId:c.runtime.characterId,
   sourceRevision:c.sourceRevision??c.port.receiptRevision,sourceHash:c.sourceHash??enemyV2SnapshotDigest(c.actor)}))),
  contentVersion:input.mechanicsVersion??WORLD_BOSS_CONTENT_VERSION_V109,balanceVersion:WORLD_BOSS_BALANCE_VERSION_V108,seed:input.seed,bossId,phase,
  preparation:{eventId,bossId,phase,tactic:input.tactic??'steady_assault',camp,guardMax,
    ...(input.worldRemainingBps===undefined?{}:{worldRemainingBps:input.worldRemainingBps})},
  members:sources.map((s,i)=>({actorId:s.actorId,characterId:s.characterId,snapshotId:'WB109_SNAPSHOT_'+i,
   sourceRevision:characters[i].sourceRevision??s.revision,sourceHash:characters[i].sourceHash??enemyV2SnapshotDigest(characters[i].actor),
   equipmentReceiptRevision:s.revision,equipmentReceiptDigest:s.equipmentReceiptDigest,
   ...(characters[i].choiceEvidence?{choiceEvidence:characters[i].choiceEvidence}:{}),
   ...(characters[i].canonicalEquipment?{canonicalEquipment:characters[i].canonicalEquipment}:{})}))};
 const expected=enemyV2SnapshotDigest({scope:structuredClone(scope),
  bossDefinitionDigest:enemyV2SnapshotDigest(boss),
  compiledInputDigest:'',equipmentSourcesDigest:enemyV2SnapshotDigest(sources)} satisfies WorldBossSharedPreviewBindingV2);
 // The frozen binding is checked on everything except the compiled input,
 // whose digest depends on preparation (starting HP) applied inside the engine entry.
 const verify=(binding:WorldBossSharedPreviewBindingV2)=>
  enemyV2SnapshotDigest({...binding,compiledInputDigest:''})===expected&&/^[a-f0-9]{64}$/.test(binding.compiledInputDigest);
 const review=simulateWorldBossSharedEngineReviewV2(combatInput,builds,runtime,traitPorts,scope,verify,true);
 const combat=review.combat;
 const lastDown=combat.events.filter(e=>e.type==='down'||e.type==='death').map(e=>e.atMs);
 const wiped=combat.players.every(p=>!p.alive);
 return {review,scope,
  roles:characters.map(roleOf),
  localBossHpLoss:review.localBossHpLoss,
  durationMs:combat.durationMs,
  survivors:combat.players.filter(p=>p.alive).length,
  wipedAtMs:wiped?Math.max(0,...lastDown):null,
  guardBroken:review.guardReview?review.guardReview.trace.filter(t=>t.broken).length:0,
  perCharacter:combat.players.map(p=>({actorId:p.definition.id,role:p.definition.role,alive:p.alive,
   damageDone:p.damageDone,healingDone:p.healingDone,damageTaken:p.damageTaken}))};
}
export type WorldBossFightV109=ReturnType<typeof fightWorldBossRosterV109>;

/** Rounds are a presentation grouping of engine time; the replay never shows them. */
export const WORLD_BOSS_REPLAY_ROUND_MS_V109=6_000 as const;
export interface WorldBossReplayEventV109{round:number;type:string;abilityId:string;actorId?:string;targetId?:string;amount?:number;absorbed?:number;detail?:string;guardRemaining?:number;}
export interface WorldBossReplayV109{
 bossId:string;phase:'armored'|'exposed'|'enraged';tonicItemId:null;
 party:{characterId:string;name:string;classId:string;maxHp:number}[];
 events:WorldBossReplayEventV109[];
 guard?:{max:number;initial:number};
 ledger:{characterId:string;role:string;bossHpDamage:number;effectiveHealing:number;shieldConsumed:number;tankProtection:number;
  cleansePrevented:number;interrupts:number;survived:boolean}[];
}
const round2=(n:number)=>Math.round(n);
const ability=(id:string|undefined)=>(id??'BASIC').replace(/^WB2_/,'').replace(/:v2:\d+$/,'').replace(/^[A-Z]{2}_/,'');

/** Group the engine's event stream into fight-screen beats without inventing a number. */
export function exportWorldBossReplayV109(fight:WorldBossFightV109,characters:readonly WorldBossCompiledCharacterV109[],bossId:string,
 phase:'armored'|'exposed'|'enraged'):WorldBossReplayV109{
 const combat=fight.review.combat,bossActor=combat.enemies[0].definition.id,bossKey=bossId.toUpperCase();
 const roundOf=(atMs:number)=>Math.floor(Math.min(atMs,combat.durationMs-1)/WORLD_BOSS_REPLAY_ROUND_MS_V109)+1;
 // Short, stable replay identities keep stored replays small and free of internal IDs.
 const heroId=new Map(combat.players.map((p,i)=>[p.definition.id,'hero_'+(i+1)]));
 const actor=(id:string|undefined)=>id===bossActor?bossKey:id===undefined?undefined:heroId.get(id)??id;
 type Row=WorldBossReplayEventV109&{order:number};
 const rows:Row[]=[];
 const grouped=new Map<string,Row>();
 const add=(key:string,e:CombatEvent,type:string,abilityId:string,amount:number,absorbed=0,detail?:string)=>{
  const round=roundOf(e.atMs),k=round+'|'+key;
  const old=grouped.get(k);
  if(old){old.amount=(old.amount??0)+amount;old.absorbed=(old.absorbed??0)+absorbed;if(detail)old.detail=detail;return;}
  const row:Row={round,type,abilityId,actorId:actor(e.actorId),targetId:actor(e.targetId),amount,absorbed,order:rows.length};
  if(detail)row.detail=detail;
  grouped.set(k,row);rows.push(row);
 };
 const single=(e:CombatEvent,type:string,abilityId:string,extra:Partial<WorldBossReplayEventV109>={})=>
  rows.push({round:roundOf(e.atMs),type,abilityId,actorId:actor(e.actorId),targetId:actor(e.targetId),order:rows.length,...extra});
 const statusSeen=new Set<string>();
 const alive=new Set(combat.players.map(p=>p.definition.id));
 const bossAbilities=new Map(combat.enemies[0].definition.abilities.map(a=>[a.id,a]));
 const guardEvents=fight.review.guardReview?.trace.filter(t=>t.guardDamage>0||t.restored>0)??[];
 // Coalesce ordinary Guard loss within a presentation round. Breaks and
 // reform casts stay distinct and retain the actual post-hit Guard value.
 let guardProgress:Row|undefined;
 let nextGuard=0;
 const drainGuard=(atMs:number)=>{
  while(nextGuard<guardEvents.length&&guardEvents[nextGuard].atMs<=atMs){
   const g=guardEvents[nextGuard++];
   const round=roundOf(g.atMs);
   if(!g.broken&&g.restored===0){
    if(guardProgress?.round===round){guardProgress.guardRemaining=g.remainingAfter;guardProgress.amount=(guardProgress.amount??0)+g.guardDamage;}
    else{guardProgress={round,type:'guard_progress',abilityId:'GUARD',targetId:bossKey,amount:g.guardDamage,guardRemaining:g.remainingAfter,order:rows.length};rows.push(guardProgress);}
    continue;
   }
   guardProgress=undefined;
   rows.push({round,type:g.broken?'guard_break':'guard',abilityId:ability(g.abilityId),actorId:actor(g.actorId),
    targetId:bossKey,amount:round2(g.broken?g.guardDamage:g.restored),guardRemaining:g.remainingAfter,order:rows.length});
   if(g.broken)rows.push({round:roundOf(g.atMs),type:'exposure',abilityId:'WEAK_POINT',actorId:bossKey,detail:'10000ms',order:rows.length});
  }
 };
 for(const e of combat.events){
  drainGuard(e.atMs);
  const fromBoss=e.actorId===bossActor,name=ability(e.abilityId);
  if(e.type==='cast_start'&&fromBoss&&e.abilityId!=='BASIC'){
   const def=bossAbilities.get(e.abilityId??'');
   const targets=def?.target==='all_enemies'?[...alive]:def?.target==='self'?[]:e.targetId&&alive.has(e.targetId)?[e.targetId]:[];
   // Include solo, periodic, defensive and interrupted casts. Warnings must
   // describe the cast as started, not predict its eventual hit results.
   if(def)single(e,'telegraph',name,{targetId:undefined,detail:targets.map(actor).join(',')});
  }else if(e.type==='damage'&&fromBoss)add('boss|'+e.abilityId+'|'+e.targetId,e,'strike',name,e.amount??0,e.absorbed??0);
  else if(e.type==='dot_tick'&&fromBoss)add('dot|'+e.targetId,e,'status_tick',name,e.amount??0,e.absorbed??0);
  else if(e.type==='status_apply'&&fromBoss&&e.statusKind!=='buff'){
   const k=roundOf(e.atMs)+'|'+e.abilityId+'|'+e.targetId+'|'+e.statusTag;
   if(!statusSeen.has(k)){statusSeen.add(k);single(e,'status_apply',name,{amount:0,detail:e.statusTag});}
  }else if((e.type==='damage'||e.type==='dot_tick')&&!fromBoss)add('hit|'+e.actorId+'|'+e.abilityId,e,'strike',name,e.amount??0,0,e.critical?'crit':undefined);
  else if(e.type==='miss'&&!fromBoss)add('miss|'+e.actorId,e,'miss',name,0);
  else if((e.type==='heal'||e.type==='hot_tick')&&!fromBoss)add('heal|'+e.actorId+'|'+e.targetId,e,'heal',name,e.amount??0);
  else if(e.type==='shield'&&!fromBoss)add('shield|'+e.actorId,e,'shield',name,e.amount??0);
  else if(e.type==='interrupt'&&!fromBoss){
   single(e,'interrupt',name,{detail:ability(e.interruptedAbilityId)});
   if(e.targetId===bossActor&&e.interruptedAbilityId)single(e,'interrupt',ability(e.interruptedAbilityId),{actorId:bossKey,targetId:undefined,detail:'cancelled_special'});
  }else if(e.type==='status_remove'&&!fromBoss&&e.actorId&&heroId.has(e.actorId)&&e.targetId&&heroId.has(e.targetId)&&['dot','debuff'].includes(e.statusKind??'')){
   const k=e.atMs+'|'+e.actorId+'|'+e.targetId+'|'+e.abilityId;
   if(!statusSeen.has(k)){statusSeen.add(k);single(e,'cleanse',name,{detail:e.statusTag});}
  }else if(e.type==='down'||e.type==='death'){
   if(e.targetId)alive.delete(e.targetId);
   rows.push({round:roundOf(e.atMs),type:'down',abilityId:name,targetId:actor(e.targetId),order:rows.length});
  }
 }
 drainGuard(combat.durationMs);
 const wiped=combat.players.every(p=>!p.alive);
 rows.push({round:roundOf(combat.durationMs),type:'battle_end',abilityId:'BATTLE_END',detail:wiped?'wiped':'timeout',order:rows.length});
 const events=rows.sort((a,b)=>a.round-b.round||a.order-b.order).map(({order:_order,...e})=>{
  if(e.amount!==undefined){if(e.amount>0||e.type==='strike')e.amount=round2(e.amount);else delete e.amount;}
  if(e.actorId===undefined)delete e.actorId;
  if(e.targetId===undefined)delete e.targetId;
  if(e.absorbed!==undefined){if(e.absorbed>0)e.absorbed=round2(e.absorbed);else delete e.absorbed;}
  return e;
 });
 const totalDamage=fight.perCharacter.reduce((n,p)=>n+p.damageDone,0)||1;
 const protection=new Map((fight.review.protection?.characters??[]).map(c=>[c.actorId,c]));
 const interrupts=(id:string)=>combat.events.filter(e=>e.type==='interrupt'&&e.actorId===id).length;
 return {bossId,phase,tonicItemId:null,
  ...(fight.review.preparation&&fight.review.guardReview?{guard:{max:fight.review.preparation.guardMax,initial:fight.review.preparation.initialGuard}}:{}),
  party:combat.players.map((p,i)=>({characterId:heroId.get(p.definition.id)!,name:characters[i].displayName??p.definition.name,
   classId:characters[i].build.verified.classId,maxHp:round2(p.definition.stats.maxHp)})),
  events,
  ledger:fight.perCharacter.map(p=>({characterId:heroId.get(p.actorId)!,role:p.role,bossHpDamage:round2(fight.localBossHpLoss*p.damageDone/totalDamage),
   effectiveHealing:round2(p.healingDone),shieldConsumed:round2(protection.get(p.actorId)?.shieldConsumed??0),
   tankProtection:p.role==='tank'?round2(p.damageTaken):0,cleansePrevented:0,interrupts:interrupts(p.actorId),survived:p.alive}))};
}

const subsets=<T>(xs:readonly T[]):T[][]=>{
 const out:T[][]=[];
 for(let mask=1;mask<(1<<xs.length)-1;mask++)out.push(xs.filter((_,i)=>mask&(1<<i)));
 return out;
};
/**
 * One attempt as the season runtime settles it. The full party fights once;
 * every smaller subset fights the same seed so that bringing an extra
 * character can never lower the account's credit.
 */
export function playWorldBossAttemptV109(input:WorldBossFightInputV109):{fight:WorldBossFightV109;result:WorldBossFightResultV108;replay:WorldBossReplayV109}{
 const fight=fightWorldBossRosterV109(input);
 const best=Math.max(fight.localBossHpLoss,...subsets(input.characters).map(characters=>fightWorldBossRosterV109({...input,characters}).localBossHpLoss));
 return {fight,replay:exportWorldBossReplayV109(fight,input.characters,input.bossId,input.phase),
  result:{phase:input.phase,roles:fight.roles,localBossHpLoss:fight.localBossHpLoss,matchedSubsetMaximum:best,survivors:fight.survivors}};
}

/**
 * Where an account's fighting characters come from. The implementation owns
 * verification (the characters belong to the account, are not busy, and their
 * builds and equipment were read from server tables) and persistence of the
 * frozen snapshot, so a fight can be repeated after a crash even if the
 * player has changed gear in the meantime.
 */
export interface WorldBossRosterSourceV109{
 /** Verify, compile and persist the current builds; the digest identifies exactly this snapshot. */
 freeze(input:{accountId:string;eventId:string;characterIds:readonly string[]}):Promise<{digest:string;characters:readonly WorldBossCompiledCharacterV109[]}>;
 /** The characters exactly as frozen under `digest`. */
 thaw(input:{accountId:string;digest:string}):Promise<readonly WorldBossCompiledCharacterV109[]>;
}
/** The service's roster and fight ports, backed by a roster source and the shared engine. */
export function worldBossCombatPortsV109(source:WorldBossRosterSourceV109):Pick<WorldBossPortsV109,'freezeRoster'|'fight'>{
 const ids=(characters:readonly WorldBossCompiledCharacterV109[])=>characters.map(c=>c.runtime.characterId);
 return {
  async freezeRoster(input):Promise<WorldBossFrozenRosterV109>{
   const frozen=await source.freeze(input);
   if(!frozen||!/^[a-f0-9]{64}$/.test(frozen.digest)||ids(frozen.characters).join(',')!==input.characterIds.join(',')||
    frozen.characters.some(c=>c.port.accountId!==input.accountId))fail('invalid_frozen_roster');
   return {characterIds:[...input.characterIds],roles:frozen.characters.map(roleOf),digest:frozen.digest};
  },
  async fight(request:WorldBossFightRequestV109){
   const characters=await source.thaw({accountId:request.accountId,digest:request.roster.digest});
   if(!characters||ids(characters).join(',')!==request.roster.characterIds.join(',')||
    characters.map(roleOf).join(',')!==request.roster.roles.join(','))fail('frozen_roster_changed');
   const played=playWorldBossAttemptV109({bossId:request.bossId,phase:request.phase,characters,seed:request.seed,
    accountId:request.accountId,eventId:request.eventId,attempt:request.ordinal,camp:request.campLevels,
    reservationId:'WB109_'+request.eventId+'_'+request.ordinal,
    ...(request.worldRemainingBps===undefined?{}:{worldRemainingBps:request.worldRemainingBps}),
    ...(request.mechanicsVersion===undefined?{}:{mechanicsVersion:request.mechanicsVersion}),
    ...(request.pointCamp?{pointCamp:request.pointCamp}:{})});
   return {result:played.result,replay:played.replay};
  },
 };
}
