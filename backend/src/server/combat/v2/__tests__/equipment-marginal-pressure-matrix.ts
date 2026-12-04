import {SIMPLIFIED_CORE_AFFIXES} from '../../../equipment/equipment-crafting-v2-core-roll-policy';
import {SIMPLIFIED_STAT_GEMS_V2} from '../../../equipment/gems/gem-catalog-v2-review';
import {GEAR_SLOTS_V2} from '../build-contract';
import {SIMPLIFIED_STAT_TAG_V2,simplifiedSpeedProjectionQA} from '../simplified-speed-policy';
/** Hidden synthetic marginal equipment calibration; no real mint or CP authority. */
import {strict as assert} from 'node:assert';
import type {CombatInput,CombatResult,CombatantDefinition,CombatStats} from '../../types';
import type {FrozenLoadoutSnapshot} from '../../../coop/loadout-snapshots';
import type {ReadyCheckRecord,ReadyRosterMember} from '../../../coop/ready-checks';
import {CLASS_ROLES_V2,type ClassIdV2,type GearSlotV2} from '../build-contract';
import {CLASS_NAMES_V2} from '../skill-catalog';
import {launchPlayer} from '../../content/launch-combat';
import {simulateCombatWithServerAuthoritiesV2} from '../../engine-v2-review';
import {ACTION_STREAM_RNG_QA_V2} from '../../deterministic-rng-v2-review';
import {simulateUnifiedEquipmentPersistedPartyCombatV2,type TrustedPersistedPartyExecutionV2,type TrustedEquipmentRuntimeV2} from '../unified-equipment-encounter';
import {selectReviewSkillLoadoutV2} from '../ability-counterplay-strategies';
import {preparePartyEnemyKitsV2,type PersistedEnemyKitV2} from '../enemy-kit-composer';
import {ENEMY_V2_RULESET} from '../../enemy-v2-prototype';
import {EQUIPMENT_AFFIXES_V2,type EquipmentAffixIdV2} from '../equipment-affixes';
import {compileExactEquipmentTraitSourceV2,type TrustedEquipmentTraitReceiptPortV2} from '../equipment-trait-exact-copy-adapter';
import type {VerifiedSkillBuildV2} from '../skill-effects';
import {bosses,profiles,setup} from './ten-slot-boss-fixture';
import {compareRoleRatingCandidatesQA,summarizeRoleRatingTrialsQA,type RatingTrialQA} from '../role-rating-candidate-review';
import {observeAdvancedChannelQA,summarizeAdvancedChannelsQA,type AdvancedObservationQA} from '../advanced-channel-calibration-review';

const classes=Object.keys(CLASS_NAMES_V2) as ClassIdV2[];
const parties:ClassIdV2[][]=[
 ['IRONWARDEN','WAYFINDER','HEXWEAVER','STONECALLER'],
 ['BASTION','RAVAGER','KNIFE_DANCER','DAWNKEEPER'],
 ['DREADGUARD','HEXWEAVER','RAVAGER','STONECALLER'],
];
assert.equal(new Set(parties.flat()).size,9);
const idsOfAffixes=Object.keys(EQUIPMENT_AFFIXES_V2) as EquipmentAffixIdV2[];
assert.equal(idsOfAffixes.length,16);
type Gear={build:VerifiedSkillBuildV2;runtime:TrustedEquipmentRuntimeV2;port:TrustedEquipmentTraitReceiptPortV2};
function resign(build:VerifiedSkillBuildV2,runtime:TrustedEquipmentRuntimeV2,port:TrustedEquipmentTraitReceiptPortV2):Gear{
 // Synthetic exact-copy ledger only. Production source receipt verification
 // remains outside this matrix. Never carry the previous arm's verifier.
 const snapshot=compileExactEquipmentTraitSourceV2(build,runtime,port);
 return {build,runtime,port:{...port,verifyPersisted:(sources,digest)=>
  sources.length===1&&sources[0].equipmentReceiptDigest===snapshot.equipmentReceiptDigest&&/^[a-f0-9]{64}$/.test(digest)}};
}
function neutralGear(build:VerifiedSkillBuildV2,r:TrustedEquipmentRuntimeV2,p:TrustedEquipmentTraitReceiptPortV2):Gear{
 // Ten epic Q50 items, all set stats and signature traits retained; ordinary
 // and sidecar rolls zeroed in every arm. This avoids mixed ability-damage
 // channels and isolates a single newly added affix. Not attainable mint proof.
 const instancesById=Object.fromEntries(Object.entries(r.instancesById).map(([id,x])=>[id,{...x,quality:50}]));
 const affixesByInstanceId=Object.fromEntries(Object.entries(r.affixesByInstanceId).map(([id,x])=>[id,{...x,quality:50,affixes:[]}]));
 const receiptsByInstanceId=Object.fromEntries(Object.entries(p.receiptsByInstanceId).map(([id,x])=>[id,{...x,quality:50,newAffixRolls:[]}]));
 return resign(build,{...r,instancesById,affixesByInstanceId,
  affixPolicy:{...r.affixPolicy,countsByTierRarity:{...r.affixPolicy.countsByTierRarity,
   ...Object.fromEntries([2,3,4].map(t=>['T'+t+':common',0]))},
   maxAdvancedEffects:{...r.affixPolicy.maxAdvancedEffects,accuracyPp:1,evasionPp:1,penetrationPp:1,wardPp:1,
    shieldStrengthPct:1,hexPotencyPct:1,tenacityPp:1,abilityDamagePct:1,forgeHealingPowerPct:1}}},
  {...p,receiptsByInstanceId});
}
type Arm='base-plus-10pct'|'quality-0'|'quality-100'|'rarity-common'|'set-six-to-five'|'set-six-to-three'|'set-six-to-one'|`affix:${EquipmentAffixIdV2}`;
const arms:Arm[]=['base-plus-10pct','quality-0','quality-100','rarity-common','set-six-to-five','set-six-to-three','set-six-to-one',...idsOfAffixes.map(id=>('affix:'+id) as Arm)];
function vary(g:Gear,arm:Arm):Gear{
 const {build,runtime:r,port:p}=g;
 const candidates=(Object.entries(build.selected.equipment) as [GearSlotV2,string][])
  .filter(([,id])=>!p.selectedTraitInstanceIds.includes(id));
 const affixId=arm.startsWith('affix:')?arm.slice(6) as EquipmentAffixIdV2:undefined;
 const match=candidates.find(([slot,id])=>affixId?EQUIPMENT_AFFIXES_V2[affixId].slots.includes(slot):
  arm.startsWith('set-six-to-')?Boolean(build.ownedItemsById[id].setFamilyId):slot==='chest');
 assert.ok(match,'no eligible non-trait copy: '+arm);
 const [slot,id]=match,copy=r.instancesById[id],definition=r.definitionsByItemId[copy.itemId],affix=r.affixesByInstanceId[id],receipt=p.receiptsByInstanceId[id];
 if(affixId){
  return resign(build,{...r,affixesByInstanceId:{...r.affixesByInstanceId,[id]:{...affix,affixes:[{id:affixId,value:.05}]}}},p);
 }
 if(arm.startsWith('set-six-to-')){
  const count=arm==='set-six-to-five'?1:arm==='set-six-to-three'?3:5;
  const setCopies=candidates.filter(([,copyId])=>Boolean(build.ownedItemsById[copyId].setFamilyId));
  assert.ok(setCopies.length>=count);
  const ownedItemsById={...build.ownedItemsById};
  for(const [,copyId] of setCopies.slice(0,count)){
   const {setFamilyId:_removed,...standalone}=ownedItemsById[copyId];
   ownedItemsById[copyId]=standalone;
  }
  return resign({...build,ownedItemsById},r,p);
 }
 if(arm==='base-plus-10pct'){
  const primaryStats=Object.fromEntries(Object.entries(definition.primaryStats).map(([k,val])=>[k,val*1.1]));
  return resign(build,{...r,definitionsByItemId:{...r.definitionsByItemId,[copy.itemId]:{...definition,primaryStats}}},p);
 }
 const quality=arm==='quality-0'?0:arm==='quality-100'?100:copy.quality;
 const rarity=arm==='rarity-common'?'common':receipt.rarity;
 return resign(build,{...r,instancesById:{...r.instancesById,[id]:{...copy,rarity,quality}},
  affixesByInstanceId:{...r.affixesByInstanceId,[id]:{...affix,rarity,quality}}},
  {...p,receiptsByInstanceId:{...p.receiptsByInstanceId,[id]:{...receipt,rarity,quality}}});
}
const statKeys:readonly (keyof CombatStats)[]=['maxHp','attackPower','healingPower','defense','accuracy','evasion','critChance','critMultiplier','haste'];
function measure(r:CombatResult,i:number){
 const a=r.players[i],sec=r.durationMs/1000;
 assert.ok(sec>0&&Number.isFinite(sec));
 return {dps:a.damageDone/sec,healing:a.healingDone/sec,hpFraction:a.hp/a.definition.stats.maxHp,
  incomingHpDamage:a.damageTaken,interrupts:a.interrupts,
  shieldGranted:r.events.filter(e=>e.type==='shield'&&e.actorId===a.definition.id).reduce((n,e)=>n+(e.amount??0),0),
  partyHp:r.players.reduce((n,x)=>n+x.hp/x.definition.stats.maxHp,0)/4,
  partyAlive:r.players.filter(x=>x.alive).length,victory:Number(r.victory),durationMs:r.durationMs,
  enemyHp:r.enemies.reduce((n,x)=>n+x.hp,0),
  absorbed:r.events.filter(e=>e.targetId&&r.players.some(x=>x.definition.id===e.targetId)).reduce((n,e)=>n+(e.absorbed??0),0)};
}
type Measurement=ReturnType<typeof measure>;
type Row={classId:ClassIdV2;spec:number;boss:string;arm:Arm;before:Measurement;after:Measurement;statDelta:Record<string,number>};
const rows:Row[]=[];
const ratingTrials:RatingTrialQA[]=[];
const advancedTrials:AdvancedObservationQA[]=[];
// Targeted launch-output comparison only. Reuse compiled class kits and stat
// snapshots from the existing matrix; do not manufacture a persisted receipt
// or modify any runtime compiler. Both arms omit private enemy/trait/sync
// authority and use the same raw pressure enemy and legacy RNG cursor.
const outputChannels=['abilityDamagePct','forgeHealingPowerPct'] as const;
type OutputChannel=typeof outputChannels[number];
const outputRows:{classId:ClassIdV2;spec:number;boss:string;party:number;channel:OutputChannel;historical:Measurement;historicalBase:Measurement;unified:Measurement;unifiedBase:Measurement;selectedEffects:string[];historicalOutput:number;unifiedOutput:number;historicalBaseOutput:number;unifiedBaseOutput:number}[]=[];
const launchTag='combat-v2-core-unified-output-v1';
// Only log genuinely negative cumulative recovery cases; do not rerun
// encounters or infer caster-specific absorption from party-level events.
const recoveryOutliers:unknown[]=[];
function recoveryBreakdown(result:CombatResult,i:number){
 const actor=result.players[i].definition;
 const byGrant=new Map<string,{count:number;amount:number;min:number;max:number}>();
 const ownIds=new Set(actor.abilities.map(a=>a.id));
 const grants=result.events.filter(e=>e.actorId===actor.id&&e.abilityId&&ownIds.has(e.abilityId)&&['shield','heal','hot_tick'].includes(e.type));
 for(const e of grants){
  const key=[e.type,e.abilityId,e.targetId].join('|'),value=e.amount??0;
  const g=byGrant.get(key)??{count:0,amount:0,min:Infinity,max:0};
  g.count++;g.amount+=value;g.min=Math.min(g.min,value);g.max=Math.max(g.max,value);byGrant.set(key,g);
 }
 const party=measure(result,i);
 return {durationMs:result.durationMs,victory:party.victory,partyAlive:party.partyAlive,
  partyHpFraction:party.partyHp,partyAbsorption:party.absorbed,
  partyRemainingShield:result.players.reduce((n,p)=>n+p.shield,0),
  actorHpFraction:party.hpFraction,actorHealing:party.healing,
  shieldGranted:party.shieldGranted,
  grants:[...byGrant].sort(([a],[b])=>a.localeCompare(b)).map(([key,g])=>({key,...g,mean:g.amount/g.count})),
  firstGrants:grants.slice(0,8).map(e=>({atMs:e.atMs,type:e.type,abilityId:e.abilityId,targetId:e.targetId,amount:e.amount??0}))};
}
function outputAmount(result:CombatResult,i:number,channel:OutputChannel){
 const actor=result.players[i].definition;
 const kinds=channel==='abilityDamagePct'?['damage','dot']:['heal','hot','shield'];
 const eventKinds=channel==='abilityDamagePct'?['damage','dot_tick']:['heal','hot_tick','shield'];
 const ids=new Set(actor.abilities.filter(a=>a.effects.some(e=>kinds.includes(e.kind))).map(a=>a.id));
 return result.events.filter(e=>e.actorId===actor.id&&e.abilityId&&ids.has(e.abilityId)&&eventKinds.includes(e.type)).reduce((n,e)=>n+(e.amount??0),0);
}
function reviewOutputDelta(input:CombatInput,compiled:readonly CombatantDefinition[],ids:readonly ClassIdV2[],spec:number,boss:string,party:number){
 assert.ok(compiled.every(a=>a.combatV2&&outputChannels.every(k=>(a.combatV2!.equipmentEffects?.[k]??0)===0)&&
  (a.combatV2.equipmentEffects?.hexPotencyPct??0)===0&&(a.combatV2.equipmentEffects?.shieldStrengthPct??0)===0&&
  !a.tags?.includes(launchTag)));
 const replay=(unified:boolean,index=-1,channel:OutputChannel='abilityDamagePct')=>{
  const players=compiled.map((a,i)=>{
   const effects=a.combatV2!.equipmentEffects!;
   assert.ok(effects);
   return {...a,tags:unified?[...(a.tags??[]),launchTag]:a.tags,combatV2:{...a.combatV2!,equipmentEffects:{...effects,...(i===index?{[channel]:.05}:{})}}};
  });
  return simulateCombatWithServerAuthoritiesV2({...input,players},{aiPolicy:'tactical'});
 };
 const historicalBase=replay(false),unifiedBase=replay(true);
 // With neither output nor retired channels active, the semantics switch
 // alone must not alter actual combat events.
 assert.deepEqual(unifiedBase.events,historicalBase.events);
 for(const [i,classId] of ids.entries())for(const channel of outputChannels){
  const historical=replay(false,i,channel),unified=replay(true,i,channel);
  assert.ok(unified.players.every(p=>p.definition.tags?.includes(launchTag)));
  assert.equal(unified.players[i].definition.combatV2?.equipmentEffects?.[channel],.05);
  assert.deepEqual(historical.players[i].definition.stats,unified.players[i].definition.stats);
  const a=compiled[i];
  const relevant=channel==='abilityDamagePct'?['damage','dot']:['heal','hot','shield'];
  const selectedEffects=[...new Set(a.abilities.flatMap(s=>s.effects.map(e=>e.kind)).filter(k=>relevant.includes(k)))].sort();
  const measurements=[measure(historical,i),measure(historicalBase,i),measure(unified,i),measure(unifiedBase,i)] as const;
  const outputs=[outputAmount(historical,i,channel),outputAmount(unified,i,channel),outputAmount(historicalBase,i,channel),outputAmount(unifiedBase,i,channel)] as const;
  assert.ok(measurements.flatMap(x=>Object.values(x)).every(Number.isFinite));
  assert.ok(outputs.every(x=>Number.isFinite(x)&&x>=0));
  if(channel==='forgeHealingPowerPct'&&outputs[1]<outputs[3]-1e-6){
   recoveryOutliers.push({classId,spec,boss,party,seed:input.seed,selectedEffects,
    baseline:recoveryBreakdown(unifiedBase,i),boosted:recoveryBreakdown(unified,i)});
  }
  outputRows.push({classId,spec,boss,party,channel,historical:measurements[0],historicalBase:measurements[1],unified:measurements[2],unifiedBase:measurements[3],selectedEffects,historicalOutput:outputs[0],unifiedOutput:outputs[1],historicalBaseOutput:outputs[2],unifiedBaseOutput:outputs[3]});
 }
}
// Supplemental sensitivity audit, not a claim that 75–100% nominal
// Speed is attainable through launch gear. Reuse the compiled kits and
// raw pressure enemies, hold intrinsic class stats constant, and change
// one wearer's Speed allocation at a time. No CP or new authority.
const speedLevels=[.30,.50,.75,1] as const;
const speedRows:{classId:ClassIdV2;spec:number;boss:string;party:number;nominal:number;effective:number;before:Measurement;after:Measurement;basicBefore:number;basicAfter:number;castBefore:number;castAfter:number}[]=[];
// Both internal output lanes represent ONE player-facing Ability Power
// investment. Equal nominal probes are sensitivity tests, not equal
// equipment cost or approved Combat Power weights.
const powerLevels=[.05,.10,.20] as const;
type CanonicalArm='ability_power'|'speed_5pct'|'hybrid';
type CanonicalMeasurement=Measurement&{classDamage:number;classHealing:number;classShields:number};
type CanonicalRow={classId:ClassIdV2;spec:number;boss:string;party:number;arm:CanonicalArm;speed:number;abilityPower:number;before:CanonicalMeasurement;after:CanonicalMeasurement;interaction?:Record<string,number>};
const canonicalRows:CanonicalRow[]=[];
const speedRecoveryOutliers:unknown[]=[];

function canonicalMeasure(r:CombatResult,i:number):CanonicalMeasurement{
 const actor=r.players[i].definition,ids=new Set(actor.abilities.map(a=>a.id));
 const own=r.events.filter(e=>e.actorId===actor.id&&e.abilityId&&ids.has(e.abilityId));
 const sum=(kinds:readonly string[])=>own.filter(e=>kinds.includes(e.type)).reduce((n,e)=>n+(e.amount??0),0);
 return {...measure(r,i),classDamage:sum(['damage','dot_tick']),classHealing:sum(['heal','hot_tick']),classShields:sum(['shield'])};
}
const canonicalMetrics=['dps','healing','shieldGranted','absorbed','partyHp','partyAlive','victory','incomingHpDamage','classDamage','classHealing','classShields'] as const satisfies readonly (keyof CanonicalMeasurement)[];
function reviewSpeedPressure(input:CombatInput,compiled:readonly CombatantDefinition[],ids:readonly ClassIdV2[],spec:number,boss:string,party:number){
 const replay=(index=-1,nominal=0,abilityPower=0)=>{
  const players=compiled.map((a,i)=>{
   const raw=i===index?nominal:0,power=i===index?abilityPower:0,projection=simplifiedSpeedProjectionQA(raw);
   const e=a.combatV2!.equipmentEffects!;
   assert.ok(e&&Number.isFinite(a.stats.haste)&&e.evasionPp===0&&(e.abilityDamagePct??0)===0&&(e.forgeHealingPowerPct??0)===0);
   return {...a,tags:[...(a.tags??[]),launchTag,SIMPLIFIED_STAT_TAG_V2],stats:{...a.stats,haste:a.stats.haste+projection.haste},
    combatV2:{...a.combatV2!,simplifiedStatTotalsQA:{speed:raw,abilityPower:power},equipmentEffects:{...e,evasionPp:projection.evasionPp,abilityDamagePct:power,forgeHealingPowerPct:power}}};
  });
  return simulateCombatWithServerAuthoritiesV2({...input,players},{aiPolicy:'tactical'});
 };
 const baseline=replay();
 const counts=(r:CombatResult,i:number)=>{
  const a=r.players[i].definition,events=r.events.filter(e=>e.actorId===a.id);
  return {basic:events.filter(e=>e.abilityId==='BASIC'&&['damage','miss'].includes(e.type)).length,
   casts:events.filter(e=>e.type==='cast_start').length};
 };
 const speed30=new Map<number,CombatResult>();
 for(const [i,classId] of ids.entries())for(const nominal of speedLevels){
  const next=replay(i,nominal),before=measure(baseline,i),after=measure(next,i),a=counts(baseline,i),b=counts(next,i),effective=simplifiedSpeedProjectionQA(nominal).haste;
  assert.ok([...Object.values(before),...Object.values(after)].every(Number.isFinite));
  assert.equal(next.players[i].definition.combatV2?.simplifiedStatTotalsQA?.speed,nominal);
  assert.equal(next.players[i].definition.combatV2?.equipmentEffects?.evasionPp,simplifiedSpeedProjectionQA(nominal).evasionPp);
  for(let j=0;j<compiled.length;j++)if(j!==i)assert.deepEqual(next.players[j].definition,baseline.players[j].definition);
  speedRows.push({classId,spec,boss,party,nominal,effective,before,after,basicBefore:a.basic,basicAfter:b.basic,castBefore:a.casts,castAfter:b.casts});
  if(after.healing<before.healing-1e-6||after.shieldGranted<before.shieldGranted-1e-6||after.victory<before.victory||after.partyAlive<before.partyAlive){
   speedRecoveryOutliers.push({classId,spec,boss,party,seed:input.seed,nominal,effective,before:recoveryBreakdown(baseline,i),after:recoveryBreakdown(next,i),
    basicAttempts:{before:a.basic,after:b.basic},castStarts:{before:a.casts,after:b.casts},
    healingPerSecondDelta:after.healing-before.healing,shieldGrantDelta:after.shieldGranted-before.shieldGranted});
  }
  if(nominal===.30)speed30.set(i,next);
 }
 for(const [i,classId] of ids.entries()){
  const before=canonicalMeasure(baseline,i);
  const add=(arm:CanonicalArm,speed:number,abilityPower:number)=>{
   const next=replay(i,speed,abilityPower),after=canonicalMeasure(next,i);
   assert.ok([...Object.values(before),...Object.values(after)].every(Number.isFinite));
   const a=next.players[i].definition,e=a.combatV2!.equipmentEffects!;
   assert.deepEqual(a.combatV2?.simplifiedStatTotalsQA,{speed,abilityPower});
   assert.equal(e.abilityDamagePct,abilityPower);assert.equal(e.forgeHealingPowerPct,abilityPower);
   assert.equal(e.evasionPp,simplifiedSpeedProjectionQA(speed).evasionPp);
   assert.deepEqual(a.abilities,baseline.players[i].definition.abilities);
   for(let j=0;j<compiled.length;j++)if(j!==i)assert.deepEqual(next.players[j].definition,baseline.players[j].definition);
   const row:CanonicalRow={classId,spec,boss,party,arm,speed,abilityPower,before,after};
   canonicalRows.push(row);return row;
  };
  add('speed_5pct',.05,0);
  const isolated=powerLevels.map(power=>add('ability_power',0,power));
  const hybrid=add('hybrid',.30,.10),speedOnly=canonicalMeasure(speed30.get(i)!,i),powerOnly=isolated.find(r=>r.abilityPower===.10)!.after;
  // Difference-in-differences, diagnostic only: cumulative realized output
  // is affected by timing, RNG and encounter duration. Do not price it as
  // a third independent stat or assert that all realized gains are positive.
  hybrid.interaction=Object.fromEntries(canonicalMetrics.map(k=>[k,hybrid.after[k]-speedOnly[k]-powerOnly[k]+before[k]]));
 }
}
const fixedReference=new Map(bosses.map(boss=>{
 const roster=classes.map(c=>launchPlayer(CLASS_NAMES_V2[c],boss.level));
 return [boss.id,{averageHp:roster.reduce((n,p)=>n+p.stats.maxHp,0)/roster.length,
  partyAttack:4*roster.reduce((n,p)=>n+p.stats.attackPower,0)/roster.length}] as const;
}));
for(const [partyIndex,ids] of parties.entries())for(const spec of [0,1] as const)
 for(const boss of bosses)for(const seedIndex of [0,1]){
  const f=ids.map(c=>setup(c,spec,boss,profiles[1]));
  const players=f.map(x=>x.actor);
  const builds=f.map((x,i)=>({...x.build,selected:{...x.build.selected,
   activeSkills:selectReviewSkillLoadoutV2(ids[i],x.build.selected.specializationId!,x.actor,boss.id,'targeted').activeSkills}}));
  const initial=f.map((x,i)=>neutralGear(builds[i],x.runtime,x.signedPort));
  const runtime=initial.map(x=>x.runtime),traitPorts=initial.map(x=>x.port);
  // One fixed reference per boss, never rescaled to the tested composition.
  const {averageHp,partyAttack}=fixedReference.get(boss.id)!;
  const raw=f[0].input.enemies[0];
  const enemy:CombatantDefinition={...raw,stats:{...raw.stats,
   attackPower:Math.round(averageHp*.30),maxHp:Math.round(partyAttack*24)}};
  const suffix=[partyIndex,spec,boss.id,'heavy',seedIndex].join('_');
  const seed='EQUIP_PRESSURE_'+suffix,runId='RUN_EQUIP_'+suffix,nodeId='BOSS';
  const input:CombatInput={seed,players,enemies:[enemy],maxDurationMs:90000,tickMs:100};
  const candidate=preparePartyEnemyKitsV2(input.enemies,{
   ruleset:ENEMY_V2_RULESET,serverSeed:seed,encounterId:runId+':'+nodeId,
   region:boss.region,equipmentTier:boss.tier,eliteEnemyIds:[]});
  const snapshot:PersistedEnemyKitV2={...candidate,source:'server-persisted-v2',revision:3};
  const roster:ReadyRosterMember[]=ids.map((classId,i)=>({
   accountId:traitPorts[i].accountId,characterId:runtime[i].characterId,
   ticketId:'TICKET_'+i,role:CLASS_ROLES_V2[classId],originalEnqueuedAtMs:1,
   loadoutId:'LOADOUT_'+i,loadoutRevision:11,loadoutSnapshotHash:'c'.repeat(63)+i}));
  const readyCheck:ReadyCheckRecord={id:'READY_AI',partyId:'PARTY_AI',rosterRevision:5,
   roster,accepts:Object.fromEntries(roster.map(r=>[r.accountId,true])),
   status:'committed',openedAtMs:1,closesAtMs:1000};
  const frozenRoster=ids.map((classId,i)=>({
   accountId:roster[i].accountId,characterId:roster[i].characterId,classId,
   loadoutId:roster[i].loadoutId,revision:roster[i].loadoutRevision,
   snapshotHash:roster[i].loadoutSnapshotHash,readiness:{role:CLASS_ROLES_V2[classId]},
  } as unknown as FrozenLoadoutSnapshot));
  const party:TrustedPersistedPartyExecutionV2={runId,nodeId,encounterRevision:3,stateRevision:7,
   contentVersion:'content_v2',balanceVersion:'balance_v2',readyCheck,frozenRoster,traitPorts,
   enemyKit:{snapshot,verifyPersisted:(_row,digest)=>/^[0-9a-f]{64}$/.test(digest)},
   verifyPersisted:(binding,_sources,digest)=>binding.runId===runId&&digest===binding.combatInputDigest};

  const run=(gear:Gear[])=>simulateUnifiedEquipmentPersistedPartyCombatV2(
   input,gear.map(g=>g.build),gear.map(g=>g.runtime),{...party,traitPorts:gear.map(g=>g.port)},
   true,false,'tactical',ACTION_STREAM_RNG_QA_V2);
  const base=run(initial);
  assert.equal(base.combat.events[0].detail,ACTION_STREAM_RNG_QA_V2);
  assert.ok(base.equipmentEvidence.every(e=>e.baseSources.length===10&&e.affixSources.length===0));
  if(seedIndex===0&&partyIndex===0)assert.deepEqual(base,run(initial));
  if(seedIndex===0)reviewOutputDelta(input,base.combat.players.map(p=>p.definition),ids,spec,boss.id,partyIndex);
  if(seedIndex===0)reviewSpeedPressure(input,base.combat.players.map(p=>p.definition),ids,spec,boss.id,partyIndex);
  for(const [i,classId] of ids.entries())for(const arm of arms){
   const variant=vary(initial[i],arm),gear=initial.map((g,j)=>j===i?variant:g);
   const next=run(gear);
   const a=base.equipmentEvidence[i],b=next.equipmentEvidence[i];
   assert.equal(b.baseSources.length,10);
   assert.deepEqual(b.statStages.classOnly,a.statStages.classOnly);
   assert.deepEqual(b.statStages.afterSkills,a.statStages.afterSkills);
   for(let j=0;j<4;j++)if(j!==i){
    assert.deepEqual(next.equipmentEvidence[j],base.equipmentEvidence[j]);
    assert.deepEqual(next.combat.players[j].definition,base.combat.players[j].definition);
   }
   assert.deepEqual(next.combat.enemies.map(x=>x.definition),base.combat.enemies.map(x=>x.definition));
   if(arm.startsWith('affix:')){
    assert.deepEqual(b.statStages.afterItemBase,a.statStages.afterItemBase);
    assert.deepEqual(b.statStages.afterSets,a.statStages.afterSets);
    assert.equal(b.affixSources.length,1);
    assert.equal(b.affixSources[0].id,arm.slice(6));
    assert.equal(b.affixSources[0].value,.05);
   }else if(arm.startsWith('set-six-to-')){
    assert.deepEqual(b.statStages.afterItemBase,a.statStages.afterItemBase);
    assert.equal(a.setEffects.length,3);
    assert.equal(b.setEffects.length,arm==='set-six-to-five'?2:arm==='set-six-to-three'?1:0);
   }else{
    assert.equal(b.affixSources.length,0);
    const key=initial[i].runtime.definitionsByItemId[initial[i].runtime.instancesById[initial[i].build.selected.equipment.chest!].itemId].primaryStats;
    for(const k of Object.keys(key) as (keyof CombatStats)[])
      assert.ok(arm==='base-plus-10pct'||arm==='quality-100'?b.statStages.afterItemBase[k]>a.statStages.afterItemBase[k]:b.statStages.afterItemBase[k]<a.statStages.afterItemBase[k]);
   }
   const before=measure(base.combat,i),after=measure(next.combat,i);
   assert.ok([...Object.values(before),...Object.values(after)].every(Number.isFinite));
   // Reuse the already computed matched encounters: no extra simulation,
   // no rescaling of the reference after gear changes.
   ratingTrials.push({classId,spec,boss:boss.id,arm,before,after,rating:compareRoleRatingCandidatesQA(classId,a.statStages.afterSkills,a.statStages.afterAffixes,b.statStages.afterAffixes,base.combat.players[i].definition.combatV2?.equipmentEffects,next.combat.players[i].definition.combatV2?.equipmentEffects)});
   // Only single-channel matched changes are used for per-unit evidence.
   const advanced=observeAdvancedChannelQA({classId,spec,boss:boss.id,arm,before,after,beforeEffects:base.combat.players[i].definition.combatV2?.equipmentEffects,afterEffects:next.combat.players[i].definition.combatV2?.equipmentEffects,actor:base.combat.players[i].definition,enemies:base.combat.enemies.map(e=>e.definition)});
   if(advanced)advancedTrials.push(advanced);
   rows.push({classId,spec,boss:boss.id,arm,before,after,statDelta:Object.fromEntries(statKeys.map(k=>[k,b.statStages.afterAffixes[k]-a.statStages.afterAffixes[k]]))});
  }
 }
assert.equal(rows.length,3*2*6*2*4*arms.length);
const groups=new Map<string,Row[]>();
for(const row of rows){
 const key=[CLASS_ROLES_V2[row.classId],row.classId,row.arm].join('|');
 (groups.get(key)??(groups.set(key,[]),groups.get(key)!)).push(row);
}
const summarize=(rs:Row[])=>{
 const fields=Object.keys(rs[0].before) as (keyof Measurement)[];
 const mean=(fn:(row:Row)=>number)=>rs.reduce((n,row)=>n+fn(row),0)/rs.length;
 return {cases:rs.length,meanDeltas:Object.fromEntries(fields.map(k=>[k,mean(r=>r.after[k]-r.before[k])])),
  meanStatDeltas:Object.fromEntries(statKeys.map(k=>[k,mean(r=>r.statDelta[k])])),
  victoryLosses:rs.filter(r=>r.after.victory<r.before.victory).length,
  survivorLosses:rs.filter(r=>r.after.partyAlive<r.before.partyAlive).length,
  survivorGains:rs.filter(r=>r.after.partyAlive>r.before.partyAlive).length};
};
console.log('EQUIPMENT_MARGINAL_PRESSURE '+JSON.stringify({kind:'SYNTHETIC_GEAR_MARGINALS_NOT_CP',
 policy:ACTION_STREAM_RNG_QA_V2,comparisons:rows.length,baseEncounters:72,arms,
 base:'ten epic Q50, six-piece set, no ordinary or sidecar rolls, existing signature traits',
 byClass:Object.fromEntries([...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,rs])=>[key,summarize(rs)])),
 caveat:'5% rolls are QA probes, not authored mint ranges; no gem projection or final CP certification'}));

const ratingReview=summarizeRoleRatingTrialsQA(ratingTrials);
assert.equal(ratingReview.comparisons,rows.length);
assert.equal(ratingReview.coverage.classes,9);assert.equal(ratingReview.coverage.classSpecs,18);assert.equal(ratingReview.coverage.bosses,6);
assert.equal(ratingReview.cpApproved,false);
console.log('ROLE_RATING_CANDIDATES '+JSON.stringify(ratingReview));

const advancedReview=summarizeAdvancedChannelsQA(advancedTrials);
assert.equal(advancedReview.channels.length,9);
assert.ok(advancedReview.channels.every(c=>c.trials>0),'Each advanced channel must appear in matched probes');
assert.equal(advancedReview.mixedTrialsExcluded,0);
for(const retired of ['tenacityPp','hexPotencyPct','shieldStrengthPct'])assert.equal(advancedReview.channels.find(c=>c.channel===retired)!.eligibleForLaunchValuation,false);
console.log('ADVANCED_CHANNEL_CALIBRATION '+JSON.stringify(advancedReview));
assert.equal(outputRows.length,3*2*6*4*2);
assert.equal(new Set(outputRows.map(r=>r.classId+'|'+r.spec)).size,18);
assert.equal(new Set(outputRows.map(r=>r.boss)).size,6);
assert.equal(new Set(outputRows.map(r=>[r.classId,r.spec,r.boss,r.party,r.channel].join('|'))).size,outputRows.length);
const outputGroups=new Map<string,typeof outputRows>();
for(const row of outputRows){
 const key=[row.classId,row.spec,row.channel].join('|');
 const group=outputGroups.get(key)??[];group.push(row);outputGroups.set(key,group);
}
console.log('UNIFIED_CLASS_OUTPUT_DELTA '+JSON.stringify({
 scope:'COMPILED_KIT_REPLAY_SYNTHETIC_GEAR_NO_PRIVATE_AUTHORITIES',
 comparisons:outputRows.length,simulationCount:3*2*6*(2+4*2*2),bonusPct:5,seedIndex:0,
 rng:'legacy_cursor_same_seed_not_action_stream_paired',cpApproved:false,releaseEnabled:false,
 byClassSpec:[...outputGroups].map(([key,rs])=>({key,cases:rs.length,
 selectedEffects:[...new Set(rs.flatMap(r=>r.selectedEffects))].sort(),
 noSelectedEffect:rs.filter(r=>!r.selectedEffects.length).length,
 noUnifiedBaselineOutput:rs.filter(r=>r.unifiedBaseOutput===0).length,
 historicalDelta:rs.reduce((n,r)=>n+r.historicalOutput-r.historicalBaseOutput,0)/rs.length,
 unifiedDelta:rs.reduce((n,r)=>n+r.unifiedOutput-r.unifiedBaseOutput,0)/rs.length,
 historicalVictoryLosses:rs.filter(r=>r.historical.victory<r.historicalBase.victory).length,
 unifiedVictoryLosses:rs.filter(r=>r.unified.victory<r.unifiedBase.victory).length,
 unifiedSurvivorLosses:rs.filter(r=>r.unified.partyAlive<r.unifiedBase.partyAlive).length,
 unifiedMeanShieldDelta:rs.reduce((n,r)=>n+r.unified.shieldGranted-r.unifiedBase.shieldGranted,0)/rs.length,
 unifiedMeanHealingDelta:rs.reduce((n,r)=>n+r.unified.healing-r.unifiedBase.healing,0)/rs.length,
 unifiedMeanDpsDelta:rs.reduce((n,r)=>n+r.unified.dps-r.unifiedBase.dps,0)/rs.length,
 })),
 recoveryOutlierCount:recoveryOutliers.length,
 caveats:['synthetic ten-slot gear, not exact core rolls','raw pressure enemy, no authored boss mechanics','legacy RNG cursor may diverge after changed outcomes','output is realized after combat, not raw multiplier','not final CP or integrated balance']
}));

console.log('UNIFIED_RECOVERY_OUTLIERS '+JSON.stringify({scope:'CUMULATIVE_EFFECT_DIAGNOSTIC_NOT_CP',cases:recoveryOutliers,limitations:['Grant amounts are recorded by ability and recipient; party absorption is not caster attribution.','Cast timing, target selection, reactive effects, encounter duration and RNG may differ. No coefficient change implied.']}));

assert.equal(speedRows.length,3*2*6*4*speedLevels.length);
assert.equal(new Set(speedRows.map(r=>r.classId+'|'+r.spec)).size,18);
assert.equal(new Set(speedRows.map(r=>r.boss)).size,6);
const speedGroups=new Map<string,typeof speedRows>();
for(const row of speedRows){
 const key=[CLASS_ROLES_V2[row.classId],row.classId,row.spec,row.nominal].join('|');
 const group=speedGroups.get(key)??[];group.push(row);speedGroups.set(key,group);
}
console.log('SIMPLIFIED_SPEED_PRESSURE '+JSON.stringify({
 scope:'COMPILED_KIT_REPLAY_SYNTHETIC_SPEED_NO_PRIVATE_AUTHORITIES',
 comparisons:speedRows.length,simulationCount:3*2*6*(1+4*speedLevels.length),nominalLevels:speedLevels,
 cpApproved:false,releaseEnabled:false,
 byClassSpec:[...speedGroups].map(([key,rs])=>({key,cases:rs.length,effective:rs[0].effective,
 meanDpsDelta:rs.reduce((n,r)=>n+r.after.dps-r.before.dps,0)/rs.length,
 meanHealingDelta:rs.reduce((n,r)=>n+r.after.healing-r.before.healing,0)/rs.length,
 meanShieldDelta:rs.reduce((n,r)=>n+r.after.shieldGranted-r.before.shieldGranted,0)/rs.length,
 meanIncomingHpDamageDelta:rs.reduce((n,r)=>n+r.after.incomingHpDamage-r.before.incomingHpDamage,0)/rs.length,
 meanBasicHitAttemptDelta:rs.reduce((n,r)=>n+r.basicAfter-r.basicBefore,0)/rs.length,
 meanCastStartDelta:rs.reduce((n,r)=>n+r.castAfter-r.castBefore,0)/rs.length,
 victoryLosses:rs.filter(r=>r.after.victory<r.before.victory).length,
 victoryGains:rs.filter(r=>r.after.victory>r.before.victory).length,
 survivorLosses:rs.filter(r=>r.after.partyAlive<r.before.partyAlive).length
 })),
 caveats:['synthetic Speed stress levels, not attainable gear proof','compiled kit retains intrinsic stats','raw pressure enemy, no authored boss mechanics','legacy RNG cursor may diverge','cast starts exclude instant abilities','not final CP or integrated balance']
}));

assert.equal(canonicalRows.length,3*2*6*4*5);
assert.equal(canonicalRows.filter(r=>r.arm==='ability_power').length,432);
assert.equal(canonicalRows.filter(r=>r.arm==='speed_5pct').length,144);
assert.equal(canonicalRows.filter(r=>r.arm==='hybrid').length,144);
assert.equal(new Set(canonicalRows.map(r=>r.classId+'|'+r.spec)).size,18);
assert.equal(new Set(canonicalRows.map(r=>r.boss)).size,6);
assert.equal(new Set(canonicalRows.map(r=>[r.classId,r.spec,r.boss,r.party,r.arm,r.speed,r.abilityPower].join('|'))).size,canonicalRows.length);
const canonicalGroups=new Map<string,CanonicalRow[]>();
for(const row of canonicalRows){
 const key=[CLASS_ROLES_V2[row.classId],row.classId,row.spec,row.arm,row.speed,row.abilityPower].join('|');
 const group=canonicalGroups.get(key)??[];group.push(row);canonicalGroups.set(key,group);
}
console.log('SIMPLIFIED_ABILITY_POWER_PRESSURE '+JSON.stringify({
 scope:'COMPILED_KIT_REPLAY_CANONICAL_OUTPUT_SENSITIVITY',
 comparisons:canonicalRows.length,additionalSimulationCount:canonicalRows.length,sharedBaselineReplays:36,
 isolatedPowerComparisons:432,matchedLowSpeedComparisons:144,hybridComparisons:144,cpApproved:false,releaseEnabled:false,
 byClassSpec:[...canonicalGroups].map(([key,rs])=>({key,cases:rs.length,
  outcomes:canonicalMetrics.map(metric=>{
   const deltas=rs.map(r=>r.after[metric]-r.before[metric]);
   const interactions=rs.flatMap(r=>r.interaction?[r.interaction[metric]]:[]);
   return {metric,mean:deltas.reduce((n,x)=>n+x,0)/rs.length,min:Math.min(...deltas),max:Math.max(...deltas),
    negative:deltas.filter(x=>x< -1e-6).length,zero:deltas.filter(x=>Math.abs(x)<=1e-6).length,positive:deltas.filter(x=>x>1e-6).length,
    ...(interactions.length?{meanInteraction:interactions.reduce((n,x)=>n+x,0)/interactions.length}:{})};
  }),
  classDamageExposure:rs.filter(r=>r.before.classDamage>0).length,
  classHealingExposure:rs.filter(r=>r.before.classHealing>0).length,
  classShieldExposure:rs.filter(r=>r.before.classShields>0).length,
  victoryLosses:rs.filter(r=>r.after.victory<r.before.victory).length,
  survivorLosses:rs.filter(r=>r.after.partyAlive<r.before.partyAlive).length
 })),
 limitations:['same seed legacy cursor, not action-stream paired','raw pressure enemies','synthetic additions not attainable gear proof','equal nominal Speed and Ability Power is not equal item budget','realized class effects are not universal per-cast multipliers','hybrid interaction is not a third stat','no approved CP weights']
}));

// Upper bounds for one canonical random roll + one max-grade stat gem
// per slot, not a simultaneous loadout or rarity/availability forecast.
// Source policy explicitly permits the same pool on all core slots.
// Fixed innates, skills, sets, companions, sync and server caps are separate.
const socketRollCeiling=1.2;
const budgetEnvelope=(stat:'speed_pp'|'ability_power_pct')=>{
 const affix=SIMPLIFIED_CORE_AFFIXES.find(a=>a.id===stat)!;
 const gem=SIMPLIFIED_STAT_GEMS_V2.find(g=>g.stat===stat)!;
 const roll=affix.ranges[4][1]/100,socket=gem.values[5]*socketRollCeiling;
 const slotCount=GEAR_SLOTS_V2.length,rollCeiling=slotCount*roll,socketCeiling=slotCount*socket;
 return {stat,slotCount,perCopyRoll:roll,perCopySocket:socket,rollCeiling,socketCeiling,nominalUpperEnvelope:rollCeiling+socketCeiling};
};
const speedBudget=budgetEnvelope('speed_pp'),powerBudget=budgetEnvelope('ability_power_pct');
assert.equal(speedBudget.slotCount,10);assert.ok(Math.abs(speedBudget.nominalUpperEnvelope-.432)<1e-9);
assert.ok(Math.abs(powerBudget.nominalUpperEnvelope-.828)<1e-9);
console.log('SIMPLIFIED_STAT_BUDGET_ENVELOPE '+JSON.stringify({
 speed:speedBudget,abilityPower:powerBudget,
 speedProjection:simplifiedSpeedProjectionQA(speedBudget.nominalUpperEnvelope),
 scope:'SEPARATE_MATHEMATICAL_CEILINGS_NOT_ATTAINABLE_LOADOUTS',
 excludes:['fixed innates','skills','sets','companions','sync','temporary effects','server caps','socket availability','rarity probability'],
 cpApproved:false,releaseEnabled:false
}));

// CP preparation, not CP assignment. Compare equal *nominal* 5pp
// investments on exactly the same class/spec/party/boss baseline. Do not
// combine damage, protection and recovery into a guessed utility target.
const pairKey=(r:CanonicalRow)=>[r.classId,r.spec,r.boss,r.party].join('|');
const matchedPower=new Map(canonicalRows.filter(r=>r.arm==='ability_power'&&r.abilityPower===.05).map(r=>[pairKey(r),r]));
const lowSpeed=canonicalRows.filter(r=>r.arm==='speed_5pct');
assert.equal(lowSpeed.length,144);assert.equal(matchedPower.size,144);
assert.equal(new Set(lowSpeed.map(pairKey)).size,144);
const ratingEvidenceGroups=new Map<string,{speed:CanonicalRow;power:CanonicalRow}[]>();
for(const speed of lowSpeed){
 const power=matchedPower.get(pairKey(speed));assert.ok(power,'missing matched 5pp power arm');
 assert.deepEqual(speed.before,power.before);
 assert.equal(speed.speed,.05);assert.equal(speed.abilityPower,0);
 assert.equal(power.speed,0);assert.equal(power.abilityPower,.05);
 const key=[CLASS_ROLES_V2[speed.classId],speed.classId,speed.spec].join('|');
 const group=ratingEvidenceGroups.get(key)??[];group.push({speed,power});ratingEvidenceGroups.set(key,group);
}
assert.equal(ratingEvidenceGroups.size,18);
const pricedMetrics=['dps','classDamage','classHealing','classShields','partyAlive','partyHp','victory','incomingHpDamage'] as const;
const summarizePairedMetric=(group:{speed:CanonicalRow;power:CanonicalRow}[],metric:typeof pricedMetrics[number])=>{
 const polarity=metric==='incomingHpDamage'?-1:1;
 const pairs=group.map(({speed,power})=>({base:speed.before[metric],speed:polarity*(speed.after[metric]-speed.before[metric]),power:polarity*(power.after[metric]-power.before[metric])}));
 const mean=(values:number[])=>values.length?values.reduce((n,x)=>n+x,0)/values.length:null;
 const exposure=pairs.filter(p=>p.base>1e-6);
 return {metric,cases:pairs.length,positiveBaselineCases:exposure.length,
  speedMeanPerNominalPp:mean(pairs.map(p=>p.speed/5)),powerMeanPerNominalPp:mean(pairs.map(p=>p.power/5)),
  speedMeanRelativePercentPerNominalPp:mean(exposure.map(p=>p.speed/p.base*100/5)),
  powerMeanRelativePercentPerNominalPp:mean(exposure.map(p=>p.power/p.base*100/5)),
  speedHigher:pairs.filter(p=>p.speed-p.power>1e-6).length,powerHigher:pairs.filter(p=>p.power-p.speed>1e-6).length,
  tied:pairs.filter(p=>Math.abs(p.speed-p.power)<=1e-6).length};
};
console.log('CANONICAL_CP_PAIRED_EVIDENCE '+JSON.stringify({
 version:'eq2-canonical-cp-paired-evidence-v1',scope:'SYNTHETIC_5PP_MATCHED_NOMINAL_NOT_ITEM_BUDGET',
 comparedStats:['speed','abilityPower'],pairedCases:lowSpeed.length,classSpecs:ratingEvidenceGroups.size,
 byClassSpec:[...ratingEvidenceGroups].map(([key,group])=>({key,cases:group.length,metrics:pricedMetrics.map(metric=>summarizePairedMetric(group,metric))})),
 weights:null,cp:null,cpApproved:false,canGateContent:false,releaseEnabled:false,
 blockers:['action-stream paired verified encounters','attainable item-budget comparisons','all ten canonical stats','conditional effects and companion valuation','cross-role and held-out validation']
}));

console.log('SIMPLIFIED_SPEED_RECOVERY_OUTLIERS '+JSON.stringify({scope:'CUMULATIVE_RECOVERY_DIAGNOSTIC_NO_CP',cases:speedRecoveryOutliers.length,
 rows:speedRecoveryOutliers,limitations:['no new simulation','effective healing per second and total shield grants are different units','per-grant observations reflect targeting, combat duration and rotation','same seed legacy cursor may diverge','no balance coefficient change implied']}));
