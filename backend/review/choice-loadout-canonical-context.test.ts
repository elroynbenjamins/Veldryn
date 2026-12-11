import assert from 'node:assert/strict';
import {compileGameplayTreeV2,readGameplayTreeV2,readEncounterTreeV2,encounterTreeAuthorityActiveV2,GAMEPLAY_TREE_CAPS_V2} from '../online/gameplay-tree-authority-v2';
import {confirmedTreeDisplayEffectsV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {equipmentScreenModel} from '../../apps/mobile/src/core/equipment-screen';
import choicePolicy from '../src/server/combat/v2/choice-progression-policy.json';
import {statTreeV2,statTreeRouteV2} from '../../apps/mobile/src/core/stat-tree-concept-v2';
import {executeGameCommand,validateGameCommand} from '../../apps/mobile/src/core/game-commands';
import {combatPowerRating} from '../../apps/mobile/src/core/combat-power';
import {projectConfirmedTreeEffectsV2,treeSpeedDeltaV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {resolveCanonicalFirstChoiceV2} from './choice-loadout-initializer';
import {planChoiceLoadoutMutationV2,selectedChoiceLoadoutV2} from '../src/server/combat/v2/choice-loadout-review';
import {projectFrozenChoiceGameplayV2,projectFrozenChoiceStoryBossV2,projectFrozenChoiceHuntV2,frozenChoiceHuntReservationIdV2} from './choice-loadout-live-stat-projection';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {compileConstellationV2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import type {LockedChoiceEncounterV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import {CLASS_ROLES_V2,type ClassIdV2} from '../src/server/combat/v2/build-contract';
import {createCharacter,newGame,effectiveStats,fallenKnightPlayerSnapshot,sandTyrantPlayerSnapshot,frostWyrmPlayerSnapshot,claimActivity,projectConfirmedHuntSettlementV2,settleOutOfCombatRecovery,previewFallenKnightBattle} from '../../apps/mobile/src/core/game';
import {simulateFallenKnightStoryBattle,simulateStoryBossBattle,SAND_TYRANT_ENCOUNTER,FROST_WYRM_ENCOUNTER} from '../../apps/mobile/src/core/story-boss';
import {draftCraftedGearInstance} from '../../apps/mobile/src/core/crafted-gear-instances';
import {planExistingCombatActivityMappingV2} from './choice-loadout-activity-mapping';
import {enhancedGearStatsAtRank} from '../../apps/mobile/src/core/equipment-enhancement';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import {EQ2_GEAR_ITEMS} from '../../apps/mobile/src/content/equipment-v2-items';
import type {GameState} from '../../apps/mobile/src/core/types';
import {combatTotalXpForLevelV2} from '../src/server/progression/v2/combat-xp-curve';
import type {CombatV2RewardSqlTransaction} from '../src/server/combat/v2/solo-reward-transactional-store';
import {CHOICE_ACTIVITY_GUARDS_V2,createCanonicalChoiceContextResolverV2,projectCanonicalChoiceInventoryV2,readCanonicalChoiceCommerceV2,type ChoiceActivityEvidenceV2} from './choice-loadout-canonical-context';
const A='00000000-0000-4000-8000-000000000001',C='00000000-0000-4000-8000-000000000002',P='00000000-0000-4000-8000-000000000003';
const scope={accountId:A,characterId:C,classId:'WAYFINDER' as const,level:25};
const base=createCharacter(newGame(0),'WAYFINDER','Choice Test');
base.character!.id=C;
base.character!.classSkills=[{skillId:'marksmanship',xp:combatTotalXpForLevelV2(25),level:1},{skillId:'tracking',xp:0,level:1}];
base.character!.savedLoadouts=[{id:'old-5',slotIndex:4,name:'Old preset',classId:'WAYFINDER',equipment:{},createdAtMs:0,updatedAtMs:0}];
base.account.longTermAccountScopeId=A;
const gear=EQ2_GEAR_ITEMS.find(x=>x.slot==='helmet'&&x.equipmentTier===1&&!x.classRestriction)??EQ2_GEAR_ITEMS.find(x=>x.slot==='helmet'&&(!x.classRestriction||x.classRestriction==='WAYFINDER'))!;
assert.ok(gear);
const receipt=(jobId:string,ownerCharacterId=C)=>draftCraftedGearInstance({itemId:gear.id,ownerCharacterId,jobId,createdAtMs:0,roll:.4});
const current=receipt('current'),bank=receipt('bank',P),parked=receipt('parked',P),overflow=receipt('overflow'),missing=receipt('missing'),legacy={...receipt('legacy'),quality:undefined};
const stack=(r:typeof current)=>({itemId:r.itemId,instanceId:r.id,quantity:1});
const other=createCharacter(newGame(0),'WAYFINDER','Parked');
other.character!.id=P;
const state:GameState={...base,inventory:{...base.inventory,stacks:[stack(current),stack(legacy)]},bank:{...base.bank,stacks:[stack(bank)]},
 overflow:{...base.overflow,stacks:[stack(overflow)]},account:{...base.account,entitlements:{vip:true,vip_plus:true},craftedGearInstances:[current,bank,parked,overflow,missing,legacy]},
 otherCharacters:[{character:other.character!,inventory:{...other.inventory,stacks:[stack(parked)]},overflow:other.overflow,activity:null,skills:other.skills,quests:other.quests,currentRegionId:other.currentRegionId}]};
const game=(s=state)=>({character_id:C,revision:'9',state:s});
const before=JSON.stringify(state);
const inventory=projectCanonicalChoiceInventoryV2(game(),scope);
assert.deepEqual([...inventory.verified.ownedInstanceIds].sort(),[current.id,bank.id].sort());
assert.equal(inventory.catalog.itemsByInstanceId[bank.id].slot,gear.slot);
assert.equal(inventory.gearDisplayById[current.id].quality,current.quality);
for(const copy of [current,bank]){const stats=enhancedGearStatsAtRank(state,copy.itemId,copy.enhancement.rank,copy.id);assert.deepEqual(Object.fromEntries(inventory.gearDisplayById[copy.id].primary.map(row=>[row.key,row.value])),Object.fromEntries(Object.entries(stats).filter(([,n])=>n!==0)));}
assert.ok(inventory.unresolved.includes(legacy.id));
assert.ok(inventory.unlocated.includes(missing.id));
assert.deepEqual(inventory.legacyPresetIndices,[4]);
assert.equal(planExistingCombatActivityMappingV2(game(),scope,2).decision,'unassigned');
const bound={...state,character:{...state.character!,activityLoadoutBindings:[{category:'combat' as const,presetId:'old-5',slotIndex:4}],activityLoadoutAutoSwitch:false}};
assert.equal(planExistingCombatActivityMappingV2(game(bound),scope,2).decision,'locked');
const mapped=planExistingCombatActivityMappingV2(game(bound),scope,5);
assert.deepEqual(mapped.source,{presetId:'old-5',slotIndex:4});assert.equal(mapped.additionalSlotsGranted,0);assert.equal(mapped.automaticSwitch,false);
assert.deepEqual(mapped.preservedActivityPresets,[{id:'old-5',slotIndex:4}]);
const missingBinding={...bound,character:{...bound.character!,activityLoadoutBindings:[{category:'combat' as const,presetId:'missing',slotIndex:4}]}};
assert.equal(planExistingCombatActivityMappingV2(game(missingBinding),scope,5).decision,'missing');
assert.ok(inventory.unresolvedEquipped.some(x=>x.slot==='weapon'));
assert.equal(JSON.stringify(state),before);
assert.throws(()=>projectCanonicalChoiceInventoryV2(game({...state,bank:{...state.bank,stacks:[stack(bank),stack(current)]}}),scope),/inventory_conflict/);
assert.throws(()=>projectCanonicalChoiceInventoryV2(game(),{...scope,accountId:P}),/account/);
assert.throws(()=>projectCanonicalChoiceInventoryV2(game(),{...scope,level:26}),/save/);
const tx:CombatV2RewardSqlTransaction={query:async <Row>(sql:string,args?:readonly unknown[])=>{
 assert.match(sql,/private\.commerce_entitlements_v1/);assert.deepEqual(args,[A]);
 return {rows:[{vip:false,vip_plus:true,supporter:false}] as unknown as Row[]};
}};
// No allocation is inferred from arbitrary state fields; zero allocation is
// unchanged, and confirmed primary changes feed the original class scaling.
for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
 const fixture=createCharacter(newGame(0),classId,'Tree projection');
 const before=effectiveStats(fixture),baseRating=combatPowerRating(fixture);
 assert.deepEqual(effectiveStats(fixture,{}),before);
 assert.deepEqual(combatPowerRating(fixture,{}),baseRating);
 const effects={attackFlat:3,maxHpFlat:20,defenseFlat:4,hasteBps:100,healingPowerBps:100};
 const after=effectiveStats(fixture,effects),rating=combatPowerRating(fixture,effects);
 assert.equal(after.attack,before.attack+3);assert.equal(after.hp,before.hp+20);assert.equal(after.defense,before.defense+4);
 assert.ok(after.offense>before.offense);assert.ok(after.haste>before.haste);
 assert.ok(after.abilityDamage>before.abilityDamage);assert.ok(after.healingPower>before.healingPower);
 assert.ok(rating.total>baseRating.total);
 assert.equal(rating.rows.find(x=>x.id==='stat_tree')?.value,rating.player-baseRating.player);
 assert.equal(rating.rows.reduce((sum,row)=>sum+row.value,0),rating.total);
 assert.equal(rating.rows.find(x=>x.id==='build')?.value,baseRating.rows.find(x=>x.id==='build')?.value);
}
assert.ok(Math.abs(treeSpeedDeltaV2(.3,.1)-.05)<1e-8);
assert.equal(treeSpeedDeltaV2(.9,.2),0);
assert.throws(()=>projectConfirmedTreeEffectsV2({fake:1}),/invalid_confirmed_tree_effects/);
assert.throws(()=>projectConfirmedTreeEffectsV2({attackFlat:Infinity}),/invalid_confirmed_tree_effects/);
const equipped:GameState={...state,character:{...state.character!,equipment:{[gear.slot!]:gear.id},equipmentInstanceIds:{[gear.slot!]:current.id}},inventory:{...state.inventory,stacks:[stack(legacy)]}};
const nodes=['WAYFINDER:2:t1','WAYFINDER:2:t2'];
const effects=compileConstellationV2('WAYFINDER',25,nodes);
const snapshotPayload:Omit<LockedChoiceEncounterV2,'digest'>={reservationId:'encounter',accountId:A,characterId:C,gameRevision:'9',buildRevision:3,selected:{
 slot:0,revision:3,selected:{specializationId:null,equipment:{[gear.slot!]:current.id},activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null},extras:null,
 source:{actorId:'P',accountId:A,characterId:C,classId:'WAYFINDER',level:25,revision:4,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:nodes},effects,releaseActivation:false}};
const snapshot:LockedChoiceEncounterV2={...snapshotPayload,digest:enemyV2SnapshotDigest(snapshotPayload)};
const exactBefore=JSON.stringify(equipped);
const projected=projectFrozenChoiceGameplayV2(game(equipped),snapshot,A);
assert.equal(projected.stats.attack,effectiveStats(equipped).attack+1);
assert.ok(projected.combatChannels.elementalDamage.nature>0);
assert.equal(projected.releaseReady,false);assert.equal(JSON.stringify(equipped),exactBefore);
assert.throws(()=>projectFrozenChoiceGameplayV2(game(),snapshot,A),/equipment_not_applied/);
assert.throws(()=>projectFrozenChoiceGameplayV2(game(equipped),snapshot,P),/scope/);
assert.throws(()=>projectFrozenChoiceGameplayV2({...game(equipped),revision:'10'},snapshot,A),/scope/);
assert.throws(()=>projectFrozenChoiceGameplayV2(game(equipped),{...snapshot,digest:'fake'},A),/scope/);
// The existing story-boss snapshot builders and actual deterministic simulator
// consume the verified primary choice projection. No client state is trusted.
const bossCases=[
 ['FALLEN_KNIGHT',fallenKnightPlayerSnapshot,(p:ReturnType<typeof fallenKnightPlayerSnapshot>)=>simulateFallenKnightStoryBattle(p,'choice-story-frozen')],
 ['BOSS_002',sandTyrantPlayerSnapshot,(p:ReturnType<typeof fallenKnightPlayerSnapshot>)=>simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,p,'choice-story-frozen')],
 ['BOSS_003',frostWyrmPlayerSnapshot,(p:ReturnType<typeof fallenKnightPlayerSnapshot>)=>simulateStoryBossBattle(FROST_WYRM_ENCOUNTER,p,'choice-story-frozen')],
] as const;
// Use an on-strength synthetic primary-stat vector for the damage assertion.
// The minimal custody fixture above has only a helmet and can fall below the
// simulator's minimum strike clamp against higher regional bosses; equal hit
// amounts there are legitimate despite the verified +1 Attack projection.
const bossFixture:GameState={...structuredClone(equipped),character:{...equipped.character!,level:25,attack:120,defense:120,hp:1000,currentHp:1000}};
const bossFixtureBefore=JSON.stringify(bossFixture);
for(const [bossId,legacy,simulate] of bossCases){
 const normal=legacy(bossFixture),candidate=projectFrozenChoiceStoryBossV2(game(bossFixture),snapshot,A,bossId);
 assert.equal(candidate.releaseReady,false);
 assert.equal(candidate.choiceDigest,snapshot.digest);
 assert.equal(candidate.player.attack,normal.attack+1);
 assert.equal(candidate.player.attack,effectiveStats(bossFixture,effects).attack);
 assert.equal(candidate.player.maxHp,effectiveStats(bossFixture,effects).hp);
 assert.ok(normal.power*38+(normal.offense??normal.attack)*14>96*15,'fixture must exceed every boss damage floor');
 assert.deepEqual(simulate(candidate.player),simulate(candidate.player),'frozen choice combat replays deterministically');
 const prior=simulate(normal),next=simulate(candidate.player);
 assert.notDeepEqual(next.events,prior.events,bossId+': an earned attack node must influence actual story-boss hits above the minimum strike clamp');
 assert.throws(()=>projectFrozenChoiceStoryBossV2(game(bossFixture),snapshot,P,bossId),/scope/);
 assert.throws(()=>projectFrozenChoiceStoryBossV2(game(),snapshot,A,bossId),/equipment_not_applied/);
 const emptyPayload={...snapshotPayload,selected:{...snapshotPayload.selected,source:{...snapshotPayload.selected.source,selectedNodeIds:[]},effects:compileConstellationV2('WAYFINDER',25,[])}};
 const empty={...emptyPayload,digest:enemyV2SnapshotDigest(emptyPayload)};
 assert.deepEqual(projectFrozenChoiceStoryBossV2(game(bossFixture),empty,A,bossId).player,normal,'zero allocations preserve the original snapshot');
}
assert.equal(JSON.stringify(bossFixture),bossFixtureBefore);
// Real idle recovery, normal claim command and boss entry share max HP.
const hpFixture:GameState={...structuredClone(equipped),activity:null,outOfCombatSinceMs:1};
const baseHp=effectiveStats(hpFixture).hp,hpEffects={maxHpFlat:200};
hpFixture.character!.currentHp=baseHp;
const hpEnd=1+3_600_000;
const hpRaised=effectiveStats(hpFixture,hpEffects).hp;
assert.equal(hpRaised,baseHp+200);
assert.deepEqual(settleOutOfCombatRecovery(hpFixture,hpEnd,{}),settleOutOfCombatRecovery(hpFixture,hpEnd));
assert.ok(settleOutOfCombatRecovery(hpFixture,hpEnd,hpEffects).character!.currentHp>baseHp);
const hpClaim=executeGameCommand(hpFixture,{type:'claim'},hpEnd,{accountId:A,confirmedTree:{accountId:A,characterId:C,effects:hpEffects}});
assert.ok(hpClaim.state.character!.currentHp>baseHp);
assert.ok(hpClaim.state.character!.currentHp<=hpRaised);
const overCap={...hpFixture,character:{...hpFixture.character!,currentHp:hpRaised+1}};
assert.equal(settleOutOfCombatRecovery(overCap,hpEnd,hpEffects).character!.currentHp,hpRaised);
const bossTime=Date.UTC(2026,11,9,10);
const bossBase=previewFallenKnightBattle(bossFixture,bossTime);
assert.deepEqual(previewFallenKnightBattle(bossFixture,bossTime,'story',undefined,{}),bossBase);
assert.equal(previewFallenKnightBattle(bossFixture,bossTime,'story',undefined,hpEffects).playerMaxHp,bossBase.playerMaxHp+200);
console.log('PASS: confirmed max HP drives idle recovery and existing Fallen Knight preview without changing empty builds');
for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
 const fixture=createCharacter(newGame(0),classId,'Choice mitigation');
 const normal=fallenKnightPlayerSnapshot(fixture);
 assert.deepEqual(fallenKnightPlayerSnapshot(fixture,undefined,undefined,{}),normal);
 const mitigated=fallenKnightPlayerSnapshot(fixture,undefined,undefined,{damageReductionBps:800});
 assert.ok(Math.abs(mitigated.incomingDamageMultiplier-normal.incomingDamageMultiplier*.92)<1e-10);
 assert.deepEqual({...mitigated,incomingDamageMultiplier:normal.incomingDamageMultiplier},normal,'damage reduction is applied once and does not change offensive stats');
 assert.throws(()=>fallenKnightPlayerSnapshot(fixture,undefined,undefined,{fake:1}),/invalid_confirmed_tree_effects/);
}
// The same claim path produces XP, drops, HP and food from one frozen hunt.
// An empty allocation is exactly the original settlement, not a second formula.
const huntStart=Date.UTC(2026,11,9,10),huntEnd=huntStart+60_000;
const hunting:GameState={...structuredClone(equipped),activity:{kind:'combat',targetId:'MOSS_RAT',startedAtMs:huntStart,lastClaimAtMs:huntStart,sessionKills:0,sessionChampions:0}};
hunting.character!.currentHp=effectiveStats(hunting).hp;
const huntBefore=JSON.stringify(hunting);
const huntPayload={...snapshotPayload,reservationId:frozenChoiceHuntReservationIdV2(C,hunting.activity!)};
const huntSnapshot={...huntPayload,digest:enemyV2SnapshotDigest(huntPayload)};
const emptyHuntPayload={...huntPayload,selected:{...huntPayload.selected,source:{...huntPayload.selected.source,selectedNodeIds:[]},effects:compileConstellationV2('WAYFINDER',25,[])}};
const emptyHunt={...emptyHuntPayload,digest:enemyV2SnapshotDigest(emptyHuntPayload)};
const legacyClaim=claimActivity(structuredClone(hunting),huntEnd);
const noNodesClaim=projectFrozenChoiceHuntV2(game(hunting),emptyHunt,A,huntEnd);
assert.deepEqual(noNodesClaim.proposedState,legacyClaim.state);
assert.deepEqual(noNodesClaim.reward,legacyClaim.reward);
const withNodesClaim=projectFrozenChoiceHuntV2(game(hunting),huntSnapshot,A,huntEnd);
assert.equal(withNodesClaim.releaseReady,false);
assert.deepEqual(withNodesClaim,projectFrozenChoiceHuntV2(game(hunting),huntSnapshot,A,huntEnd));
assert.ok(withNodesClaim.reward.kills>=0&&withNodesClaim.reward.endHp!>=0);
assert.throws(()=>projectFrozenChoiceHuntV2(game(hunting),snapshot,A,huntEnd),/hunt_reservation/);
assert.throws(()=>projectFrozenChoiceHuntV2({...game(hunting),revision:'10'},huntSnapshot,A,huntEnd),/scope/);
assert.throws(()=>projectFrozenChoiceHuntV2(game(hunting),huntSnapshot,P,huntEnd),/scope/);
assert.throws(()=>projectFrozenChoiceHuntV2(game({...hunting,activity:{...hunting.activity!,startedAtMs:huntStart+1}}),huntSnapshot,A,huntEnd),/hunt_reservation/);
assert.throws(()=>projectConfirmedHuntSettlementV2({...hunting,activity:{...hunting.activity!,queueManaged:true}},huntEnd,effects),/choice_hunt_scope/);
assert.throws(()=>projectConfirmedHuntSettlementV2(hunting,huntStart-1,effects),/choice_hunt_scope/);
assert.throws(()=>projectConfirmedHuntSettlementV2(hunting,huntEnd,{fake:1}),/invalid_confirmed_tree_effects/);
// Synthetic larger primary effect proves the actual simulator consumes the
// projection even when the earned +1 node rounds to the same early-hunt kill.
const strong=projectConfirmedHuntSettlementV2(hunting,huntEnd,{attackFlat:100,defenseFlat:200});
assert.ok(strong.reward.kills>=legacyClaim.reward.kills);
assert.notDeepEqual(strong.reward,legacyClaim.reward);
// Use the SAME ordinary command settlement path, not an alternate hunt
// engine or additional reward transaction. Host wiring must remain separate.
const claim={type:'claim'};
const trusted=(effects:Record<string,number>)=>({accountId:A,confirmedTree:{accountId:A,characterId:C,effects}});
const commandLegacy=executeGameCommand(hunting,claim,huntEnd,{accountId:A});
assert.deepEqual(executeGameCommand(hunting,claim,huntEnd,trusted({})),commandLegacy);
const commandBoosted=executeGameCommand(hunting,claim,huntEnd,trusted({attackFlat:100,defenseFlat:200}));
assert.ok(commandBoosted.reward!.kills>=commandLegacy.reward!.kills);
assert.notDeepEqual(commandBoosted.reward,commandLegacy.reward);
assert.deepEqual(executeGameCommand(hunting,claim,huntEnd,trusted({attackFlat:100,defenseFlat:200})),commandBoosted);
assert.throws(()=>executeGameCommand(hunting,claim,huntEnd,{accountId:P,confirmedTree:{accountId:A,characterId:C,effects}}),/choice_command_scope/);
assert.throws(()=>executeGameCommand(hunting,claim,huntEnd,{accountId:A,confirmedTree:{accountId:A,characterId:P,effects}}),/choice_command_scope/);
assert.throws(()=>validateGameCommand({type:'claim',args:{confirmedTree:{attackFlat:100}}}));
const queued={...hunting,activity:{...hunting.activity!,queueManaged:true}};
const queuedLegacy=claimActivity(queued,huntEnd);
assert.deepEqual(claimActivity(queued,huntEnd,undefined,undefined,{}),queuedLegacy);
const queuedBoosted=claimActivity(queued,huntEnd,undefined,undefined,{attackFlat:100,defenseFlat:200});
assert.notDeepEqual(queuedBoosted.reward,queuedLegacy.reward);
console.log('PASS: existing gameplay command and queue settlement consume trusted tree effects, zero-effect parity and foreign/client input rejection');
assert.equal(JSON.stringify(hunting),huntBefore);
assert.equal(JSON.stringify(equipped),exactBefore);
console.log('PASS: single-hunt settlement, zero-node parity, immutable replay and stale/foreign/queued reservation rejection');
console.log('PASS: shared stats and CP attribution for all classes, three actual story-boss simulators, zero-choice parity, frozen replay, one-time mitigation, no gear replacement, stale snapshot rejection');
async function main(){
 assert.deepEqual(GAMEPLAY_TREE_CAPS_V2,choicePolicy.caps);
 for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
  const tree=statTreeV2(classId);
  for(const node of tree.nodes){
   const route=statTreeRouteV2(tree,new Set<string>(),node.id);
   if(route.length>0&&route.length<=59)assert.deepEqual(compileGameplayTreeV2(classId,60,route),compileConstellationV2(classId,60,route));
  }
 }
 const savedRow={accountId:A,characterId:C,gameRevision:9,buildRevision:3,classId:'WAYFINDER',policyVersion:CONSTELLATION_POLICY_VERSION_V2,nodes};
 const rpc=async <T>(name:string,args:Record<string,unknown>)=>{assert.equal(name,'read_gameplay_tree_server_v2');assert.deepEqual(args,{p_account_id:A,p_character_id:C,p_expected_version:9});return savedRow as T;};
 const projection=await readGameplayTreeV2(rpc,A,equipped,9);
 assert.equal(encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:100},99),false);
 assert.equal(encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:100},100),true);
 assert.equal(await readEncounterTreeV2({rpc,statTreeAuthorityFromMs:100},A,equipped,9,99),undefined);
 assert.deepEqual(await readEncounterTreeV2({rpc,statTreeAuthorityFromMs:100},A,equipped,9,100),projection);
 await assert.rejects(readEncounterTreeV2({rpc,statTreeAuthorityFromMs:100},P,equipped,9,100),/scope/);
 assert.deepEqual(projection?.effects,effects);
 const displayScope={accountId:A,characterId:C,gameRevision:9};
 const display=confirmedTreeDisplayEffectsV2(projection,displayScope);
 assert.deepEqual(display,{...effects});
 assert.equal(equipmentScreenModel(equipped,display).stats.attack,effectiveStats(equipped,effects).attack);
 assert.equal(equipmentScreenModel(equipped,display).stats.maxHp,effectiveStats(equipped,effects).hp);
 assert.deepEqual(combatPowerRating(equipped,display),combatPowerRating(equipped,effects));
 assert.equal(confirmedTreeDisplayEffectsV2(projection,{...displayScope,characterId:P}),undefined);
 assert.equal(confirmedTreeDisplayEffectsV2(projection,{...displayScope,accountId:P}),undefined);
 assert.equal(confirmedTreeDisplayEffectsV2(projection,{...displayScope,gameRevision:10}),undefined);
 assert.equal(confirmedTreeDisplayEffectsV2({...projection,effects:{invalid:100}},displayScope),undefined);
 assert.equal(confirmedTreeDisplayEffectsV2(undefined,displayScope),undefined);
 console.log('PASS: confirmed Character stats and Combat Power match server effect projection; stale and foreign metadata rejected');
 await assert.rejects(readGameplayTreeV2(rpc,P,equipped,9),/scope/);
 await assert.rejects(readGameplayTreeV2(async <T>()=>({...savedRow,gameRevision:8}) as T,A,equipped,9),/read_scope/);
 await assert.rejects(readGameplayTreeV2(async <T>()=>({...savedRow,nodes:['foreign-node']}) as T,A,equipped,9),/node_identity/);
 assert.equal(await readGameplayTreeV2(async <T>()=>({...savedRow,buildRevision:null,nodes:null,policyVersion:null}) as T,A,equipped,9),undefined);
 assert.equal(await readGameplayTreeV2(async <T>()=>({...savedRow,nodes:null,slotEmpty:true}) as T,A,equipped,9),undefined);
 await assert.rejects(readGameplayTreeV2(async <T>()=>({...savedRow,nodes:null,slotEmpty:false}) as T,A,equipped,9),/read_build/);
 await assert.rejects(readGameplayTreeV2(async <T>()=>({...savedRow,nodes:false,slotEmpty:true}) as T,A,equipped,9),/read_build/);
 console.log('PASS: saved tree server projection, all-class compiler parity, empty slots and stale/foreign/invalid rejection');
 assert.deepEqual(await readCanonicalChoiceCommerceV2(tx,scope,game()),{premiumSlots:1,existingActivitySlotCount:2});
 let activity:ChoiceActivityEvidenceV2={accountId:A,characterId:C,gameRevision:'9',checked:CHOICE_ACTIVITY_GUARDS_V2,busyReason:null};
 const resolve=createCanonicalChoiceContextResolverV2({resolveCombatSlots:async(_tx,e)=>{assert.deepEqual(e.legacyPresetIndices,[4]);assert.equal(e.combatMapping.decision,'unassigned');assert.equal(e.existingActivitySlotCount,2);return [0,1];},readActivity:async()=>activity});
 const ctx=await resolve(tx,scope,game());
 assert.equal(ctx.context.policyVersion,CONSTELLATION_POLICY_VERSION_V2);
 assert.equal(ctx.activityVerified,true);
 let competing=false;
 const initTx:CombatV2RewardSqlTransaction={query:async <Row>(sql:string)=>{assert.match(sql,/to_regclass/);return {rows:[{old_tree:competing?'old_tree':null,old_build:null}] as unknown as Row[]};}};
 const initial=await resolveCanonicalFirstChoiceV2(initTx,ctx.context,game());
 assert.deepEqual(initial.builds.presets,[null,null]);assert.deepEqual(initial.trees,[null,null]);assert.equal(initial.builds.revision,0);
 // Single production slot inherits currently equipped copies at freeze.
 // No equipment writes and no automatic slot activation in the saved state.
 const prodResolve=createCanonicalChoiceContextResolverV2({resolveCombatSlots:async()=>[0],readActivity:async()=>activity,inheritSingleSlotEquipment:true});
 const prod=(await prodResolve(tx,scope,game(equipped))).context;
 assert.deepEqual(prod.inheritedCombatGear,{[gear.slot!]:current.id});
 const prodEmpty=await resolveCanonicalFirstChoiceV2(initTx,prod,game(equipped));
 // Level 25 is above the specialization unlock. A missing specialization
 // must remain invalid, including for a save-only first build.
 const selection={specializationId:null,equipment:{},activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null};
 const create={action:'create' as const,slot:0 as const,expectedRevision:0,name:'Combat',selected:selection};
 assert.throws(()=>planChoiceLoadoutMutationV2(prodEmpty,prod,create),/create_validation/);
 assert.equal(prodEmpty.builds.revision,0);
 const specialization=Object.values(prod.catalog.specializationsById).find(spec=>spec.classId===scope.classId);
 assert.ok(specialization,'Level 25 fixture requires a valid class specialization');
 const created=planChoiceLoadoutMutationV2(prodEmpty,prod,{...create,selected:{...selection,specializationId:specialization.id}});
 assert.equal(created.builds.presets[0]!.selected.specializationId,specialization.id);
 assert.equal(created.builds.selectedSlot,null);
 assert.deepEqual(created.builds.presets[0]!.selected.equipment,{});
 const allocated=planChoiceLoadoutMutationV2(created,prod,{action:'tree_route',slot:0,expectedRevision:1,nodeIds:nodes});
 const inherited=selectedChoiceLoadoutV2(allocated,prod,C);
 assert.deepEqual(inherited.selected.equipment,{[gear.slot!]:current.id});
 assert.deepEqual(inherited.source.selectedNodeIds,[...nodes].sort());
 assert.equal(inherited.effects.attackFlat,1);
 assert.equal(inherited.releaseActivation,false);
 assert.deepEqual(allocated.builds.presets[0]!.selected.equipment,{});
 assert.throws(()=>selectedChoiceLoadoutV2(allocated,{...prod,inheritedCombatGear:null},C),/inherited_equipment_unresolved/);
 assert.throws(()=>selectedChoiceLoadoutV2(allocated,ctx.context,C),/active_slot_required/);
 const unresolved=(await prodResolve(tx,scope,game())).context;
 assert.equal(unresolved.inheritedCombatGear,null);
 assert.equal(JSON.stringify(equipped),exactBefore);
 assert.equal(JSON.stringify(state),before);
 console.log('PASS: save-only production slot freezes exact current gear without equipping, handles legacy unresolved copies and never claims release activation');
 competing=true;await assert.rejects(resolveCanonicalFirstChoiceV2(initTx,ctx.context,game()),/legacy_reconciliation_required/);
 assert.equal(JSON.stringify(state),before);assert.equal(ctx.context.busyReason,undefined);
 assert.deepEqual(ctx.context.allowedSlots,[0,1]);assert.ok(ctx.context.verified.ownedInstanceIds.has(bank.id));
 activity={...activity,checked:['combat']};
 await assert.rejects(resolve(tx,scope,game()),/activity_unverified/);
 activity={...activity,checked:CHOICE_ACTIVITY_GUARDS_V2,gameRevision:'8'};
 await assert.rejects(resolve(tx,scope,game()),/activity_unverified/);
 activity={...activity,gameRevision:'9',busyReason:'dungeon'};
 assert.equal((await resolve(tx,scope,game())).context.busyReason,'dungeon');
 activity={...activity,busyReason:null};
 const fighting={...state,activity:{kind:'combat' as const,targetId:'MOSS_RAT',startedAtMs:0,lastClaimAtMs:0}};
 assert.equal((await resolve(tx,scope,game(fighting))).context.busyReason,'combat');
 assert.equal(JSON.stringify(state),before);
 console.log('PASS: canonical copy custody, shared Bank, legacy/parked/overflow preservation, verified paid slots, all-mode activity coverage and combat lock');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
