import assert from 'node:assert/strict';
import {createCharacter,newGame} from '../../apps/mobile/src/core/game';
import {draftCraftedGearInstance} from '../../apps/mobile/src/core/crafted-gear-instances';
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
assert.ok(inventory.unresolvedEquipped.some(x=>x.slot==='weapon'));
assert.equal(JSON.stringify(state),before);
assert.throws(()=>projectCanonicalChoiceInventoryV2(game({...state,bank:{...state.bank,stacks:[stack(bank),stack(current)]}}),scope),/inventory_conflict/);
assert.throws(()=>projectCanonicalChoiceInventoryV2(game(),{...scope,accountId:P}),/account/);
assert.throws(()=>projectCanonicalChoiceInventoryV2(game(),{...scope,level:26}),/save/);
const tx:CombatV2RewardSqlTransaction={query:async <Row>(sql:string,args?:readonly unknown[])=>{
 assert.match(sql,/private\.commerce_entitlements_v1/);assert.deepEqual(args,[A]);
 return {rows:[{vip:false,vip_plus:true,supporter:false}] as unknown as Row[]};
}};
async function main(){
 assert.deepEqual(await readCanonicalChoiceCommerceV2(tx,scope,game()),{premiumSlots:1,existingActivitySlotCount:2});
 let activity:ChoiceActivityEvidenceV2={accountId:A,characterId:C,gameRevision:'9',checked:CHOICE_ACTIVITY_GUARDS_V2,busyReason:null};
 const resolve=createCanonicalChoiceContextResolverV2({resolveCombatSlots:async(_tx,e)=>{assert.deepEqual(e.legacyPresetIndices,[4]);assert.equal(e.existingActivitySlotCount,2);return [0,1];},readActivity:async()=>activity});
 const ctx=await resolve(tx,scope,game());
 assert.equal(ctx.context.policyVersion,CONSTELLATION_POLICY_VERSION_V2);
 assert.equal(ctx.activityVerified,true);assert.equal(ctx.context.busyReason,undefined);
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
