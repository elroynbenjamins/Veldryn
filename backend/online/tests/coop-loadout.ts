import {projectNativeCoopEffectGemsV2} from '../native-effect-coop-candidate-v2';
import {projectWornEffectGemCopiesV2,validateNativeEffectWornCopiesV2} from '../../../apps/mobile/src/core/native-effect-worn-set-v2';
import {addCappedNativeGemGainV2,projectWornNativeStatGemsV2} from '../../../apps/mobile/src/core/native-gem-stat-preview-v2';
import {projectPersistedNativeGemLoadoutV2,projectPersistedNativeGemStatsAndRatingV2} from '../native-gem-loadout-preview';
import {legacyCharacterTotalXpAtLevel,rebasedCombatLevelFromLegacyLevel,totalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {rebaseLegacyCombatLevel} from '../../src/server/coop/config';
import {strict as assert} from 'node:assert';
import {CLASSES} from '../../../apps/mobile/src/content/classes';
import {noviceItemId,noviceSetFor} from '../../../apps/mobile/src/content/novice-sets';
import {createCharacter,newGame,effectiveStats,soloHuntEffectiveStats,startCombat,claimActivity,fallenKnightPlayerSnapshot} from '../../../apps/mobile/src/core/game';
import {NATIVE_STAT_GEMS_ENABLED_V2} from '../../../apps/mobile/src/content/gem-transition-v2';
import {V33_EQUIPMENT_RECIPES} from '../../../apps/mobile/src/content/equipment-recipes-v33';
import {equipmentBonusRange} from '../../../apps/mobile/src/core/equipment-bonus-rolls';
import {itemDef} from '../../../apps/mobile/src/content/items';
import {EQUIPMENT_SETS} from '../../../apps/mobile/src/content/equipment-sets';
import {combatantFromVerifiedSnapshot} from '../../src/server/combat/snapshot-adapter';
import {simulateCombat} from '../../src/server/combat/engine';
import {normalizeFaith} from '../../../apps/mobile/src/core/faith';
import type {CraftedGearInstance} from '../../../apps/mobile/src/core/types';
import {createHash} from 'node:crypto';
import {classSkillsFor} from '../../../apps/mobile/src/content/class-skills';
import {classPassiveLegacyV3} from '../../../apps/mobile/src/core/class-skills';
import {combatTotalXpForLevelV2} from '../../../apps/mobile/src/core/combat-xp-curve-v2';
import {combatPowerRating} from '../../../apps/mobile/src/core/combat-power';
import {worldBossFighterFromStateV112} from '../world-boss-live-v112';
import {deriveOnlineCoopLoadout,onlineCoopLoadoutHash} from '../coop-loadout';
import {assertCompanionIdle} from '../../../apps/mobile/src/core/companion-runtime';
import {moveCraftedGearInstance,equipCraftedGearInstance} from '../../../apps/mobile/src/core/crafted-gear-ownership';
import {resolveAndFreezeLoadout} from '../../src/server/coop/loadout-snapshots';
for(let oldLevel=1;oldLevel<=100;oldLevel++)assert.equal(rebaseLegacyCombatLevel(oldLevel),rebasedCombatLevelFromLegacyLevel(oldLevel),'backend co-op gates must match the mobile Combat XP curve');
for(const definition of CLASSES){
 const state=createCharacter(newGame(0),definition.id,'Coop Test');state.character!.level=25;state.character!.xp=legacyCharacterTotalXpAtLevel(25);
 const before=JSON.stringify(state),weak=deriveOnlineCoopLoadout('owner',state,1);
 assert.equal(JSON.stringify(state),before,'publication never grants or changes gear');
 state.character!.equipment=Object.fromEntries(noviceSetFor(definition.id).slots.map(slot=>[slot,noviceItemId(definition.id,slot)]));
 const full=deriveOnlineCoopLoadout('owner',state,2);
 assert.ok(full.stats.maxHp>=weak.stats.maxHp);assert.ok(full.stats.attackPower>=weak.stats.attackPower);assert.ok(full.stats.defense>=weak.stats.defense);
 const frozen=resolveAndFreezeLoadout({accountId:'owner',characterId:full.characterId,loadoutId:'current',expectedRevision:2,minLevel:rebasedCombatLevelFromLegacyLevel(15),syncLevel:25,repository:{getOwnedLoadout:()=>full}});
 assert.equal(frozen.readiness.ready,true);assert.equal(full.legalEquipment,true);
 state.character!.level=100;state.character!.xp=legacyCharacterTotalXpAtLevel(100);
 const veteran=deriveOnlineCoopLoadout('owner',state,3);
 const earlyDungeonEcho=resolveAndFreezeLoadout({accountId:'owner',characterId:veteran.characterId,loadoutId:'current',expectedRevision:3,minLevel:rebasedCombatLevelFromLegacyLevel(15),syncLevel:25,repository:{getOwnedLoadout:()=>veteran}});
 assert.equal(earlyDungeonEcho.normalized.before.level,100,'the published Echo may qualify for every dungeon');
 assert.equal(earlyDungeonEcho.normalized.effectiveLevel,25,'early dungeons down-sync a level-100 Echo');
 assert.equal(earlyDungeonEcho.normalized.snapshot.level,25,'combat receives the dungeon sync level');
 if(definition.role==='Tank')assert.equal(frozen.normalized.abilities[0].effects[0].value,500,'threat amounts are not percentage buffs');
 assert.ok(onlineCoopLoadoutHash(full)!==onlineCoopLoadoutHash(weak));
 const reordered={...Object.fromEntries(Object.entries(full).reverse()),stats:Object.fromEntries(Object.entries(full.stats).reverse())} as typeof full;
 assert.equal(onlineCoopLoadoutHash(full),onlineCoopLoadoutHash(reordered),'jsonb key ordering cannot invalidate a published snapshot');
 state.character!.equipment.weapon=noviceItemId(definition.id,'boots');
 assert.equal(deriveOnlineCoopLoadout('owner',state,3).legalEquipment,false,'wrong-slot gear cannot publish an eligible loadout');
}

// A temporary rating reduction moves the published rating (display, entry gates,
// brackets) but never the stats, nor the rating that scales combat strength.
{
 const state=createCharacter(newGame(0),'IRONWARDEN','Adjusted Rating');state.character!.level=25;state.character!.xp=legacyCharacterTotalXpAtLevel(25);
 state.character!.equipment=Object.fromEntries(noviceSetFor('IRONWARDEN').slots.map(slot=>[slot,noviceItemId('IRONWARDEN',slot)]));
 const plain=deriveOnlineCoopLoadout('owner',state,1);
 assert.equal('unadjustedCombatPower' in plain,false,'unadjusted characters keep their existing loadout hash');
 const adjusted=deriveOnlineCoopLoadout('owner',{...state,combatPowerAdjustment:{characterId:state.character!.id,reduction:100,startsAtMs:Date.now()-1000,endsAtMs:Date.now()+3_600_000}},1);
 assert.equal(adjusted.combatPower,plain.combatPower!-100);assert.equal(adjusted.unadjustedCombatPower,plain.combatPower);
 assert.deepEqual(adjusted.stats,plain.stats);
 const freeze=(record:typeof plain,minCombatPower?:number)=>resolveAndFreezeLoadout({accountId:'owner',characterId:record.characterId,loadoutId:'current',expectedRevision:1,minLevel:1,minCombatPower,syncLevel:25,repository:{getOwnedLoadout:()=>record}});
 assert.equal(freeze(adjusted).unadjustedCombatPower,plain.combatPower,'the frozen snapshot keeps the strength rating');
 assert.deepEqual(freeze(adjusted).normalized,freeze(plain).normalized);
 assert.ok(freeze(plain,plain.combatPower));assert.throws(()=>freeze(adjusted,plain.combatPower),/dungeon_power_requirement/);
}

// An active Companion Trial reserves its team for companion-only activities,
// but does not prevent a player from bringing that owned companion into a dungeon.
const trialDungeonState=createCharacter(newGame(0),'IRONWARDEN','Trial Dungeon');
trialDungeonState.account.unlockedCombatCompanionIds=['UNIT_001'];
trialDungeonState.account.combatCompanionProgress={UNIT_001:{level:1,xp:0,ascensionTier:0,bondLevel:1,bondXp:0,bondTraitUnlocked:false}};
trialDungeonState.character!.equippedCombatCompanionId='UNIT_001';
trialDungeonState.account.companionTrialProgress={season:{activeRun:{teamCompanionIds:['UNIT_001']}}} as any;
assert.throws(()=>assertCompanionIdle(trialDungeonState,'UNIT_001'),/Companion is busy/,'Non-dungeon systems still reserve companions in active Trials');
const trialDungeonLoadout=deriveOnlineCoopLoadout('owner',trialDungeonState,12);
assert.equal(trialDungeonLoadout.stats.combatCompanion?.companionId,'UNIT_001','Dungeon server includes a companion actively participating in Trials');
trialDungeonState.account.companionAssignments=[{companionIds:['UNIT_001'],status:'active'}] as any;
assert.throws(()=>deriveOnlineCoopLoadout('owner',trialDungeonState,13),/Companion is busy/,'Sanctuary Expeditions remain incompatible with dungeon assists');

/** Online Loadout -> frozen snapshot -> actual combat engine, using a real
 * forged gear instance instead of an invented client-side Effect Gem payload.
 * This test catches a missing socket-to-combat bridge even when isolated
 * gem-effects-v1 engine tests pass. */
const equipped=createCharacter(newGame(0),'IRONWARDEN','Dungeon Gem Parity');
equipped.character!.level=25;equipped.character!.xp=legacyCharacterTotalXpAtLevel(25);
// A valid dungeon publication needs the class's complete readiness kit.
equipped.character!.equipment=Object.fromEntries(noviceSetFor('IRONWARDEN').slots.map(slot=>[slot,noviceItemId('IRONWARDEN',slot)]));
const ringId=V33_EQUIPMENT_RECIPES.find(row=>row.classId==='IRONWARDEN'&&row.v33EquipmentTier==='T1'&&itemDef(row.output.itemId).slot==='ring')!.output.itemId;
const instanceId='gear:dungeon-gem-parity:ring';
const baseInstance:CraftedGearInstance={
 id:instanceId,itemId:ringId,ownerCharacterId:equipped.character!.id,
 rarity:'rare',quality:80,acquireSource:'craft',sourceReceiptKey:'dungeon-gem-parity',createdAtMs:1,
 enhancement:{rank:0,failures:0,gemIds:[]},
};
equipped.character!.equipment.ring=ringId;
equipped.character!.equipmentInstanceIds={ring:instanceId};
equipped.account.craftedGearInstances=[baseInstance];
const plain=deriveOnlineCoopLoadout('owner',equipped,8);
const gemmedInstance:CraftedGearInstance={...baseInstance,enhancement:{
 rank:0,failures:0,statGemId:'gem:stat_precision:g5',effectGemId:'gem:effect_predator:g5',
 gemIds:['gem:stat_precision:g5','gem:effect_predator:g5'],
}};
equipped.account.craftedGearInstances=[gemmedInstance];
const gemmed=deriveOnlineCoopLoadout('owner',equipped,8);
assert.ok(gemmed.stats.accuracy>plain.stats.accuracy,'Equipped forged Precision gem must increase authoritative dungeon Accuracy');
assert.equal(gemmed.stats.effectGems?.length,1,'Equipped forged Effect Gem must enter the authoritative dungeon snapshot');
assert.equal(gemmed.stats.effectGems?.[0]?.familyId,'effect_predator');
assert.equal(gemmed.stats.effectGems?.[0]?.resonance,1);
assert.ok((gemmed.stats.effectGems?.[0]?.totalValue??0)>0);
const baselinePredator=gemmed.stats.effectGems?.[0]?.totalValue??0;
const highRollInstance:CraftedGearInstance={...gemmedInstance,enhancement:{...gemmedInstance.enhancement,statGemRollPercent:120,effectGemRollPercent:120}};
equipped.account.craftedGearInstances=[highRollInstance];
const highRoll=deriveOnlineCoopLoadout('owner',equipped,8);
assert.ok(highRoll.stats.accuracy>gemmed.stats.accuracy,'A saved Stat Gem roll improves dungeon accuracy, not just local combat');
assert.ok(Math.abs((highRoll.stats.effectGems?.[0]?.totalValue??0)-baselinePredator*1.2)<1e-6,'A saved 120% Effect Gem roll reaches the dungeon loadout');
assert.notEqual(onlineCoopLoadoutHash(highRoll),onlineCoopLoadoutHash(gemmed),'Rolled gem improvements must alter the authoritative dungeon snapshot hash');
equipped.account.craftedGearInstances=[gemmedInstance];

assert.notEqual(onlineCoopLoadoutHash(gemmed),onlineCoopLoadoutHash(plain),'Publication hash must change when a forged gem changes');
const frozenGems=resolveAndFreezeLoadout({
 accountId:'owner',characterId:gemmed.characterId,loadoutId:'current',expectedRevision:8,
 minLevel:rebasedCombatLevelFromLegacyLevel(15),syncLevel:25,repository:{getOwnedLoadout:()=>gemmed},
});
assert.deepEqual(frozenGems.normalized.snapshot.effectGems,gemmed.stats.effectGems,
 'Freeze/normalization must preserve canonical Effect Gem values and Resonance');
const combatant=combatantFromVerifiedSnapshot(frozenGems.normalized.snapshot,frozenGems.normalized.abilities);
assert.deepEqual(combatant.effectGems,gemmed.stats.effectGems,
 'Live/Q-Mode combatant creation must retain frozen Effect Gems');
const dummy={
 id:'DUNGEON_GEM_TARGET',name:'Elite dungeon target',team:'enemies' as const,role:'enemy' as const,
 level:25,stats:{maxHp:100000,attackPower:1,healingPower:0,defense:0,accuracy:1,evasion:0,critChance:0,critMultiplier:1.5,haste:0},
 basicAttackMs:999999,basicAttackCoeff:.01,abilities:[],boss:true,tags:['elite'],
};
const withPredator=simulateCombat({seed:'dungeon-gem-parity',players:[combatant],enemies:[dummy],maxDurationMs:15000});
const withoutPredator=simulateCombat({seed:'dungeon-gem-parity',players:[{...combatant,effectGems:[]}],enemies:[dummy],maxDurationMs:15000});
assert.ok(withPredator.players[0].damageDone>withoutPredator.players[0].damageDone,
 'A real forged Predator gem must affect actual dungeon combat damage, not just its inspection popup');
const savageInstance:CraftedGearInstance={...baseInstance,enhancement:{
 rank:0,failures:0,statGemId:'gem:stat_savage:g5',gemIds:['gem:stat_savage:g5'],
}};
equipped.account.craftedGearInstances=[savageInstance];
const savage=deriveOnlineCoopLoadout('owner',equipped,9);
assert.ok((savage.stats.critMultiplier??1.5)>1.5,'Savage must increase the frozen Crit Damage multiplier');
const frozenSavage=resolveAndFreezeLoadout({
 accountId:'owner',characterId:savage.characterId,loadoutId:'current',expectedRevision:9,
 minLevel:rebasedCombatLevelFromLegacyLevel(15),syncLevel:25,repository:{getOwnedLoadout:()=>savage},
});
assert.ok(combatantFromVerifiedSnapshot(frozenSavage.normalized.snapshot,frozenSavage.normalized.abilities).stats.critMultiplier>1.5,
 'Authoritative dungeon engine must receive Savage Critical Damage rather than its default multiplier');
// A Forge record's original crafter is not the current physical holder.
// Use the actual bank transfer/equip reducers, rather than relabel a worn
// record and pretend the original creator is a different physical location.
const shared=structuredClone(equipped);
delete shared.character!.equipment.ring;
delete shared.character!.equipmentInstanceIds!.ring;
shared.account.craftedGearInstances=[{...highRollInstance,ownerCharacterId:'another-character'}];
shared.bank.stacks.push({itemId:ringId,quantity:1,instanceId});
assert.equal(deriveOnlineCoopLoadout('owner',shared,10).stats.effectGems?.length??0,0,'Bank copy is not equipped');
const received=moveCraftedGearInstance(shared,instanceId,'inventory');
const wornShared=equipCraftedGearInstance(received,instanceId);
assert.equal(wornShared.account.craftedGearInstances![0].ownerCharacterId,'another-character','Transfer preserves immutable crafting provenance');
const sharedLoadout=deriveOnlineCoopLoadout('owner',wornShared,10);
assert.equal(sharedLoadout.stats.effectGems?.length,1,'Verified transferred copy contributes to current wearer');
assert.ok(Math.abs((sharedLoadout.stats.effectGems?.[0]?.totalValue??0)-baselinePredator*1.2)<1e-6,'Transferred exact copy keeps earned roll');
const doubleMarked=structuredClone(wornShared);
doubleMarked.bank.stacks.push({itemId:ringId,quantity:1,instanceId});
doubleMarked.character!.gearEnhancements={...doubleMarked.character!.gearEnhancements,[ringId]:gemmedInstance.enhancement};
assert.equal(deriveOnlineCoopLoadout('owner',doubleMarked,11).stats.effectGems?.length??0,0,'Duplicated physical marker cannot grant a bonus or fall back to a stale item mirror');
const missingRecord=structuredClone(doubleMarked);
missingRecord.bank.stacks=missingRecord.bank.stacks.filter(s=>s.instanceId!==instanceId);
missingRecord.account.craftedGearInstances=[];
assert.equal(deriveOnlineCoopLoadout('owner',missingRecord,11).stats.effectGems?.length??0,0,'Missing receipt cannot grant a stale mirrored canonical bonus');
const doubleReceipt=structuredClone(wornShared);
doubleReceipt.account.craftedGearInstances!.push({...doubleReceipt.account.craftedGearInstances![0]});
assert.equal(deriveOnlineCoopLoadout('owner',doubleReceipt,11).stats.effectGems?.length??0,0,'Duplicate receipts do not grant bonuses');

console.log('online co-op loadout derivation PASS: nine distinct kits, owned equipment, early-dungeon Echo down-sync, no grants, revision hashes, slot validation');
console.log('PASS: real equipped forged Stat/Effect Gems survive dungeon freeze and change combat');

/**
 * Two genuine V33 equipment paths must produce different authoritative
 * Dungeon snapshots. The server recalculates both from its saved game state;
 * the client cannot substitute a guessed readiness or combat-power value.
 */
for(const definition of CLASSES){
 const paths=EQUIPMENT_SETS.filter(set=>set.classId===definition.id&&set.tier==='T2');
 const foundation=paths.find(set=>set.path==='Foundation');
 const alternate=paths.find(set=>set.path==='Alternate');
 assert.equal(paths.length,2,definition.id+' keeps exactly Foundation and Alternate');
 assert.ok(foundation&&alternate,definition.id+' has both T2 equipment sets');
 const state=createCharacter(newGame(0),definition.id,'Two-path Dungeon');
 state.character!.level=100;
 state.character!.xp=legacyCharacterTotalXpAtLevel(100);
 const snapshotFor=(ids:readonly string[])=>{
   state.character!.equipment=Object.fromEntries(ids.map(id=>[itemDef(id).slot,id]));
   return deriveOnlineCoopLoadout('owner',state,11);
 };
 const f=snapshotFor(foundation!.itemIds),a=snapshotFor(alternate!.itemIds);
 assert.equal(f.legalEquipment,true,definition.id+' Foundation equipment stays legal');
 assert.equal(a.legalEquipment,true,definition.id+' Alternate equipment stays legal');
 assert.ok(
   Math.abs(f.stats.attackPower-a.stats.attackPower)>1e-6||
   Math.abs(f.stats.defense-a.stats.defense)>1e-6||
   Math.abs(f.stats.maxHp-a.stats.maxHp)>1e-6,
   definition.id+' switching paths must change server-calculated dungeon combat stats',
 );
 assert.notEqual(onlineCoopLoadoutHash(f),onlineCoopLoadoutHash(a),
   definition.id+' switching paths must invalidate the previous frozen snapshot');
}
console.log('PASS: both V33 equipment paths alter real server-owned dungeon loadouts and hashes');

/** Historical nonweapon v4 Healing Power remains a real, server-derived combat effect.
 * Both snapshots come from the same owned equipment ID. Only its exact
 * immutable Forge receipt changes; there is no client-supplied combat stat.
 * Ability Damage remains unmintable until the coordinated Combat 2.0 update.
 */
const healingGearState=createCharacter(newGame(0),'DAWNKEEPER','Dungeon Healing Roll');
healingGearState.character!.level=25;
healingGearState.character!.xp=legacyCharacterTotalXpAtLevel(25);
// A legal, mixed novice/T2 loadout stays below the dungeon's intentional
// hard healing cap, proving the affix changes resolved healing in real play.
healingGearState.character!.equipment=Object.fromEntries(
 noviceSetFor('DAWNKEEPER').slots.map(slot=>[slot,noviceItemId('DAWNKEEPER',slot)]));
const healingGlovesId=V33_EQUIPMENT_RECIPES.find(row=>
 row.classId==='DAWNKEEPER'&&row.v33EquipmentTier==='T2'&&itemDef(row.output.itemId).slot==='gloves')!.output.itemId;
const healingReceiptId='t2-support-healing-gloves';
const cleanHealingGloves:CraftedGearInstance={
 id:healingReceiptId,itemId:healingGlovesId,ownerCharacterId:healingGearState.character!.id,
 rarity:'uncommon',quality:50,acquireSource:'craft',sourceReceiptKey:'support-healing-affix-parity',
 createdAtMs:1,enhancement:{rank:0,failures:0,gemIds:[]},
};
healingGearState.character!.equipment.gloves=healingGlovesId;
healingGearState.character!.equipmentInstanceIds={gloves:healingReceiptId};
healingGearState.account.craftedGearInstances=[cleanHealingGloves];
const unrolledHealingLoadout=deriveOnlineCoopLoadout('owner',healingGearState,20);
const healingBps=equipmentBonusRange(2,'healingPower','gloves','uncommon',4)?.[0];
assert.ok(Number.isInteger(healingBps)&&healingBps!==undefined&&healingBps>0,'Legacy v4 support equipment must keep its original Healing Power range');
const rolledHealingGloves:CraftedGearInstance={
 ...cleanHealingGloves,equipmentBonusRollVersion:4,
 equipmentBonuses:[{stat:'healingPower',basisPoints:healingBps!}],
};
healingGearState.account.craftedGearInstances=[rolledHealingGloves];
const rolledHealingLoadout=deriveOnlineCoopLoadout('owner',healingGearState,20);
assert.ok(Math.abs(rolledHealingLoadout.stats.healingPower/
  unrolledHealingLoadout.stats.healingPower-(1+healingBps!/10000))<1e-9,
 'A real equipped T2 Healing Power roll must increase the trusted dungeon healing snapshot exactly once');
assert.equal(rolledHealingLoadout.stats.attackPower,unrolledHealingLoadout.stats.attackPower,
 'Ability Power must not increase basic attacks');
assert.ok(Math.abs((rolledHealingLoadout.stats.abilityDamagePct??0)-(unrolledHealingLoadout.stats.abilityDamagePct??0)-healingBps!/10000)<1e-9,
 'An old Healing Power roll is Ability Power: it also raises class-skill damage by its value');
assert.equal(rolledHealingLoadout.stats.maxHp,unrolledHealingLoadout.stats.maxHp,
 'Healing Power must not silently add health');
assert.notEqual(onlineCoopLoadoutHash(rolledHealingLoadout),onlineCoopLoadoutHash(unrolledHealingLoadout),
 'Changing the verified healing receipt must invalidate the stale queued snapshot hash');
const freezeHealing=(record:ReturnType<typeof deriveOnlineCoopLoadout>)=>resolveAndFreezeLoadout({
 accountId:'owner',characterId:record.characterId,loadoutId:'current',expectedRevision:20,
 minLevel:rebasedCombatLevelFromLegacyLevel(15),syncLevel:25,repository:{getOwnedLoadout:()=>record},
});
const frozenUnrolledHealing=freezeHealing(unrolledHealingLoadout);
const frozenRolledHealing=freezeHealing(rolledHealingLoadout);
assert.ok(frozenRolledHealing.normalized.snapshot.healingPower>frozenUnrolledHealing.normalized.snapshot.healingPower,
 'Dungeon normalization must retain a real T2 Healing Power affix');
const healingCombatant=combatantFromVerifiedSnapshot(
 frozenRolledHealing.normalized.snapshot,frozenRolledHealing.normalized.abilities);
assert.equal(healingCombatant.stats.healingPower,frozenRolledHealing.normalized.snapshot.healingPower,
 'The verified healing affix must reach the real dungeon combat engine');
healingGearState.character!.equipmentInstanceIds={gloves:'nonexistent-t2-copy'};
const wrongReceipt=deriveOnlineCoopLoadout('owner',healingGearState,20);
assert.equal(wrongReceipt.stats.healingPower,unrolledHealingLoadout.stats.healingPower,
 'A missing equipped receipt must not borrow a healing roll from another saved copy');
console.log('PASS: server-owned T2 Healing Power affixes change frozen dungeon healing but not attack or unrelated copies');



/** Seven launch-safe T1 affixes must improve actual solo/boss stats and
 * survive the server-owned dungeon snapshot/freeze pipeline. The unrolled
 * control uses the same exact item/rarity/quality and only swaps its receipt.
 * This is a cross-mode contract, not a claim of successful staging QA. */
for(const test of [
 {stat:'maxHp',classId:'DREADGUARD',field:'maxHp',soloField:'hp'},
 {stat:'armor',classId:'DREADGUARD',field:'defense',soloField:'defense'},
 {stat:'critRate',classId:'WAYFINDER',field:'critChance',soloField:'critChance'},
 {stat:'critDamage',classId:'WAYFINDER',field:'critMultiplier',soloField:'critMultiplier'},
 {stat:'accuracy',classId:'WAYFINDER',field:'accuracy',soloField:'accuracy'},
 {stat:'evasion',classId:'DREADGUARD',field:'evasion',soloField:'evasion'},
 {stat:'haste',classId:'DAWNKEEPER',field:'haste',soloField:'haste'},
] as const){
 const state=createCharacter(newGame(0),test.classId,'Tier One Stat Parity');
 state.character!.level=25;state.character!.xp=legacyCharacterTotalXpAtLevel(25);
 state.character!.equipment=Object.fromEntries(noviceSetFor(test.classId).slots.map(slot=>[slot,noviceItemId(test.classId,slot)]));
 const itemId=V33_EQUIPMENT_RECIPES.find(row=>row.classId===test.classId&&row.v33EquipmentTier==='T1'
   &&itemDef(row.output.itemId).slot==='gloves')!.output.itemId;
 const instanceId='t1-seven-stat-'+test.stat;
 const unrolled:CraftedGearInstance={
  id:instanceId,itemId,ownerCharacterId:state.character!.id,rarity:'uncommon',quality:50,
  acquireSource:'craft',sourceReceiptKey:instanceId,createdAtMs:1,
  enhancement:{rank:0,failures:0,gemIds:[]},
 };
 state.character!.equipment.gloves=itemId;
 state.character!.equipmentInstanceIds={gloves:instanceId};
 state.account.craftedGearInstances=[unrolled];
 const baseSolo=effectiveStats(state),baseBoss=fallenKnightPlayerSnapshot(state);
 const baseCoop=deriveOnlineCoopLoadout('owner',state,25);
 const bps=equipmentBonusRange(1,test.stat,'gloves','uncommon',5)?.[0];
 assert.ok(bps&&bps>0,'T1 safe roll has an authored range: '+test.stat);
 state.account.craftedGearInstances=[{...unrolled,equipmentBonusRollVersion:5,equipmentBonuses:[{stat:test.stat,basisPoints:bps!}]}];
 const rolledSolo=effectiveStats(state),rolledBoss=fallenKnightPlayerSnapshot(state);
 const rolledCoop=deriveOnlineCoopLoadout('owner',state,25);
 assert.ok(rolledSolo[test.soloField]>baseSolo[test.soloField],'Solo effect missing for T1 '+test.stat);
 assert.ok(rolledBoss[test.field]>baseBoss[test.field],'Story boss effect missing for T1 '+test.stat);
 assert.ok((rolledCoop.stats[test.field]??0)>(baseCoop.stats[test.field]??0),'Dungeon snapshot effect missing for T1 '+test.stat);
 const freeze=(record:ReturnType<typeof deriveOnlineCoopLoadout>)=>resolveAndFreezeLoadout({
  accountId:'owner',characterId:record.characterId,loadoutId:'current',expectedRevision:25,
  minLevel:rebasedCombatLevelFromLegacyLevel(15),syncLevel:25,repository:{getOwnedLoadout:()=>record},
 });
 const baseFrozen=freeze(baseCoop),rolledFrozen=freeze(rolledCoop);
 assert.ok((rolledFrozen.normalized.snapshot[test.field]??0)>(baseFrozen.normalized.snapshot[test.field]??0),
  'Dungeon frozen combatant must receive T1 '+test.stat);
 assert.notEqual(onlineCoopLoadoutHash(rolledCoop),onlineCoopLoadoutHash(baseCoop),
  'A genuine new stat roll must change its signed loadout hash: '+test.stat);
 state.character!.equipmentInstanceIds={gloves:'not-the-saved-copy'};
 assert.equal(deriveOnlineCoopLoadout('owner',state,25).stats[test.field],baseCoop.stats[test.field],
  'Dungeon must not borrow an affix from an unselected equipment receipt: '+test.stat);
}
console.log('PASS: all seven new T1 stat affixes reach solo, story boss and frozen dungeon stats');

// Real saved-state bridge: native sockets must come from the physical equipped
// marker, not a stale item-ID enhancement, stored duplicate or client bonus.
const nativeSaved=structuredClone(equipped);
nativeSaved.character!.equipment.ring=ringId;
nativeSaved.character!.equipmentInstanceIds={ring:instanceId};
nativeSaved.account.craftedGearInstances=[{...baseInstance,enhancement:{rank:0,failures:0,gemIds:[],statGemId:'gem:stat2_fortitude:g5',statGemRollPercent:120,effectGemId:'gem:effect2_mercy:g5',effectGemRollPercent:100}}];
nativeSaved.character!.gearEnhancements={...nativeSaved.character!.gearEnhancements,[ringId]:{rank:0,failures:0,gemIds:['gem:stat_might:g5'],statGemId:'gem:stat_might:g5'}};
const nativeSavedBefore=JSON.stringify(nativeSaved),nativeProjection=projectPersistedNativeGemLoadoutV2('owner',nativeSaved,20);
assert.equal(JSON.stringify(nativeSaved),nativeSavedBefore,'Projection must never mutate account state');
assert.deepEqual(nativeProjection.nativeStats,{defense_pct:.03,ward_pp:.0132});
assert.deepEqual(projectWornNativeStatGemsV2(nativeSaved),nativeProjection.nativeStats,'Shared stat path must exactly match server-owned socket projection');
assert.equal(nativeProjection.nativeEffects.length,2);
assert.equal(nativeProjection.nativeEffects[0].nativeFamilyId,'effect2_mercy');
assert.deepEqual(nativeProjection.wornIds,[instanceId]);
assert.equal(nativeProjection.statCopies[0].instanceId,instanceId);
assert.equal(nativeProjection.effectCopies[0].instanceId,instanceId);
assert.equal(nativeProjection.combatReady,false);
assert.equal(nativeProjection.cpApproved,false);
assert.equal(nativeProjection.releaseEnabled,false);
assert.equal(projectPersistedNativeGemLoadoutV2('owner',nativeSaved,20).digest,nativeProjection.digest);
assert.notEqual(projectPersistedNativeGemLoadoutV2('owner',nativeSaved,21).digest,nativeProjection.digest);
assert.notEqual(projectPersistedNativeGemLoadoutV2('different-owner',nativeSaved,20).digest,nativeProjection.digest);
const nativeBadRoll=structuredClone(nativeSaved);
nativeBadRoll.account.craftedGearInstances![0].enhancement.statGemRollPercent=81;
assert.throws(()=>projectPersistedNativeGemLoadoutV2('owner',nativeBadRoll,20),/native_gem_loadout_invalid_native_socket/);
const nativeNoMarker=structuredClone(nativeSaved);
nativeNoMarker.character!.equipmentInstanceIds={};
nativeNoMarker.character!.gearEnhancements![ringId]=nativeNoMarker.account.craftedGearInstances![0].enhancement;
assert.throws(()=>projectPersistedNativeGemLoadoutV2('owner',nativeNoMarker,20),/native_gem_loadout_native_requires_exact_copy/);
const nativeDuplicate=structuredClone(nativeSaved);
nativeDuplicate.bank.stacks.push({itemId:ringId,quantity:1,instanceId});
assert.throws(()=>projectPersistedNativeGemLoadoutV2('owner',nativeDuplicate,20),/equipped_copy_custody_conflict/);
assert.throws(()=>projectWornNativeStatGemsV2(nativeDuplicate),/native_stat_copy_custody_conflict/);
assert.throws(()=>projectWornNativeStatGemsV2(nativeBadRoll),/invalid_native_stat_socket/);
assert.throws(()=>projectWornNativeStatGemsV2(nativeNoMarker),/native_stat_requires_exact_copy/);
const nativeMissing=structuredClone(nativeSaved);
nativeMissing.account.craftedGearInstances=[];
assert.throws(()=>projectPersistedNativeGemLoadoutV2('owner',nativeMissing,20),/equipped_copy_custody_conflict/);

// Exercise the same shared effective-stat and CP functions used by live
// read models, with an explicit QA-only input from verified saved sockets.
const nativeStatRating=projectPersistedNativeGemStatsAndRatingV2('owner',nativeSaved,20);
assert.equal(nativeStatRating.stats.attack,nativeStatRating.baseline.attack,'Fortitude must not directly increase Attack');
assert.ok(Math.abs(nativeStatRating.stats.defense/nativeStatRating.baseline.defense-1.03)<1e-9);
assert.ok(Math.abs(nativeStatRating.stats.ward-nativeStatRating.baseline.ward-.0132)<1e-9);
assert.ok(nativeStatRating.combatPowerDelta>0);
assert.equal(nativeStatRating.rating.rows.reduce((sum,row)=>sum+row.value,0),nativeStatRating.rating.total);
assert.equal(nativeStatRating.releaseEnabled,false);
// An explicit empty preview means "no native stat gems". That is the same as
// passing no preview at all only while the native stat lane is off; once it is
// on, omitting the preview applies the saved sockets instead, so the two must
// differ by exactly the socketed contribution rather than match.
if(NATIVE_STAT_GEMS_ENABLED_V2){
 const empty=effectiveStats(nativeSaved,undefined,undefined,{}),socketed=effectiveStats(nativeSaved);
 assert.equal(empty.ward,0,'An explicit empty preview grants no native stat gems');
 assert.ok(Math.abs(socketed.ward-empty.ward-.0132)<1e-9,'Omitting the preview applies exactly the saved sockets');
}else{
 assert.deepEqual(effectiveStats(nativeSaved,undefined,undefined,{}),effectiveStats(nativeSaved),'Empty preview preserves legacy stats');
}
assert.throws(()=>effectiveStats(nativeSaved,undefined,undefined,{speed_pp:1}),/invalid_native_gem_stat_preview/);
const nativeSwift=structuredClone(nativeSaved);
nativeSwift.account.craftedGearInstances![0].enhancement.statGemId='gem:stat2_swift:g5';
const swiftNoTree=projectPersistedNativeGemStatsAndRatingV2('owner',nativeSwift,20);
const swiftWithTree=projectPersistedNativeGemStatsAndRatingV2('owner',nativeSwift,20,{hasteBps:2200});
assert.ok(swiftNoTree.stats.haste>swiftNoTree.baseline.haste);
assert.ok(swiftWithTree.stats.haste-swiftWithTree.baseline.haste<=.009000001);
assert.ok(Math.abs((swiftWithTree.stats.evasion-swiftWithTree.baseline.evasion)-(swiftWithTree.stats.haste-swiftWithTree.baseline.haste)*.25)<1e-9);
const nativePotent=structuredClone(nativeSaved);
nativePotent.account.craftedGearInstances![0].enhancement.statGemId='gem:stat2_potent:g5';
const potentRating=projectPersistedNativeGemStatsAndRatingV2('owner',nativePotent,20);
assert.equal(potentRating.stats.attack,potentRating.baseline.attack);
assert.equal(potentRating.stats.tenacity,potentRating.baseline.tenacity);
assert.ok(Math.abs(potentRating.stats.abilityDamage-potentRating.baseline.abilityDamage-.0168)<1e-9);
assert.ok(Math.abs(potentRating.stats.healingPower-potentRating.baseline.healingPower-.0168)<1e-9);

// A new gem may add only its authored lanes; existing over-cap stats never
// fall simply because a native stat argument was supplied.
assert.equal(addCappedNativeGemGainV2(3.2,.04,3),3.2);
assert.equal(addCappedNativeGemGainV2(.98,.03,.99),.99);
assert.equal(addCappedNativeGemGainV2(1.1,0,1),1.1);
assert.equal(addCappedNativeGemGainV2(.3,.02,.5),.32);
const gemLaneChecks=[
 ['stat2_might',['attack','power','offense']],
 ['stat2_vitality',['hp','power','offense']],
 ['stat2_fortitude',['defense','armor','ward','power','offense']],
 ['stat2_ferocity',['critChance','critMultiplier']],
 ['stat2_sharpness',['accuracy','penetration']],
 ['stat2_swift',['haste','evasion']],
 ['stat2_potent',['abilityDamage','healingPower','classHealing']],
] as const;
for(const definition of CLASSES){
 const state=createCharacter(newGame(0),definition.id,'Native stat parity');
 state.character!.level=25;state.character!.xp=legacyCharacterTotalXpAtLevel(25);
 state.character!.equipment=Object.fromEntries(noviceSetFor(definition.id).slots.map(slot=>[slot,noviceItemId(definition.id,slot)]));
 const weapon=state.character!.equipment.weapon!;
 const savedCopy:CraftedGearInstance={...baseInstance,id:'gear:native-parity:'+definition.id,itemId:weapon,ownerCharacterId:state.character!.id,enhancement:{rank:0,failures:0,gemIds:[]}};
 state.character!.equipmentInstanceIds={weapon:savedCopy.id};
 for(const [family,allowed] of gemLaneChecks){
  state.account.craftedGearInstances=[{...savedCopy,enhancement:{...savedCopy.enhancement,statGemId:'gem:'+family+':g5',statGemRollPercent:120}}];
  for(const tree of [undefined,{hasteBps:2200,critDamageBps:200,wardBps:100}]){
   const preview=projectPersistedNativeGemStatsAndRatingV2('owner',state,25,tree);
   for(const key of Object.keys(preview.baseline) as Array<keyof typeof preview.baseline>){
    const before=preview.baseline[key],after=preview.stats[key];
    assert.ok(after>=before-1e-9,definition.id+' '+family+' reduced '+key);
    if(!(allowed as readonly string[]).includes(key))assert.equal(after,before,definition.id+' '+family+' changed unrelated '+key);
   }
   assert.ok(preview.combatPowerDelta>=0);
   assert.equal(preview.rating.rows.reduce((sum,row)=>sum+row.value,0),preview.rating.total);
  }
 }
}
const mixedSaved=structuredClone(nativeSaved);
const mixedLegacyWeapon=mixedSaved.character!.equipment.weapon!;
mixedSaved.character!.gearEnhancements={...mixedSaved.character!.gearEnhancements,[mixedLegacyWeapon]:{rank:0,failures:0,gemIds:[],effectGemId:'gem:effect_mercy:g5',effectGemRollPercent:100}};
const mixedSavedProjection=projectPersistedNativeGemLoadoutV2('owner',mixedSaved,20);
assert.equal(mixedSavedProjection.mixedChannels.copyCount,2);
assert.equal(mixedSavedProjection.mixedChannels.groups.find(g=>g.familyId==='effect_mercy')?.resonance,1);
assert.equal(mixedSavedProjection.mixedChannels.contributions.find(g=>g.familyId==='effect_mercy')?.legacyCopies,1);
assert.equal(mixedSavedProjection.releaseEnabled,false);

// Native co-op candidate maps reviewed channel keys rather than publishing
// an unknown effect2_* trigger. Mixed rank is independent, coefficients once.
const projectedMercy=projectNativeCoopEffectGemsV2(nativeSaved,[]);
assert.equal(projectedMercy.length,2);
assert.equal(projectedMercy.find(g=>g.familyId==='effect_mercy')?.totalValue,.075);
assert.equal(projectedMercy.find(g=>g.familyId==='effect_renewal')?.resonance,1);
const projectedMixed=projectNativeCoopEffectGemsV2(mixedSaved,[{familyId:'effect_mercy',copies:1,resonance:1,totalValue:.08,grades:[5]}]);
assert.equal(projectedMixed.find(g=>g.familyId==='effect_mercy')?.totalValue,.155);
assert.equal(projectedMixed.find(g=>g.familyId==='effect_mercy')?.resonance,1);
assert.throws(()=>projectWornEffectGemCopiesV2(nativeDuplicate),/native_stat_copy_custody_conflict/);
const overCap=[{instanceId:'a',gemId:'gem:effect_mercy:g1',rollPercent:100},{instanceId:'b',gemId:'gem:effect_renewal:g1',rollPercent:100},{instanceId:'c',gemId:'gem:effect_renewal:g1',rollPercent:100},{instanceId:'d',gemId:'gem:effect2_mercy:g1',rollPercent:100}];
assert.doesNotThrow(()=>validateNativeEffectWornCopiesV2(overCap.slice(0,3)));
assert.throws(()=>validateNativeEffectWornCopiesV2(overCap),/mixed_effect_successor_cap/);
const grandfathered=overCap.map(row=>({...row,gemId:row.instanceId==='d'?'gem:effect_mercy:g1':row.gemId}));
assert.doesNotThrow(()=>validateNativeEffectWornCopiesV2(grandfathered));

// Exercise the real snapshot adapter and existing co-op engine with an
// explicitly projected native Predator, not a QA-only damage token.
const nativePredatorState=structuredClone(nativeSaved);
nativePredatorState.account.craftedGearInstances![0].enhancement.effectGemId='gem:effect2_predator:g5';
const nativePredatorEffects=projectNativeCoopEffectGemsV2(nativePredatorState,[]);
assert.equal(nativePredatorEffects.length,2);
const nativePredatorLoadout=deriveOnlineCoopLoadout('owner',nativePredatorState,20);
const nativePredatorActor=combatantFromVerifiedSnapshot({...nativePredatorLoadout.stats,role:deriveNativeTestRole(nativePredatorState),effectGems:nativePredatorEffects},nativePredatorLoadout.abilities);
function deriveNativeTestRole(state:typeof nativePredatorState){const role=CLASSES.find(c=>c.id===state.character!.classId)!.role;return role==='Tank'?'tank' as const:role==='Support'?'support' as const:'damage' as const;}
const nativePredatorDummy={id:'NATIVE_PREDATOR_TARGET',name:'Native gem target',team:'enemies' as const,role:'enemy' as const,level:25,stats:{...nativePredatorActor.stats,maxHp:10000000,attackPower:1,defense:0,evasion:0,accuracy:1},basicAttackMs:999999,basicAttackCoeff:.01,abilities:[],boss:true,tags:['elite']};
const nativePredatorInput={seed:'native-coop-predator',players:[nativePredatorActor],enemies:[nativePredatorDummy],maxDurationMs:15000};
const nativePredatorFight=simulateCombat(nativePredatorInput),noNativePredatorFight=simulateCombat({...nativePredatorInput,players:[{...nativePredatorActor,effectGems:[]}]});
assert.deepEqual(simulateCombat(nativePredatorInput),nativePredatorFight,'Native effect channels replay deterministically through existing co-op engine');
const actorDamage=(result:typeof nativePredatorFight)=>result.events.filter(e=>e.actorId===nativePredatorActor.id&&e.type==='damage').reduce((n,e)=>n+(e.amount??0),0);
assert.ok(actorDamage(nativePredatorFight)>actorDamage(noNativePredatorFight),'Native Predator must increase actual engine damage against an elite boss');

// A real server-loaded Faith selection reaches the damage resolver without increasing flat Defense.
{
 const s=createCharacter(newGame(0),'KNIFE_DANCER','Faith snapshot');
 const xp=totalXpAtLevel(95);
 s.skills=s.skills.map(row=>row.skillId==='faith'?{...row,level:95,xp}:row);
 s.character!.faith={...normalizeFaith(s.character!.faith),xp,selectedBlessingId:'ETERNAL_BASTION',selectedBlessingIds:{combat:'ETERNAL_BASTION'}};
 const reduced=deriveOnlineCoopLoadout('owner',s,1);
 assert.ok(Math.abs((reduced.stats.permanentDamageReduction??0)-.09)<1e-9,'Faith defense reaches server snapshot');
 const actor=combatantFromVerifiedSnapshot({...reduced.stats,role:'damage'},[]);
 assert.ok(Math.abs((actor.permanentDamageReduction??0)-.09)<1e-9,'Mitigation reaches actual combatant');
 s.character!.faith={...normalizeFaith(s.character!.faith),xp,selectedBlessingId:'CELESTIAL_TEMPO',selectedBlessingIds:{combat:'CELESTIAL_TEMPO'}};
 const speedy=deriveOnlineCoopLoadout('owner',s,2);
 assert.equal(speedy.stats.permanentDamageReduction,undefined,'Switching removes old mitigation');
 assert.equal(speedy.stats.defense,reduced.stats.defense,'Mitigation is not hidden Defense');
 assert.ok(speedy.stats.haste>reduced.stats.haste&&speedy.stats.haste<=.5,'Faith Speed enters frozen haste under the cap');
 const target={...actor,id:'faith-mitigation-target',stats:{...actor.stats,maxHp:1e6},abilities:[],basicAttackMs:1e6};
 const enemy={...target,id:'faith-mitigation-enemy',team:'enemies' as const,role:'enemy' as const,permanentDamageReduction:undefined,stats:{...target.stats,attackPower:1000,accuracy:100000,critChance:0},basicAttackMs:1000,basicAttackCoeff:1};
 const incoming=(mitigation:number)=>simulateCombat({seed:'faith-mitigation-parity',players:[{...target,permanentDamageReduction:mitigation}],enemies:[enemy],maxDurationMs:5000}).events.filter(e=>e.type==='damage'&&e.actorId===enemy.id&&e.targetId===target.id).reduce((sum,e)=>sum+(e.amount??0),0);
 const full=incoming(0),reducedDamage=incoming(.09);
 assert.ok(full>0&&Math.abs(reducedDamage/full-.91)<.005,'Actual damage reduction applied once');
}

// Regression: a pre-cutover hunt still uses its original passive policy, but
// a freshly minted dungeon/WB snapshot and profile never inherit that policy.
{
 const now=Date.UTC(2026,11,25);let state=createCharacter(newGame(now),'BASTION','Scope Test');
 state.character!.classSkills=classSkillsFor('BASTION').map(row=>({skillId:row.id,xp:combatTotalXpForLevelV2(60)/2,level:76}));
 state.character!.classPassiveLegacyV3=classPassiveLegacyV3(state.character!);
 state=startCombat(state,'MOSS_RAT',now);delete state.activity!.classPassivePolicyV3;
 // A genuine pre-pacing hunt had neither generation marker. The modern
 // reservation helper includes both, so explicitly reconstruct that save.
 delete state.activity!.characterCombatXpPaceVersion;
 const idle={...state,activity:null},snapshot=JSON.stringify(state);
 assert(effectiveStats(state).defense>soloHuntEffectiveStats(state).defense,'old hunt genuinely uses a lower historical passive');
 assert.deepEqual(effectiveStats(state),effectiveStats(idle),'profile effective stats do not change if another hunt closes');
 assert.deepEqual(combatPowerRating(state),combatPowerRating(idle),'published rating is independent of historical hunt context');
 const activeCoop=deriveOnlineCoopLoadout('scope-owner',state,1),idleCoop=deriveOnlineCoopLoadout('scope-owner',idle,1);
 assert.deepEqual(activeCoop,idleCoop);assert.equal(onlineCoopLoadoutHash(activeCoop),onlineCoopLoadoutHash(idleCoop));
 assert.deepEqual(worldBossFighterFromStateV112('scope-owner',state,1),worldBossFighterFromStateV112('scope-owner',idle,1));
 assert.equal(JSON.stringify(state),snapshot,'new snapshot projection never rewrites an existing hunt');
 const result=claimActivity(state,now+60000),replay=claimActivity(result.state,now+60000);
 // The first external settlement installs the new pace for future time;
 // a same-clock replay must leave it (and all existing checkpoint fields) intact.
 assert.equal(state.activity!.characterCombatXpPaceVersion,undefined);
 assert.equal(result.state.activity!.characterCombatXpPaceVersion,2);
 assert.equal(replay.state.activity!.characterCombatXpPaceVersion,2);
 assert.deepEqual(replay.state.activity,result.state.activity);
 // The historical oracle predates the new explicit marker. Project away only
 // that newly asserted field, not any historical reward, stat or checkpoint.
 const {characterCombatXpPaceVersion:nextPace,...historicalActivity}=result.state.activity!;
 assert.equal(nextPace,2);
 const receipt={stats:soloHuntEffectiveStats(state),reward:result.reward,character:result.state.character,activity:historicalActivity,replay:replay.reward};
 // Captured from bf0123b6, before the scope-only fix. Every old receipt field
 // remains byte-identical, including historical claim and same-clock replay.
 assert.equal(createHash('sha256').update(JSON.stringify(receipt)).digest('hex'),'be64763e0b1cb87117ef9e55bc0ccf9841bb9f950d5571911f6c2d1c55dcbc80');
 console.log('PASS legacy hunt scope: new profile/coop/world-boss projections stable; historical claim and replay byte-identical');
}
