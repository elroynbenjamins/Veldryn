import {strict as assert} from 'node:assert';
import {simulateCombatWithServerAuthoritiesV2} from '../../engine-v2-review';
const simulateCombat=(input:CombatInput,_enemy?:undefined,_trait?:undefined,partySync?:PartySyncAuthorityV2)=>
 simulateCombatWithServerAuthoritiesV2(input,{partySync,aiPolicy:'tactical'});
import type {AbilityDefinition,CombatInput,CombatantDefinition,CombatResult} from '../../types';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {CLASS_NAMES_V2} from '../skill-catalog';
import {RESOURCE_BY_CLASS_V2} from '../resource-runtime';
import {PARTY_SYNCHRONIZATION_RULESET_V2,listPartySynchronizationsV2,planPartySynchronizationV2,partySynchronizationCapBpsV2,partySynchronizationScalePercentV2,partySynchronizationEquivalentLinkBudgetV2,type SyncStatV2,type SyncModeV2} from '../party-synchronization';
import {issuePartySyncAuthorityV2,type PartySyncAuthorityV2,type PartySyncModeV2,type PartySyncScopeV2} from '../party-sync-authority';

const baseStats={maxHp:100000,attackPower:1000,healingPower:1000,defense:100,
 accuracy:10000,evasion:0,critChance:0,critMultiplier:1.5,haste:0};
function actor(classId:ClassIdV2,index:number,abilities:AbilityDefinition[]=[]):CombatantDefinition{
 return {id:'P'+index+'_'+classId,name:CLASS_NAMES_V2[classId],classId:CLASS_NAMES_V2[classId],
  team:'players',role:CLASS_ROLES_V2[classId],level:35,stats:{...baseStats},
  basicAttackMs:100000,basicAttackCoeff:.1,abilities,
  combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2[classId],specializationId:'QA'}};
}
function foe(abilities:AbilityDefinition[]=[]):CombatantDefinition{
 return {id:'QA_ENEMY',name:'QA Enemy',team:'enemies',role:'enemy',level:35,
  stats:{...baseStats,attackPower:800,accuracy:10000},basicAttackMs:100000,basicAttackCoeff:.1,abilities};
}
let scopeSeq=0;
function tokenFor(input:CombatInput,classes:ClassIdV2[],mode:PartySyncModeV2='party_event'):PartySyncAuthorityV2{
 const scope:PartySyncScopeV2={ruleset:PARTY_SYNCHRONIZATION_RULESET_V2,
  encounterId:'QA_SYNC_'+(++scopeSeq),partyId:'QA_PARTY',revision:1,seed:input.seed,mode,
  members:classes.map((classId,i)=>({actorId:input.players[i].id,characterId:'CHAR_'+scopeSeq+'_'+i,classId}))};
 return issuePartySyncAuthorityV2(scope,input,()=>true);
}
const amount=(r:CombatResult,type:'dot_tick'|'shield',abilityId:string)=>
 r.events.find(e=>e.type===type&&e.abilityId===abilityId)?.amount??0;

// Mystic Harmony: +10% discrete resource generation. Ten legitimate gains
// produce one extra stack via deterministic credit; there is no random proc.
const spender:AbilityDefinition={id:'QA_RESONANCE_LOOP',name:'QA Resonance Loop',cooldownMs:100,
 castTimeMs:0,target:'self',priority:100,combatV2:{spend:'all'},
 effects:[{kind:'shield',coeff:.01}]};
const resourceClasses:ClassIdV2[]=['DAWNKEEPER','STONECALLER'];
const resourceInput:CombatInput={seed:'SYNC_RESOURCE',players:[
 actor('DAWNKEEPER',0),actor('STONECALLER',1,[spender])],enemies:[foe()],maxDurationMs:1200,tickMs:100};
const resourceToken=tokenFor(resourceInput,resourceClasses);
const resourceBase=simulateCombat(resourceInput);
const resourceSync=simulateCombat(resourceInput,undefined,undefined,resourceToken);
assert.equal(resourceBase.events.filter(e=>e.detail==='party_sync_bonus').length,0);
assert.ok(resourceSync.events.filter(e=>e.detail==='party_sync_bonus').length>=1);
assert.deepEqual(resourceSync,simulateCombat(resourceInput,undefined,undefined,resourceToken));

// A bonus due on the tenth eligible gain must be discarded when the
// ordinary gain already filled the fifth stack. It cannot fire after a spend.
const cappedSpender:AbilityDefinition={...spender,id:'QA_CAPPED_SPEND',cooldownMs:1000};
const cappedShield:AbilityDefinition={...spender,id:'QA_CAPPED_SHIELD',priority:50,combatV2:undefined};
const capInput:CombatInput={seed:'SYNC_RESOURCE_CAP',players:[
 actor('DAWNKEEPER',0),actor('STONECALLER',1,[cappedSpender,cappedShield])],
 enemies:[foe()],maxDurationMs:2100,tickMs:100};
const capBase=simulateCombat(capInput);
const capSync=simulateCombat(capInput,undefined,undefined,tokenFor(capInput,resourceClasses));
assert.ok(capBase.events.filter(e=>e.type==='resource_gain'&&e.actorId===capInput.players[1].id).length>=10);
assert.equal(capSync.events.filter(e=>e.detail==='party_sync_bonus').length,0);
assert.ok((capSync.players[1].combatV2?.procCounters.party_sync_resource_credit_bps??0)<10000);
assert.deepEqual(capSync.events.filter(e=>e.type==='resource_spend'),capBase.events.filter(e=>e.type==='resource_spend'));

// A derived Renewal HoT snapshots actual healing; it receives the boost
// from the original heal once, rather than again on each periodic tick.
const heal:AbilityDefinition={id:'QA_RENEWAL_HEAL',name:'QA Renewal heal',cooldownMs:99999,
 castTimeMs:0,target:'self',priority:100,aiCondition:'ally_below_80',
 effects:[{kind:'heal',coeff:1}]};
const wound:AbilityDefinition={id:'QA_WOUND',name:'QA Wound',cooldownMs:99999,castTimeMs:0,
 target:'all_enemies',priority:100,effects:[{kind:'damage',flat:40000,damageType:'true'}]};
const healer={...actor('DAWNKEEPER',0,[heal]),effectGems:[
 {familyId:'effect_renewal',copies:1,resonance:1 as const,totalValue:.20},
]};
const renewalInput:CombatInput={seed:'SYNC_RENEWAL_ONCE',players:[
 healer,actor('STONECALLER',1)],enemies:[foe([wound])],maxDurationMs:2500,tickMs:100};
const renewalBase=simulateCombat(renewalInput);
const renewalSync=simulateCombat(renewalInput,undefined,undefined,tokenFor(renewalInput,resourceClasses));
const healed=(r:CombatResult,type:'heal'|'hot_tick',abilityId:string)=>
 r.events.find(e=>e.type===type&&e.abilityId===abilityId)?.amount??0;
assert.ok(healed(renewalBase,'heal','QA_RENEWAL_HEAL')>0);
assert.ok(healed(renewalBase,'hot_tick','GEM_RENEWAL')>0);
assert.ok(Math.abs(healed(renewalSync,'heal','QA_RENEWAL_HEAL')/
 healed(renewalBase,'heal','QA_RENEWAL_HEAL')-1.05)<.001);
assert.ok(Math.abs(healed(renewalSync,'hot_tick','GEM_RENEWAL')/
 healed(renewalBase,'hot_tick','GEM_RENEWAL')-1.05)<.001,
 'derived healing must inherit the original multiplier exactly once');

// Harmful-effect resistance reduces potency, not duration. This avoids a 5%
// duration change accidentally deleting a whole 1-second DoT tick.
const pressure:AbilityDefinition={id:'QA_HARM',name:'QA Harm',cooldownMs:99999,castTimeMs:0,
 target:'all_enemies',priority:100,effects:[
  {kind:'dot',tag:'qa_dot',coeff:.1,damageType:'shadow',durationMs:3000,tickMs:1000},
  {kind:'debuff',tag:'damage_done',value:-.20,durationMs:3000},
 ]};
const harmInput:CombatInput={seed:'SYNC_HARM',players:[
 actor('DAWNKEEPER',0),actor('STONECALLER',1)],enemies:[foe([pressure])],
 maxDurationMs:1100,tickMs:100};
const harmBase=simulateCombat(harmInput);
const harmSync=simulateCombat(harmInput,undefined,undefined,tokenFor(harmInput,resourceClasses));
assert.ok(amount(harmBase,'dot_tick','QA_HARM')>0);
assert.ok(Math.abs(amount(harmSync,'dot_tick','QA_HARM')/amount(harmBase,'dot_tick','QA_HARM')-.95)<.002);
const debuffBase=harmBase.players[0].modifiers.find(m=>m.tag==='damage_done')?.value;
const debuffSync=harmSync.players[0].modifiers.find(m=>m.tag==='damage_done')?.value;
assert.equal(debuffBase,-.20);
assert.ok(Math.abs((debuffSync??0)-(-.19))<1e-9);
assert.equal(harmSync.events.find(e=>e.type==='status_apply'&&e.statusTag==='qa_dot')?.expiresAtMs,
 harmBase.events.find(e=>e.type==='status_apply'&&e.statusTag==='qa_dot')?.expiresAtMs);

// Shattering Force uses interrupt recovery rather than inventing a new stagger
// subsystem. A 3% bonus extends the interrupted ability's existing cooldown.
const interrupt:AbilityDefinition={id:'QA_INTERRUPT',name:'QA Interrupt',cooldownMs:100,castTimeMs:0,
 target:'interruptible_casting_enemy',priority:100,effects:[{kind:'interrupt'}]};
const longCast:AbilityDefinition={id:'QA_LONG_CAST',name:'QA Long Cast',cooldownMs:10000,castTimeMs:1000,
 target:'all_enemies',priority:100,interruptible:true,effects:[{kind:'damage',coeff:.2,damageType:'fire'}]};
const interruptClasses:ClassIdV2[]=['RAVAGER','STONECALLER'];
const interruptInput:CombatInput={seed:'SYNC_INTERRUPT',players:[
 actor('RAVAGER',0,[interrupt]),actor('STONECALLER',1)],enemies:[foe([longCast])],
 maxDurationMs:10400,tickMs:100};
const interruptBase=simulateCombat(interruptInput);
const interruptSync=simulateCombat(interruptInput,undefined,undefined,tokenFor(interruptInput,interruptClasses));
const starts=(r:CombatResult)=>r.events.filter(e=>e.type==='cast_start'&&e.abilityId==='QA_LONG_CAST').map(e=>e.atMs);
assert.deepEqual(starts(interruptBase).slice(0,2),[0,10000]);
assert.deepEqual(starts(interruptSync).slice(0,2),[0,10300]);
assert.equal(interruptSync.events.filter(e=>e.type==='interrupt').length>=1,true);

// No token must preserve previous replay byte-for-byte for all three fixtures.
assert.deepEqual(resourceBase,simulateCombat(resourceInput));
assert.deepEqual(harmBase,simulateCombat(harmInput));
assert.deepEqual(interruptBase,simulateCombat(interruptInput));
console.log('PASS: resource generation, harmful resistance and interrupt recovery synchronization mechanics');

// Named API rejects a token in the wrong channel and permits tactical review only explicitly.
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(resourceInput,{dungeonReward:resourceToken as never}),/dungeon_v2_engine_not_server_issued/);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(resourceInput,{aiPolicy:'unknown' as never}),/unknown_ai_policy/);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(resourceInput,{partySync:{} as never}),/party_sync_authority_/);

// Full roster multiset coverage: duplicates may be legal in flexible modes,
// but must never multiply a class-pair bonus. This exercises the pure plan,
// not dungeon admission, DB ownership, or actual combat authorization.
// Pin the CURRENT draft curve only; no coefficient or policy changes.
const syncClasses=Object.keys(CLASS_ROLES_V2) as ClassIdV2[];
const currentDraftScales=[0,100,100,80,65,55,50];
assert.equal(syncClasses.length,9);
assert.deepEqual(currentDraftScales.map((_,i)=>partySynchronizationScalePercentV2(i)),currentDraftScales);
for(let i=1;i<currentDraftScales.length;i++)
 assert.ok(partySynchronizationEquivalentLinkBudgetV2(i)>=partySynchronizationEquivalentLinkBudgetV2(i-1));
const syncCatalogue=listPartySynchronizationsV2();
assert.equal(syncCatalogue.length,18);
assert.equal(new Set(syncCatalogue.map(p=>p.id)).size,18);
assert.equal(new Set(syncCatalogue.map(p=>[...p.classes].sort().join('|'))).size,18);
for(const c of syncClasses)assert.equal(syncCatalogue.filter(p=>p.classes.includes(c)).length,4);
const rosterMultisets:ClassIdV2[][]=[];
function collectSyncRosters(prefix:ClassIdV2[],start:number){
 rosterMultisets.push(prefix);
 if(prefix.length===4)return;
 for(let i=start;i<syncClasses.length;i++)collectSyncRosters([...prefix,syncClasses[i]],i);
}
collectSyncRosters([],0);
assert.equal(rosterMultisets.length,715);
const partyModes:SyncModeV2[]=['dungeon','party_contract','party_event','guild_pve'];
const linksSeen=new Set<string>();
let checked=0,capped=0;
for(const rosterClasses of rosterMultisets){
 const roster=rosterClasses.map((classId,i)=>({classId,characterId:'QA_ROSTER_'+i}));
 const uniqueClasses=new Set(rosterClasses);
 const expected=syncCatalogue.filter(p=>p.classes.every(c=>uniqueClasses.has(c)));
 const scale=currentDraftScales[expected.length];
 assert.ok(Number.isInteger(scale));
 const raw:Partial<Record<SyncStatV2,number>>={};
 for(const p of expected)for(const [stat,bps] of p.bonuses)
  raw[stat]=(raw[stat]??0)+Math.floor(bps*scale/100);
 const totals:Partial<Record<SyncStatV2,number>>={};
 for(const [stat,bps] of Object.entries(raw) as [SyncStatV2,number][])
  totals[stat]=Math.min(bps,partySynchronizationCapBpsV2(stat));
 for(const mode of partyModes){
  const plan=planPartySynchronizationV2(mode,roster);
  assert.deepEqual(plan,planPartySynchronizationV2(mode,[...roster].reverse()));
  assert.deepEqual(plan.active.map(p=>p.id),expected.map(p=>p.id));
  assert.equal(plan.scalePercent,scale);
  assert.deepEqual(plan.totalsBps,totals);
  assert.deepEqual(plan.recipientIds,expected.length?roster.map(r=>r.characterId).sort():[]);
  assert.equal(plan.releaseEnabled,false);
  assert.equal(plan.canAuthorizeCombat,false);
  for(const p of plan.active)linksSeen.add(p.id);
  const expectedCaps=(Object.entries(raw) as [SyncStatV2,number][]).filter(([stat,bps])=>bps>partySynchronizationCapBpsV2(stat))
   .sort(([a],[b])=>a.localeCompare(b)).map(([stat,rawBps])=>({
    stat,rawBps,cappedBps:partySynchronizationCapBpsV2(stat),discardedBps:rawBps-partySynchronizationCapBpsV2(stat),
   }));
  assert.deepEqual(plan.cappedStats,expectedCaps);
  capped+=Number(expectedCaps.length>0);
  checked++;
 }
 // Solo modes must never grant a party buff, even with repeated classes.
 for(const mode of ['solo','individual_world_boss'] as const){
  if(roster.length>1)assert.throws(()=>planPartySynchronizationV2(mode,roster),/party_sync_invalid_solo_roster/);
  else{
   const plan=planPartySynchronizationV2(mode,roster);
   assert.equal(plan.active.length,0);
   assert.deepEqual(plan.totalsBps,{});
   assert.deepEqual(plan.recipientIds,[]);
   assert.equal(plan.canAuthorizeCombat,false);
  }
 }
}
assert.equal(checked,2860);
assert.equal(linksSeen.size,18);
assert.ok(capped>0);
assert.throws(()=>planPartySynchronizationV2('party_event',[
 {classId:'BASTION',characterId:'QA_DUP'},{classId:'DAWNKEEPER',characterId:'QA_DUP'},
]),/party_sync_invalid_participant/);
console.log('PARTY_SYNC_ROSTER_MULTISET_EVIDENCE '+JSON.stringify({
 rosterMultisets:rosterMultisets.length,partyModePlans:checked,soloModeChecks:rosterMultisets.length*2,
 links:linksSeen.size,cappedPlans:capped,currentDraftScales,releaseApproved:false,
}));

/** Synthetic final actors only: these probes verify the private authority
 * and engine mechanics, not production loadout or persisted-run ownership. */
import {issueSimplifiedPartySyncAuthorityQA,authorizePartySyncV2,type SimplifiedPartySyncScopeQA} from '../party-sync-authority';
import {SIMPLIFIED_SYNC_RULESET_V2} from '../party-synchronization-simplified-review';
import {SIMPLIFIED_STAT_TAG_V2,simplifiedSpeedProjectionQA} from '../simplified-speed-policy';
import {enemyV2SnapshotDigest} from '../enemy-engine-authority';
const simplifiedActor=(classId:ClassIdV2,index:number,speed:number,abilities:AbilityDefinition[]=[]):CombatantDefinition=>{
 const a=actor(classId,index,abilities),projection=simplifiedSpeedProjectionQA(speed);
 return {...a,id:'QA_PLAYER_'+a.id,basicAttackMs:1000,tags:['combat-v2','combat-v2-affixes-applied','combat-v2-core-unified-output-v1',SIMPLIFIED_STAT_TAG_V2],stats:{...a.stats,haste:projection.haste},
  combatV2:{...a.combatV2!,simplifiedStatTotalsQA:{speed,abilityPower:0},equipmentEffects:{accuracyPp:0,evasionPp:projection.evasionPp,penetrationPp:0,wardPp:0,shieldStrengthPct:0,hexPotencyPct:0,abilityDamagePct:0,forgeHealingPowerPct:0}}};
};
function simplifiedScope(input:CombatInput,classes:ClassIdV2[]):SimplifiedPartySyncScopeQA{
 return {ruleset:SIMPLIFIED_SYNC_RULESET_V2,encounterId:'QA_SIMPLIFIED_ENCOUNTER',partyId:'QA_SIMPLIFIED_PARTY',revision:1,seed:input.seed,mode:'party_event',
  members:classes.map((classId,i)=>({classId,actorId:input.players[i].id,characterId:'QA_CHAR_'+i}))};
}
function simplifiedToken(input:CombatInput,classes:ClassIdV2[]){
 const scope=simplifiedScope(input,classes),expected=enemyV2SnapshotDigest(input);
 return issueSimplifiedPartySyncAuthorityQA(scope,input,(candidate,digest)=>candidate.ruleset===scope.ruleset&&digest===expected);
}
const tempoClasses:ClassIdV2[]=['BASTION','KNIFE_DANCER'];
const tempoInput:CombatInput={seed:'QA_SYNC_SPEED',players:tempoClasses.map((c,i)=>simplifiedActor(c,i,.18)),enemies:[foe()],maxDurationMs:1800,tickMs:10};
const tempoToken=simplifiedToken(tempoInput,tempoClasses);
const tempoTotals=authorizePartySyncV2(tempoInput,tempoToken);
assert.equal(tempoTotals.get(tempoInput.players[0].id)?.speed_pct,300);
assert.equal(tempoTotals.get(tempoInput.players[1].id)?.haste_pct,undefined);
assert.equal(tempoTotals.get(tempoInput.players[1].id)?.evasion_rating_pct,undefined);
const basicTimes=(r:CombatResult)=>r.events.filter(e=>e.actorId===tempoInput.players[0].id&&e.abilityId==='BASIC'&&['damage','miss'].includes(e.type)).map(e=>e.atMs);
const speedBefore=basicTimes(simulateCombat(tempoInput)),speedAfter=basicTimes(simulateCombat(tempoInput,undefined,undefined,tempoToken));
assert.ok(speedBefore.length>=2&&speedAfter.length>=2);
assert.equal(speedBefore[1]-speedBefore[0],850);
assert.equal(speedAfter[1]-speedAfter[0],830);
assert.throws(()=>issueSimplifiedPartySyncAuthorityQA(simplifiedScope(tempoInput,tempoClasses),tempoInput,()=>false),/unverified_scope/);
assert.throws(()=>authorizePartySyncV2({...tempoInput,seed:'QA_CHANGED'},tempoToken),/input_mismatch/);
const changedActor={...tempoInput.players[0],stats:{...tempoInput.players[0].stats,attackPower:99999}};
assert.throws(()=>authorizePartySyncV2({...tempoInput,players:[changedActor,tempoInput.players[1]]},tempoToken),/input_mismatch/);
const mixed={...tempoInput,players:[tempoInput.players[0],{...tempoInput.players[1],tags:['combat-v2']}]};
assert.throws(()=>simplifiedToken(mixed,tempoClasses),/simplified_actor/);
assert.throws(()=>tokenFor(tempoInput,tempoClasses),/mixed_stat_policy/);

// Shattering Force grants +5% generic Penetration. Zero Defense isolates
// the Ward layer; first-hit comparison avoids changed encounter rotations.
const penClasses:ClassIdV2[]=['RAVAGER','STONECALLER'];
for(const damageType of ['shadow','physical','true'] as const){
 const strike:AbilityDefinition={id:'QA_SYNC_PEN_'+damageType,name:'QA Pen',cooldownMs:99999,castTimeMs:0,priority:100,target:'current_target',effects:[{kind:'damage',coeff:1,damageType}]};
 const enemy=foe();
 const warded={...enemy,stats:{...enemy.stats,defense:0},combatV2:{version:2 as const,resource:RESOURCE_BY_CLASS_V2.HEXWEAVER,specializationId:'QA',equipmentEffects:{accuracyPp:0,evasionPp:0,penetrationPp:0,wardPp:.4,shieldStrengthPct:0,hexPotencyPct:0}}};
 let compared=0;
 for(let seed=0;seed<12;seed++){
  const input:CombatInput={seed:'QA_SYNC_WARD_'+seed,players:[simplifiedActor('RAVAGER',0,0,[strike]),simplifiedActor('STONECALLER',1,0)],enemies:[warded],maxDurationMs:100,tickMs:100};
  const token=simplifiedToken(input,penClasses);
  assert.equal(authorizePartySyncV2(input,token).get(input.players[0].id)?.penetration_pct,500);
  const first=(r:CombatResult)=>r.events.find(e=>e.type==='damage'&&e.abilityId===strike.id)?.amount??0;
  const before=first(simulateCombat(input)),after=first(simulateCombat(input,undefined,undefined,token));
  if(!before||!after)continue;
  const expected=damageType==='shadow'?.62/.60:1;
  assert.ok(Math.abs(after/before-expected)<.003,'Ward penetration affects magical damage once: '+damageType);
  compared++;
 }
 assert.ok(compared>0,'Need successful matched strikes');
}
console.log('PASS: simplified synchronization authority, shared Speed cadence and universal Ward penetration');
