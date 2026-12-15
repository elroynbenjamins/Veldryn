// Run only with all four gem gates enabled in a disposable CI checkout.
// No hosted services, account credentials or changes to released constants.
import {strict as assert} from 'node:assert';
import {GEM_TRANSITION_ENABLED_V2,NATIVE_STAT_GEMS_ENABLED_V2,NATIVE_EFFECT_GEMS_ENABLED_V2,NATIVE_HUNT_GEM_REWARDS_ENABLED_V2,NATIVE_HUNT_GEM_REWARDS_PAUSE_NEXT_INTERVAL_V2} from '../../../apps/mobile/src/content/gem-transition-v2';
import {createCharacter,newGame,effectiveStats,startCombat,claimActivity} from '../../../apps/mobile/src/core/game';
import {executeGameCommand} from '../../../apps/mobile/src/core/game-commands';
import {gemStorageQuantity,storePouchGem} from '../../../apps/mobile/src/core/gem-pouch';
import {gemRefineRecipeIdV1,gemCombineRecipeIdV1} from '../../../apps/mobile/src/core/gem-progression-v1';
import {startGemRefinement,startGemCombine,claimForgeJob} from '../../../apps/mobile/src/core/equipment-crafting-queue';
import {gemSocketAvailable} from '../../../apps/mobile/src/core/equipment-enhancement';
import {legacyCharacterTotalXpAtLevel,totalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {V33_EQUIPMENT_RECIPES} from '../../../apps/mobile/src/content/equipment-recipes-v33';
import {itemDef} from '../../../apps/mobile/src/content/items';
import {noviceItemId,noviceSetFor} from '../../../apps/mobile/src/content/novice-sets';
import {MONSTERS} from '../../../apps/mobile/src/content/monsters';
import {nativeGemRewardItemIdV2} from '../../../apps/mobile/src/content/gem-reward-identities-v2';
import type {CraftedGearInstance} from '../../../apps/mobile/src/core/types';
import {deriveOnlineCoopLoadout} from '../coop-loadout';
import {resolveAndFreezeLoadout} from '../../src/server/coop/loadout-snapshots';
import {combatantFromVerifiedSnapshot} from '../../src/server/combat/snapshot-adapter';
import {simulateCombat} from '../../src/server/combat/engine';
function run(){
 const gates=[GEM_TRANSITION_ENABLED_V2,NATIVE_STAT_GEMS_ENABLED_V2,NATIVE_EFFECT_GEMS_ENABLED_V2,NATIVE_HUNT_GEM_REWARDS_ENABLED_V2];
 if(gates.every(x=>!x)){
  if(process.env.GEMS_V2_GATE_ON_QA==='1')throw Error('gate-on CI must actually enable all gates');
  console.log('SKIP native release enabled smoke: all release gates disabled');return;
 }
 assert.ok(gates.every(Boolean),'do not rehearse a partially activated candidate');
 const now=Date.UTC(2026,11,15,12);
 const raw='raw_gem:stat2_fortitude:g1',stat='gem:stat2_fortitude:g1',effect='gem:effect2_predator:g5';
 let state=createCharacter(newGame(now),'IRONWARDEN','Gem Gate QA');
 state.character!.level=25;state.character!.xp=legacyCharacterTotalXpAtLevel(25);
 state.character!.gold=100000;
 state.character!.equipment=Object.fromEntries(noviceSetFor('IRONWARDEN').slots.map(slot=>[slot,noviceItemId('IRONWARDEN',slot)]));
 state.skills=state.skills.map(row=>row.skillId==='enchanting'?{...row,level:20,xp:totalXpAtLevel(20)}:row);
 state.inventory={...state.inventory,stacks:[{itemId:'WISP_DUST',quantity:20}]};
 state=storePouchGem(storePouchGem(storePouchGem(storePouchGem(state,raw,1),stat,2),'gem:stat_iron:g1',3),effect,1);
 const refinement=startGemRefinement(state,gemRefineRecipeIdV1('stat2_fortitude',1),now);
 state=claimForgeJob(refinement.state,refinement.job.id,refinement.job.completesAtMs,0).state;
 assert.equal(gemStorageQuantity(state,raw),0);
 assert.equal(gemStorageQuantity(state,stat),3);
 const oldReservation=startGemCombine(state,gemCombineRecipeIdV1('stat_iron',1),refinement.job.completesAtMs+1000,1);
 const merge=startGemCombine(state,gemCombineRecipeIdV1('stat_iron',1),refinement.job.completesAtMs+1000);
 assert.equal(merge.job.gemMergeOutputVersion,2);
 assert.equal(merge.recipe.output.itemId,'gem:stat2_fortitude:g2');
 const oldClaim=claimForgeJob(oldReservation.state,oldReservation.job.id,oldReservation.job.completesAtMs,0).state;
 assert.equal(gemStorageQuantity(oldClaim,'gem:stat_iron:g2'),1);
 const failed=claimForgeJob(merge.state,merge.job.id,merge.job.completesAtMs,.99).state;
 assert.equal(gemStorageQuantity(failed,'gem:stat_iron:g1'),2);
 assert.equal(gemStorageQuantity(failed,'gem:stat2_fortitude:g2'),0);
 state=claimForgeJob(merge.state,merge.job.id,merge.job.completesAtMs,0).state;
 assert.equal(gemStorageQuantity(state,'gem:stat2_fortitude:g2'),1);
 state=storePouchGem(state,'gem:stat_ward:g1',1);
 state=executeGameCommand(state,{type:'gem_convert_legacy',args:{rows:[{itemId:'gem:stat_ward:g1',quantity:1,expectedOutputId:stat}]}},merge.job.completesAtMs+1000).state;
 assert.equal(gemStorageQuantity(state,'gem:stat_ward:g1'),0);
 assert.equal(gemStorageQuantity(state,stat),4);
 console.log('PASS gate-on native refinement, default merge version, historical claim, failure refunds, authoritative conversion');
 const ringId=V33_EQUIPMENT_RECIPES.find(row=>row.classId==='IRONWARDEN'&&row.v33EquipmentTier==='T1'&&itemDef(row.output.itemId).slot==='ring')!.output.itemId;
 const copy:CraftedGearInstance={id:'gear:native-gem-release:ring',itemId:ringId,ownerCharacterId:state.character!.id,rarity:'rare',quality:80,acquireSource:'craft',sourceReceiptKey:'native-gem-release',createdAtMs:1,enhancement:{rank:0,failures:0,gemIds:[]}};
 state.character!.equipment.ring=ringId;
 state.character!.equipmentInstanceIds={ring:copy.id};
 state.account.craftedGearInstances=[copy];
 const before=effectiveStats(state),plain=deriveOnlineCoopLoadout('qa',state,1);
 assert.ok(gemSocketAvailable(stat)&&gemSocketAvailable(effect));
 const time=merge.job.completesAtMs+2000;
 const noCopy=structuredClone(state);noCopy.character!.equipmentInstanceIds={};noCopy.account.craftedGearInstances=[];
 assert.throws(()=>executeGameCommand(noCopy,{type:'socket',args:{id:ringId,gemId:stat}},time,{randomRoll:0}),/native_stat_requires_exact_copy/);
 state=executeGameCommand(state,{type:'socket',args:{id:ringId,gemId:stat}},time,{randomRoll:0}).state;
 assert.equal(state.account.craftedGearInstances![0].enhancement.statGemRollPercent,80);
 assert.equal(gemStorageQuantity(state,stat),3);
 state=executeGameCommand(state,{type:'replace_socket',args:{id:ringId,gemId:stat}},time+1,{randomRoll:.999999}).state;
 assert.equal(state.account.craftedGearInstances![0].enhancement.statGemRollPercent,120);
 assert.equal(gemStorageQuantity(state,stat),2);
 state=executeGameCommand(state,{type:'socket',args:{id:ringId,gemId:effect}},time+2,{randomRoll:.5}).state;
 assert.equal(gemStorageQuantity(state,effect),0);
 const after=effectiveStats(state),gemmed=deriveOnlineCoopLoadout('qa',state,2);
 assert.ok(after.defense>before.defense&&after.ward>before.ward,'native Fortitude enters live shared stats without preview override');
 assert.ok(gemmed.stats.defense>plain.stats.defense,'native Fortitude enters live co-op loadout');
 assert.ok(gemmed.stats.effectGems?.some(g=>g.familyId==='effect_predator'&&g.totalValue>0),'native Predator enters live co-op loadout without preview injection');
 const frozen=resolveAndFreezeLoadout({accountId:'qa',characterId:gemmed.characterId,loadoutId:'current',expectedRevision:2,minLevel:1,syncLevel:25,repository:{getOwnedLoadout:()=>gemmed}});
 assert.deepEqual(frozen.normalized.snapshot.effectGems,gemmed.stats.effectGems);
 const actor=combatantFromVerifiedSnapshot(frozen.normalized.snapshot,frozen.normalized.abilities);
 const target={id:'QA_NATIVE_GEM_BOSS',name:'QA boss',team:'enemies' as const,role:'enemy' as const,level:25,stats:{...actor.stats,maxHp:10000000,attackPower:1,defense:0,evasion:0,accuracy:1},basicAttackMs:999999,basicAttackCoeff:.01,abilities:[],boss:true,tags:['elite']};
 const input={seed:'gate-on-native-predator',players:[actor],enemies:[target],maxDurationMs:15000};
 const result=simulateCombat(input),without=simulateCombat({...input,players:[{...actor,effectGems:[]}]});
 assert.deepEqual(simulateCombat(input),result);
 assert.ok(result.players[0].damageDone>without.players[0].damageDone,'native Predator reaches the actual combat engine');
 console.log('PASS gate-on exact-copy socketing, roll improvement, shared stats, frozen co-op and actual battle');
 // Real claim path with a deterministic test-only guaranteed gem ticket.
 // No production drop table or RNG is changed. The fixture restores the table
 // even on assertion failure; the one-ticket proof cannot pass vacuously.
 const huntBase=createCharacter(newGame(now),'IRONWARDEN','Gem Hunt QA');
 huntBase.character!.level=25;huntBase.character!.xp=legacyCharacterTotalXpAtLevel(25);
 huntBase.character!.equipment=Object.fromEntries(noviceSetFor('IRONWARDEN').slots.map(slot=>[slot,noviceItemId('IRONWARDEN',slot)]));
 huntBase.character!.currentHp=effectiveStats(huntBase).hp;
 const monster=MONSTERS.find(m=>m.id==='MOSS_RAT'&&!m.boss&&huntBase.unlockedMonsterIds.includes(m.id));
 assert.ok(monster,'starter hunt fixture');
 const oldTicket='raw_gem:stat_iron:g1',newTicket='raw_gem:stat2_fortitude:g1';
 const originalDrops=monster.drops;
 try{
  monster.drops=[{itemId:oldTicket,chance:1,min:1,max:1}];
  const hunt=startCombat(huntBase,monster.id,now);
  // A queued hunt is reserved only at its actual start. Exercise both
  // pause (V2 -> V1) and resume (V1 -> V2) with the same deterministic
  // source and an actual queue handoff, not a helper-only assertion.
  const paused=NATIVE_HUNT_GEM_REWARDS_PAUSE_NEXT_INTERVAL_V2;
  const previousGeneration=paused?2 as const:1 as const;
  const queuedGeneration=paused?1 as const:2 as const;
  const queueInput={
   ...structuredClone(hunt),
   character:{...structuredClone(hunt.character!),activityQueue:[{kind:'combat' as const,targetId:monster.id}]},
   activity:{...hunt.activity!,gemRewardVersion:previousGeneration,queueManaged:true,queueGoal:{kind:'session_kills' as const,value:1}}
  };
  const queueResult=claimActivity(queueInput,now+180000);
  const oldQueueTicket=paused?newTicket:oldTicket,newQueueTicket=paused?oldTicket:newTicket;
  const queueParts=queueResult.reward.activityResults??[];
  assert.ok(queueParts.length>=2,'actual queue handoff and subsequent interval must both settle');
  assert.equal(queueParts[0].activity.gemRewardVersion,previousGeneration);
  assert.ok(queueParts[0].reward.kills>0&&queueParts[0].reward.items.some(row=>row.itemId===oldQueueTicket));
  assert.ok(!queueParts[0].reward.items.some(row=>row.itemId===newQueueTicket));
  const laterParts=queueParts.slice(1).filter(part=>part.activity.kind==='combat'&&part.reward.kills>0);
  assert.ok(laterParts.length>0,'queued hunt must actually produce rewards');
  assert.ok(laterParts.every(part=>part.activity.gemRewardVersion===queuedGeneration&&part.reward.items.some(row=>row.itemId===newQueueTicket)&&!part.reward.items.some(row=>row.itemId===oldQueueTicket)));
  assert.equal(queueResult.state.activity?.gemRewardVersion,queuedGeneration);
  assert.equal(queueResult.state.character?.activityQueue?.length,0);
  assert.equal(queueResult.state.activity?.queueManaged,true);
  console.log('PASS actual queued hunt handoff preserves source generation and reserves current generation');
  if(NATIVE_HUNT_GEM_REWARDS_PAUSE_NEXT_INTERVAL_V2){
   assert.equal(hunt.activity?.gemRewardVersion,1,'fresh hunt must not reserve native rewards during explicit pause');
   const freshClaim=claimActivity(hunt,now+120000);
   assert.ok(freshClaim.reward.kills>0&&freshClaim.reward.items.some(row=>row.itemId===oldTicket));
   assert.ok(!freshClaim.reward.items.some(row=>row.itemId===newTicket));
   // Model a persisted pre-pause V2 hunt, with a meal split and an exact socketed copy.
   const prePauseBase=structuredClone(state);
   prePauseBase.character!.currentHp=effectiveStats(prePauseBase).hp;
   const pausedStart=time+3000;
   const started=startCombat(prePauseBase,monster.id,pausedStart);
   const frozenNative={...started,character:{...started.character!,activeMealBuff:{itemId:'SUNSCAR_SPICED_PLATTER',remainingSeconds:60}},activity:{...started.activity!,gemRewardVersion:2 as const}};
   const zero=claimActivity(structuredClone(frozenNative),pausedStart);
   assert.equal(zero.state.activity?.gemRewardVersion,2,'zero time retains the frozen native interval');
   const first=claimActivity(structuredClone(frozenNative),pausedStart+120000);
   const segments=first.reward.activityResults??[];
   assert.ok(segments.length>=2&&segments.every(part=>part.reward.kills>0),'both frozen meal segments must settle actual kills');
   assert.ok(segments.every(part=>part.reward.items.some(row=>row.itemId===newTicket)),'all previously earned segments retain native drops');
   assert.ok(!first.reward.items.some(row=>row.itemId===oldTicket),'pause must not reclassify accrued rewards');
   assert.equal(first.state.activity?.gemRewardVersion,1,'only future interval pauses');
   const replay=claimActivity(structuredClone(frozenNative),pausedStart+120000);
   assert.deepEqual(replay,first,'same frozen input and timestamp settle deterministically');
   const second=claimActivity(first.state,pausedStart+180000);
   assert.ok(second.reward.kills>0&&second.reward.items.some(row=>row.itemId===oldTicket),'next interval issues legacy gems');
   assert.ok(!second.reward.items.some(row=>row.itemId===newTicket));
   assert.deepEqual(JSON.parse(JSON.stringify(second.state.account.craftedGearInstances)),JSON.parse(JSON.stringify(frozenNative.account.craftedGearInstances)),'pause preserves persisted exact socket custody');
   assert.ok(deriveOnlineCoopLoadout('qa',second.state,3).stats.effectGems?.some(g=>g.familyId==='effect_predator'&&g.totalValue>0),'native effect consumers remain enabled');
   console.log('PASS explicit next-interval pause, frozen split reward, deterministic replay, fresh/continuing legacy issuance and socket custody');
   return;
  }
  assert.equal(hunt.activity?.gemRewardVersion,2);
  const nativeClaim=claimActivity(hunt,now+120000);
  assert.ok(nativeClaim.reward.kills>0);
  assert.ok(nativeClaim.reward.items.some(row=>row.itemId===newTicket&&row.quantity>0),'actual native drop required');
  assert.ok(nativeClaim.reward.items.every(row=>nativeGemRewardItemIdV2(row.itemId)===row.itemId),'new hunt claim cannot mint legacy identities');
  const legacyHunt={...hunt,character:{...hunt.character!,activeMealBuff:{itemId:'SUNSCAR_SPICED_PLATTER',remainingSeconds:60}},activity:{...hunt.activity!,gemRewardVersion:1 as const}};
  const zero=claimActivity(legacyHunt,now);
  assert.equal(zero.state.activity?.gemRewardVersion,1,'zero-time claim cannot advance generation');
  const legacyClaim=claimActivity(legacyHunt,now+120000);
  const parts=legacyClaim.reward.activityResults??[];
  assert.ok(parts.length>=2&&parts.every(part=>part.reward.kills>0),'both meal segments must actually settle kills');
  assert.ok(parts.every(part=>part.reward.items.some(row=>row.itemId===oldTicket&&row.quantity>0)),'each split segment must honor the original reservation');
  assert.ok(!legacyClaim.reward.items.some(row=>row.itemId===newTicket),'internal segmentation cannot activate new identities mid-claim');
  assert.equal(legacyClaim.state.activity?.gemRewardVersion,2,'only the next external claim switches generation');
  const continued=claimActivity(legacyClaim.state,now+180000);
  assert.ok(continued.reward.kills>0&&continued.reward.items.some(row=>row.itemId===newTicket&&row.quantity>0));
  assert.ok(!continued.reward.items.some(row=>row.itemId===oldTicket));
  // A real socketed character and a queued server-confirmed tree revision
  // cross the same boundary as a historical reward interval.
  const combinedBase=structuredClone(state);
  combinedBase.account.longTermAccountScopeId='qa';
  combinedBase.character!.currentHp=effectiveStats(combinedBase).hp;
  const combinedStart=time+3000;
  const context={activeFromMs:combinedStart,projection:{accountId:'qa',characterId:combinedBase.character!.id,gameRevision:7,buildRevision:1,effects:{attackFlat:100,maxHpFlat:50}}};
  const combinedHunt=startCombat(combinedBase,monster.id,combinedStart,'balanced','open',context);
  const revised={...context,liveStatRefresh:true as const,projection:{...context.projection,buildRevision:2,effects:{attackFlat:1}}};
  const observed=claimActivity(combinedHunt,combinedStart+1,undefined,undefined,revised);
  assert.equal(observed.reward.kills,0);
  assert.equal(observed.state.activity?.soloHuntTreeV2?.buildRevision,1);
  assert.equal(observed.state.activity?.pendingSoloHuntTreeV2?.buildRevision,2);
  const combinedLegacy={...observed.state,character:{...observed.state.character!,activeMealBuff:{itemId:'SUNSCAR_SPICED_PLATTER',remainingSeconds:60}},activity:{...observed.state.activity!,gemRewardVersion:1 as const}};
  const combinedClaim=claimActivity(JSON.parse(JSON.stringify(combinedLegacy)),combinedStart+120001);
  assert.ok(combinedClaim.reward.kills>0);
  assert.ok(combinedClaim.reward.items.some(row=>row.itemId===oldTicket));
  assert.ok(!combinedClaim.reward.items.some(row=>row.itemId===newTicket));
  assert.equal(combinedClaim.state.activity?.soloHuntTreeV2?.buildRevision,2);
  assert.equal(combinedClaim.state.activity?.pendingSoloHuntTreeV2,undefined);
  assert.equal(combinedClaim.state.activity?.gemRewardVersion,2);
  // Compare persisted custody to persisted custody. JSON omits optional
  // undefined properties; their absence is not a gear mutation.
  const persistedGear=(rows:typeof combinedLegacy.account.craftedGearInstances)=>JSON.parse(JSON.stringify(rows));
  assert.deepEqual(persistedGear(combinedClaim.state.account.craftedGearInstances),persistedGear(combinedLegacy.account.craftedGearInstances));
  const ownedRing=combinedClaim.state.account.craftedGearInstances?.find(row=>row.id===copy.id);
  assert.ok(ownedRing,'exact socketed copy must survive the claim');
  assert.equal(ownedRing.enhancement.statGemId,stat);
  assert.equal(ownedRing.enhancement.effectGemId,effect);
  assert.equal(ownedRing.enhancement.statGemRollPercent,120);
  assert.equal(ownedRing.enhancement.effectGemRollPercent,100);
  const nextClaim=claimActivity(combinedClaim.state,combinedStart+180001);
  assert.ok(nextClaim.reward.items.some(row=>row.itemId===newTicket));
  assert.equal(nextClaim.state.activity?.soloHuntTreeV2?.buildRevision,2);
  console.log('PASS combined socketed hunt, pending tree, old reward interval and next native claim');
 }finally{monster.drops=originalDrops;}
 console.log('PASS gate-on actual ordinary hunt drops, zero-time claim, split legacy entitlement and native handoff');
}
run();
