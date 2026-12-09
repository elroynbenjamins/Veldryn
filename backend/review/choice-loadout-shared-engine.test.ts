import {projectCurrentChoiceExtrasV2} from './choice-loadout-live-extras';
import {faithLevel,accountFaithXp} from '../../apps/mobile/src/core/faith';
import {collectibleCatalogForState} from '../../apps/mobile/src/core/collectibles';
import {totalXpAtLevel} from '../../apps/mobile/src/core/progression';
import {defaultOwnedCompanionProgress} from '../../apps/mobile/src/core/combat-companions';
import {projectFrozenChoiceLiveEquipmentV2,simulateFrozenChoiceLiveEquipmentReviewV2} from './choice-loadout-live-equipment';
import {deriveOnlineCoopLoadout} from '../online/coop-loadout';
import {EQ2_GEAR_ITEMS} from '../../apps/mobile/src/content/equipment-v2-items';
import {draftCraftedGearInstance} from '../../apps/mobile/src/core/crafted-gear-instances';
import {characterTotalXpAtLevel} from '../../apps/mobile/src/core/progression';
import {activeEquipmentBuildStats} from '../../apps/mobile/src/core/equipment-set-runtime';
import {enhancedGearStatsAtRank} from '../../apps/mobile/src/core/equipment-enhancement';
import {equippedCanonicalSocketsV1} from '../../apps/mobile/src/core/gem-progression-v1';
import type {GameState} from '../../apps/mobile/src/core/types';
import assert from 'node:assert/strict';
import {createCharacter,newGame} from '../../apps/mobile/src/core/game';
import {combatTotalXpForLevelV2} from '../src/server/progression/v2/combat-xp-curve';
import {compileConstellationV2,CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {launchPlayer} from '../src/server/combat/content/launch-combat';
import {equipmentQualityMultiplierV2} from '../src/server/combat/v2/equipment-scaling-policy';
import {specializationIdV2,skillIdV2,variantIdV2,passiveIdV2} from '../src/server/combat/v2/skill-catalog';
import type {LockedChoiceEncounterV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import type {BuildSelectionV2} from '../src/server/combat/v2/build-contract';
import type {TrustedEquipmentRuntimeV2} from '../src/server/combat/v2/unified-equipment-encounter';
import type {CombatStats} from '../src/server/combat/types';
import {prepareFrozenChoiceSkillBuildV2,simulateFrozenChoiceSoloReviewV2} from './choice-loadout-shared-engine';
const A='00000000-0000-4000-8000-000000000001',C='00000000-0000-4000-8000-000000000002',B='00000000-0000-4000-8000-000000000003';
const cls='WAYFINDER' as const,level=25;
const state=createCharacter(newGame(0),cls,'Frozen build');
state.character!.id=C;
state.character!.level=level;
state.character!.equipment={};
state.character!.equipmentInstanceIds={};
state.character!.classSkills=[{skillId:'marksmanship',xp:combatTotalXpForLevelV2(level),level:1},{skillId:'tracking',xp:0,level:1}];
state.account.longTermAccountScopeId=A;
const game={character_id:C,revision:'9',state};
const original=JSON.stringify(game);
const skill=(name:string,variant:string)=>({skillId:skillIdV2(cls,name),variantId:variantIdV2(cls,name,variant)});
const passive=passiveIdV2(cls,'Eagle Eye');
const selection:BuildSelectionV2={specializationId:specializationIdV2(cls,'Deadeye'),equipment:{},activeSkills:[skill('Windshot','Gale')],talentRanks:{},signaturePassiveIds:[],capstoneId:null};
const nodes=['WAYFINDER:2:t1','WAYFINDER:2:t2'];
const make=(selected:BuildSelectionV2,selectedNodeIds=nodes):LockedChoiceEncounterV2=>{
 const payload:Omit<LockedChoiceEncounterV2,'digest'>={reservationId:'solo-choice-fixture',accountId:A,characterId:C,gameRevision:'9',buildRevision:3,selected:{
  slot:0,revision:3,selected,extras:null,source:{actorId:'P',accountId:A,characterId:C,classId:cls,level,revision:4,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds},
  effects:compileConstellationV2(cls,level,selectedNodeIds),releaseActivation:false}};
 return {...payload,digest:enemyV2SnapshotDigest(payload)};
};
const base=launchPlayer('Wayfinder',level),foe=launchPlayer('Ravager',level);
const enemy={...foe,id:'E',team:'enemies' as const,role:'enemy' as const,abilities:[],stats:{...foe.stats,maxHp:1000000,attackPower:1},tags:[]};
const encounter={seed:'frozen-selected-abilities-replay',enemies:[enemy],maxDurationMs:40_000};
const enemySources=[{actorId:'E',kitId:'fixture',revision:1,resistanceBps:{}}];
const ceilings=Object.fromEntries(Object.keys(base.stats).map(k=>[k,1e8])) as Record<keyof CombatStats,number>;
const rarity={common:1,rare:1.03};
const runtime:TrustedEquipmentRuntimeV2={actorId:'P',characterId:C,classBaselinePolicy:{version:'synthetic-frozen-skill-test',profiles:{WAYFINDER:{
 classId:cls,minLevel:1,maxLevel:60,statsAtLevel:()=>({...base.stats}),basicAttackMs:base.basicAttackMs,basicAttackCoeff:base.basicAttackCoeff,abilities:base.abilities}}},
 instancesById:{},definitionsByItemId:{},affixesByInstanceId:{},basePolicy:{rarityMultipliers:rarity,qualityMultiplier:equipmentQualityMultiplierV2,ceilings},
 rarityPolicy:{version:'fixture-rarity',order:['common','rare'],multipliers:rarity},setsPolicy:{effectsByThreshold:{},ceilings},
 affixPolicy:{limits:Object.fromEntries(['attack_pct','defense_pct','max_hp_pct','haste_pp','crit_rate_pp','crit_damage_pct','accuracy_pp','evasion_pp','penetration_pp','ward_pp','shield_strength_pct','class_healing_pct','hex_potency_pct'].map(k=>[k,{min:.01,max:.1}])) as TrustedEquipmentRuntimeV2['affixPolicy']['limits'],countsByTierRarity:{},maxFinalHaste:1,maxFinalCritChance:1,maxFinalCritMultiplier:4}};
const run=(snapshot:LockedChoiceEncounterV2)=>{
 let proofs=0;
 const r=simulateFrozenChoiceSoloReviewV2(game,snapshot,A,encounter,runtime,enemySources,proof=>{
  // Test stands in for a persisted proof port, not a production authorizer.
  proofs++;assert.equal(proof.snapshot.digest,snapshot.digest);
  assert.deepEqual(proof.playerSources,[snapshot.selected.source]);
  assert.match(proof.compiledDigest,/^[a-f0-9]{64}$/);assert.match(proof.effectDigest,/^[a-f0-9]{64}$/);return true;
 },true);
 assert.equal(proofs,1);assert.equal(r.releaseReady,false);return r;
};
const frozen=make(selection);
const prepared=prepareFrozenChoiceSkillBuildV2(game,frozen,A);
assert.deepEqual(prepared.build.selected,selection);assert.equal(prepared.build.actor.id,'P');
const gale=run(frozen),piercing=run(make({...selection,activeSkills:[skill('Windshot','Piercing')]}));
assert.equal(gale.combat.players[0].definition.abilities.length,1);
assert.ok(gale.combat.players[0].definition.abilities[0].effects.some(e=>e.kind==='damage'&&e.damageType==='nature'));
assert.ok(!piercing.combat.players[0].definition.abilities[0].effects.some(e=>e.kind==='damage'&&e.damageType==='nature'));
assert.notDeepEqual(gale.combat.events,piercing.combat.events,'selected variant changes the actual replay');
assert.ok(gale.combat.events.some(e=>e.actorId==='P'&&e.abilityId===gale.combat.players[0].definition.abilities[0].id));
const talented=run(make({...selection,talentRanks:{[passive]:1}}));
assert.equal(talented.combat.players[0].definition.stats.accuracy,gale.combat.players[0].definition.stats.accuracy+28);
assert.equal(talented.combat.players[0].definition.combatV2?.passiveRanks?.[passive],1);
const noTree=run(make(selection,[]));
assert.equal(gale.combat.players[0].definition.stats.attackPower,noTree.combat.players[0].definition.stats.attackPower+1);
assert.deepEqual(run(frozen),gale);
const bad=(selected:BuildSelectionV2)=>assert.throws(()=>prepareFrozenChoiceSkillBuildV2(game,make(selected),A),/build_invalid/);
bad({...selection,activeSkills:[{skillId:'invalid',variantId:'invalid'}]});
bad({...selection,activeSkills:[skill('Heartseeker','Execution')]});
bad({...selection,talentRanks:{[passive]:4}});
bad({...selection,capstoneId:'v2:capstone:wayfinder:perfect_aim'});
bad({...selection,specializationId:null});
assert.throws(()=>prepareFrozenChoiceSkillBuildV2(game,frozen,B),/scope/);
assert.throws(()=>prepareFrozenChoiceSkillBuildV2({...game,revision:'10'},frozen,A),/scope/);
assert.throws(()=>prepareFrozenChoiceSkillBuildV2(game,{...frozen,digest:'fake'},A),/scope/);
assert.throws(()=>simulateFrozenChoiceSoloReviewV2(game,frozen,A,encounter,runtime,enemySources,()=>false,true),/unverified_source/);
assert.throws(()=>simulateFrozenChoiceSoloReviewV2(game,frozen,A,encounter,{...runtime,characterId:B},enemySources,()=>true,true),/runtime_scope/);
assert.throws(()=>simulateFrozenChoiceSoloReviewV2(game,frozen,A,encounter,runtime,enemySources,()=>true),/review_disabled/);
assert.equal(JSON.stringify(game),original);
console.log('PASS: locked choice selection to shared combat compiler; variant, talent, tree, elemental and deterministic replay; reject invalid level/owner/revision and unverified proof');

// Live equipment compatibility: a transferred, upgraded and socketed weapon
// retains all actual live calculations without entering draft rarity scaling.
const weapon=EQ2_GEAR_ITEMS.find(x=>x.slot==='weapon'&&x.classRestriction===cls&&x.equipmentTier===1)!;
assert.ok(weapon);
const minted=draftCraftedGearInstance({itemId:weapon.id,ownerCharacterId:B,jobId:'transferred-weapon-fixture',createdAtMs:0,roll:.4});
const copy={...minted,enhancement:{rank:3,failures:0,statGemId:'gem:stat_might:g2',effectGemId:'gem:effect_momentum:g2',statGemRollPercent:100,effectGemRollPercent:100,gemIds:['gem:stat_might:g2','gem:effect_momentum:g2']}};
const equipped:GameState={...structuredClone(state),character:{...state.character!,level,xp:characterTotalXpAtLevel(level),equipment:{weapon:weapon.id},equipmentInstanceIds:{weapon:copy.id}},
 account:{...state.account,craftedGearInstances:[copy]}};
const liveGame={...game,state:equipped},liveSnapshot=make({...selection,equipment:{weapon:copy.id}});
const liveBefore=JSON.stringify(liveGame);
const projected=projectFrozenChoiceLiveEquipmentV2(liveGame,liveSnapshot,A);
const co=deriveOnlineCoopLoadout(A,equipped,9),bonus=activeEquipmentBuildStats(equipped);
assert.equal(projected.evidence.copies[0].originalCrafterId,B);
assert.deepEqual(projected.evidence.copies[0].primary,enhancedGearStatsAtRank(equipped,weapon.id,3,copy.id));
assert.equal(projected.evidence.copies[0].enhancement.rank,3);
assert.equal(projected.evidence.liveStats.attackPower,co.stats.attackPower);
assert.equal(projected.evidence.liveStats.defense,co.stats.defense);
assert.equal(projected.actor.gearAbilityDamage,undefined,'legacy field must not coexist with the new channel');
assert.equal(projected.actor.combatV2?.equipmentEffects?.abilityDamagePct??0,bonus.abilityDamage,'transfer the existing bonus exactly once');
assert.equal(projected.actor.combatV2?.equipmentEffects?.forgeHealingPowerPct,undefined,'healing already enters the live calibrated stats');
assert.ok(projected.evidence.canonicalStatGems.statPercent.attack!>0);
assert.ok(projected.actor.effectGems?.some(g=>g.familyId==='effect_momentum'),'transferred copy retains its effect socket');
assert.equal(equippedCanonicalSocketsV1(equipped)[0].effectGemId,copy.enhancement.effectGemId);
assert.deepEqual(equippedCanonicalSocketsV1({...equipped,character:{...equipped.character!,equipmentInstanceIds:{weapon:'missing'}}}),[],'stale marker never borrows a socket');
const liveRun=()=>simulateFrozenChoiceLiveEquipmentReviewV2(liveGame,liveSnapshot,A,encounter,enemySources,proof=>{
 assert.equal(proof.snapshot.digest,liveSnapshot.digest);assert.equal(proof.projection.evidenceDigest,projected.evidenceDigest);
 assert.match(proof.compiledDigest,/^[a-f0-9]{64}$/);return true;
},true);
const liveCombat=liveRun();
assert.deepEqual(liveRun(),liveCombat);
assert.equal(liveCombat.combat.players[0].definition.stats.attackPower,projected.actor.stats.attackPower+1);
assert.ok(liveCombat.combat.players[0].definition.effectGems?.some(g=>g.familyId==='effect_momentum'));
assert.equal(liveCombat.releaseReady,false);
// Reuse the live equipment adapter for two saved skill configurations.
// Only the selected skill/variant/spec/talent IDs change, not the equipment,
// ownership, tree allocation or account/character revision.
const liveVariantSnapshot=make({...liveSnapshot.selected.selected,activeSkills:[skill('Windshot','Piercing')]});
const liveVariant=simulateFrozenChoiceLiveEquipmentReviewV2(liveGame,liveVariantSnapshot,A,encounter,enemySources,proof=>proof.snapshot.digest===liveVariantSnapshot.digest,true);
assert.deepEqual(liveVariant.evidence.copies,liveCombat.evidence.copies);
assert.deepEqual(liveVariant.evidence.effectGems,liveCombat.evidence.effectGems);
assert.notDeepEqual(liveVariant.combat.players[0].definition.abilities,liveCombat.combat.players[0].definition.abilities);
assert.notDeepEqual(liveVariant.combat.events,liveCombat.combat.events);
const liveSpecSnapshot=make({...liveSnapshot.selected.selected,specializationId:specializationIdV2(cls,'Pathfinder'),talentRanks:{[passive]:1}});
const liveSpec=simulateFrozenChoiceLiveEquipmentReviewV2(liveGame,liveSpecSnapshot,A,encounter,enemySources,proof=>proof.snapshot.digest===liveSpecSnapshot.digest,true);
assert.deepEqual(liveSpec.evidence.copies,liveCombat.evidence.copies);
assert.equal(liveSpec.combat.players[0].definition.combatV2?.specializationId,specializationIdV2(cls,'Pathfinder'));
assert.equal(liveSpec.combat.players[0].definition.combatV2?.passiveRanks?.[passive],1);
assert.notDeepEqual(liveSpec.combat.players[0].definition.abilities,liveCombat.combat.players[0].definition.abilities);
assert.notDeepEqual(liveSpec.combat.events,liveCombat.combat.events);
assert.equal(liveVariant.releaseReady,false);assert.equal(liveSpec.releaseReady,false);
console.log('PASS: saved variants, specialization and talent choices alter the actual review-engine replay while preserving equipped copies and gems');
assert.throws(()=>simulateFrozenChoiceLiveEquipmentReviewV2(liveGame,liveSnapshot,A,encounter,enemySources,()=>false,true),/unverified_source/);
assert.throws(()=>projectFrozenChoiceLiveEquipmentV2({...liveGame,revision:'10'},liveSnapshot,A),/scope/);
assert.equal(JSON.stringify(liveGame),liveBefore);
console.log('PASS: live exact-copy gear projection, transferred sockets, enhancements, gem and ability-power single attribution, actual shared-engine replay and stale rejection');

// Account Faith is authoritative even when earned XP is zero. Legacy mirrors
// cannot resurrect unlocked blessings after account migration.
const zeroFaith:GameState={...structuredClone(equipped),account:{...equipped.account,faithProgress:{version:1,earnedXp:0}},
 character:{...equipped.character!,faith:{xp:totalXpAtLevel(90),selectedBlessingIds:{combat:'UNDYING_LIGHT'},favoriteBlessingIds:[],hideWeakerBlessings:true}}};
assert.equal(accountFaithXp(zeroFaith),0);
assert.equal(faithLevel(zeroFaith),1);
assert.deepEqual(projectCurrentChoiceExtrasV2(zeroFaith,null).current.faith,{});
const pet=collectibleCatalogForState(equipped).find(p=>p.id==='PET_018'&&p.kind==='pet'&&p.target==='defense')!;
assert.ok(pet);
const companionId='UNIT_002';
const extraState:GameState={...structuredClone(equipped),account:{...equipped.account,faithProgress:{version:1,earnedXp:totalXpAtLevel(90)},
 unlockedCosmeticPetIds:[pet.id],unlockedCombatCompanionIds:[companionId],combatCompanionProgress:{[companionId]:defaultOwnedCompanionProgress(0)}},
 character:{...equipped.character!,selectedCosmeticPetId:pet.id,equippedCombatCompanionId:companionId,
 faith:{xp:0,selectedBlessingIds:{combat:'ETERNAL_BASTION',experience:'SCHOLARS_DEVOTION'},favoriteBlessingIds:[],hideWeakerBlessings:true}}};
const extraGame={...game,state:extraState},extraBefore=JSON.stringify(extraGame);
const extra=projectFrozenChoiceLiveEquipmentV2(extraGame,liveSnapshot,A);
assert.equal(extra.evidence.extras.faith.level,90);
assert.equal(extra.evidence.extras.current.faith.combat,'ETERNAL_BASTION');
assert.equal(extra.evidence.extras.current.petId,pet.id);
assert.equal(extra.evidence.extras.companion?.companionId,companionId);
assert.ok(extra.evidence.extras.multipliers.incomingDamageMultiplier<1);
assert.equal(extra.actor.combatV2?.choicePermanentIncomingMultiplier,extra.evidence.extras.multipliers.incomingDamageMultiplier);
assert.equal(extra.actor.abilities.filter(a=>a.tags?.includes('combat_companion')).length,1);
assert.ok(extra.actor.abilities.some(a=>a.id==='P:'+companionId+':assist'));
assert.equal(extra.actor.abilities.filter(a=>!a.tags?.includes('combat_companion')).length,1,'assist never consumes a selected class slot');
assert.equal(extra.evidence.liveStats.attackPower,deriveOnlineCoopLoadout(A,extraState,9).stats.attackPower);
assert.ok(extra.evidence.extras.collection.some(row=>row.target==='defense'&&row.ownedAppliedBps===50&&row.activeAppliedBps===500),'owned and active defensive pet bonuses retain their authored values');
assert.ok(extra.evidence.extras.multipliers.incomingDamageMultiplier<.91,'defensive pet stacks with Eternal Bastion exactly once');
const explicitPayload={...liveSnapshot,selected:{...liveSnapshot.selected,extras:extra.evidence.extras.current}};
const {digest:_old,...explicitBody}=explicitPayload;
const explicit={...explicitBody,digest:enemyV2SnapshotDigest(explicitBody)};
assert.equal(projectFrozenChoiceLiveEquipmentV2(extraGame,explicit,A).evidence.extras.selectionSource,'confirmed_current');
const mismatched={...explicitBody,selected:{...explicitBody.selected,extras:{...explicitBody.selected.extras,petId:null}}};
assert.throws(()=>projectFrozenChoiceLiveEquipmentV2(extraGame,{...mismatched,digest:enemyV2SnapshotDigest(mismatched)},A),/activation_required/);
assert.throws(()=>projectCurrentChoiceExtrasV2({...extraState,account:{...extraState.account,unlockedCosmeticPetIds:[]}},null),/pet_not_owned/);
assert.throws(()=>projectCurrentChoiceExtrasV2({...extraState,account:{...extraState.account,unlockedCombatCompanionIds:[]}},null),/companion_not_owned/);
const busy={...extraState,account:{...extraState.account,companionAssignments:[{status:'active',companionIds:[companionId]}]}} as unknown as GameState;
assert.throws(()=>projectCurrentChoiceExtrasV2(busy,null),/companion_busy/);
const combat=simulateFrozenChoiceLiveEquipmentReviewV2(extraGame,explicit,A,encounter,enemySources,()=>true,true);
assert.equal(combat.combat.players[0].definition.abilities.filter(a=>a.tags?.includes('combat_companion')).length,1);
assert.equal(combat.releaseReady,false);
assert.equal(JSON.stringify(extraGame),extraBefore);
console.log('PASS: account Faith ownership, capped collectible bonuses, matching saved extras, verified companion assist and busy/unowned rejection');


// Actual regional start/resolve contract with the isolated Skills 2.0 port.
// This harness has NO production RPC or database connection.
import {prepareRegionalChoicePlayerReviewV2,createRegionalChoiceSkillPortReviewV2} from './choice-regional-skills-runtime';
import {startRegionalCombatV1,resolveRegionalCombatV1,regionalCombatCatalogEntryV1,type RegionalCombatRuntimeDepsV1,type RegionalCombatReservationV1,type RegionalCombatStoredResultV1} from '../src/server/combat/regional-combat-runtime-v1';
async function regionalSkillsReview(){
 const R='00000000-0000-4000-8000-000000000099',serverSeed='fixed-private-regional-seed',encounterId='REGCOM_SUN_006_STANDARD';
 const encounter=regionalCombatCatalogEntryV1(encounterId)!;
 // Strong synthetic character ensures a victory exercises the existing
 // gem-reward port. Gear and sockets still come from the same exact copy.
 const regionalGame={...liveGame,state:structuredClone(liveGame.state)};
 regionalGame.state.character!.attack*=20;
 regionalGame.state.character!.defense*=20;
 regionalGame.state.character!.hp*=20;
 regionalGame.state.character!.currentHp=regionalGame.state.character!.hp;
 const choiceFor=(selected:BuildSelectionV2,selectedNodeIds=nodes)=>{
  const {digest:_hash,...body}=make(selected,selectedNodeIds);
  const next={...body,reservationId:R,selected:{...body.selected,source:{...body.selected.source,actorId:C}}};
  return {...next,digest:enemyV2SnapshotDigest(next)};
 };
 const selected=liveSnapshot.selected.selected;
 const firstChoice=choiceFor(selected),otherChoice=choiceFor({...selected,activeSkills:[skill('Windshot','Piercing')]});
 assert.throws(()=>prepareRegionalChoicePlayerReviewV2(regionalGame,firstChoice,A,encounterId,serverSeed),/review_disabled/);
 assert.throws(()=>prepareRegionalChoicePlayerReviewV2(regionalGame,firstChoice,A,'REGCOM_SUN_010_BOSS',serverSeed,true),/encounter_unsupported/);
 assert.throws(()=>prepareRegionalChoicePlayerReviewV2({...regionalGame,revision:'10'},firstChoice,A,encounterId,serverSeed,true),/scope/);
 assert.throws(()=>prepareRegionalChoicePlayerReviewV2(regionalGame,firstChoice,B,encounterId,serverSeed,true),/scope/);
 const request={accountId:A,characterId:C,requestId:'regional-skill-01',encounterId};
 function harness(initial:LockedChoiceEncounterV2){
  let current=initial,receipt:RegionalCombatReservationV1|undefined,outcome:RegionalCombatStoredResultV1|undefined;
  const rewardKeys=new Set<string>();
  let rewardCalls=0,proofs=0,writes=0;
  const port=createRegionalChoiceSkillPortReviewV2((row,evidence)=>{
   proofs++;
   return !!receipt&&enemyV2SnapshotDigest(receipt)===enemyV2SnapshotDigest(row)&&
    enemyV2SnapshotDigest(receipt.player.regionalSkillEvidence)===enemyV2SnapshotDigest(evidence);
  },true);
  const deps:RegionalCombatRuntimeDepsV1={reservedSkills:port,
   store:{
    async reserve(row){if(receipt){assert.equal(row.requestHash,receipt.requestHash);return structuredClone(receipt);}
     receipt=JSON.parse(JSON.stringify(row));writes++;return structuredClone(receipt!);},
    async load(id){assert.equal(id,R);return structuredClone(receipt!);},
    async readResult(id){assert.equal(id,R);return outcome&&structuredClone(outcome);},
    async commitResult(row){if(outcome)return {duplicate:true,result:structuredClone(outcome)};
     outcome=structuredClone(row);return {duplicate:false,result:structuredClone(outcome)};}
   },
   authorizer:{
    async assertEncounterUnlocked(scope){assert.equal(scope.accountId,A);assert.equal(scope.characterId,C);assert.equal(scope.encounter.encounterId,encounterId);},
    async loadVerifiedPlayer(){return prepareRegionalChoicePlayerReviewV2(regionalGame,current,A,encounterId,serverSeed,true);}
   },
   rewards:{async rpc<T>(name:string,args:Record<string,unknown>){assert.equal(name,'settle_regional_gem_source_server_v1');assert.equal(args.p_account_id,A);
    assert.equal(args.p_source_id,'ZONE_006');assert.equal(args.p_receipt_key,'regional:'+R);
    rewardCalls++;const key=String(args.p_receipt_key),duplicate=rewardKeys.has(key);rewardKeys.add(key);
    return {eligible:true,duplicate,sourceId:'ZONE_006'} as T;}},
   randomId:()=>R,randomSeed:()=>serverSeed,nowMs:()=>1000,
  };
  return {deps,port,setChoice:(c:LockedChoiceEncounterV2)=>{current=c;},read:()=>receipt,counts:()=>({rewardCalls,uniqueRewards:rewardKeys.size,proofs,writes})};
 }
 const a=harness(firstChoice),b=harness(otherChoice);
 const aFrozen=await startRegionalCombatV1(a.deps,request);
 const bFrozen=await startRegionalCombatV1(b.deps,request);
 assert.equal(aFrozen.player.id,C);
 assert.notDeepEqual(aFrozen.player.abilities,bFrozen.player.abilities);
 assert.deepEqual(aFrozen.player.effectGems,bFrozen.player.effectGems);
 assert.equal(aFrozen.player.regionalSkillPolicy,bFrozen.player.regionalSkillPolicy);
 // Unmounted or unknown runtime must fail closed instead of settling legacy.
 await assert.rejects(resolveRegionalCombatV1({...a.deps,reservedSkills:undefined},{accountId:A,receiptId:R}),/regional_skill_policy_unavailable/);
 const tampered=structuredClone(aFrozen);tampered.player.stats.attackPower*=2;
 assert.throws(()=>a.port.validate(tampered,encounter),/evidence_integrity/);
 assert.throws(()=>a.port.validate({...aFrozen,serverSeed:'different'},encounter),/evidence_integrity/);
 assert.throws(()=>a.port.simulate(aFrozen,encounter,'different'),/persisted_proof/);
 const denied=createRegionalChoiceSkillPortReviewV2(()=>false,true);
 await assert.rejects(resolveRegionalCombatV1({...a.deps,reservedSkills:denied},{accountId:A,receiptId:R}),/persisted_proof/);
 assert.equal(a.counts().rewardCalls,0);
 // A saved build change cannot alter an existing receipt or its replay.
 a.setChoice(otherChoice);
 assert.deepEqual(await startRegionalCombatV1(a.deps,request),aFrozen);
 assert.equal(a.counts().writes,1);
 const resultA=await resolveRegionalCombatV1(a.deps,{accountId:A,receiptId:R});
 const resultB=await resolveRegionalCombatV1(b.deps,{accountId:A,receiptId:R});
 assert.equal(resultA.result.victory,true);
 assert.notEqual(resultA.result.eventDigest,resultB.result.eventDigest,'actual variant effects must change same-seed regional replay');
 const replay=await resolveRegionalCombatV1(a.deps,{accountId:A,receiptId:R});
 assert.equal(replay.duplicate,true);
 assert.deepEqual(replay.result,resultA.result);
 assert.equal(a.counts().uniqueRewards,1);
 assert.equal(a.counts().rewardCalls,2);
 assert.equal(a.counts().proofs,1);
 assert.equal(JSON.stringify(a.read()),JSON.stringify(aFrozen));
 console.log('PASS: real regional reservation/resolution port uses saved Skills 2.0, immutable variant replay, exact gear, fail-closed policy/receipt proof and existing idempotent gem reward handoff (disposable harness only)');
}
void regionalSkillsReview().catch(error=>{console.error(error);process.exitCode=1;});
