import assert from 'node:assert/strict';
import {V33_EQUIPMENT_RECIPES} from '../../../apps/mobile/src/content/equipment-recipes-v33';
import {itemDef} from '../../../apps/mobile/src/content/items';
import {MAX_RELEASED_EQUIPMENT_TIER} from '../../../apps/mobile/src/content/equipment-release';
import type {ItemRarity} from '../../../apps/mobile/src/core/item-rarity';
import {
 MARKET_ACQUISITION_POLICY_RELEASED_V16,
 marketAcquisitionPolicyAuditV16,marketAcquisitionRequirementV16,
 marketApprovedEquipmentTiersV16,marketRarityLevelPremiumV16,marketTierFloorPolicyV16,
 deriveMarketSourceEvidenceV16,previewMarketPurchaseEligibilityV16,MARKET_RESOURCE_SOURCE_POLICY_V16,
 type MarketTierIdV16,
} from '../market-acquisition-policy-v16';

assert.equal(MARKET_ACQUISITION_POLICY_RELEASED_V16,false);

// --- Approved policy tables -------------------------------------------------
assert.deepEqual(marketApprovedEquipmentTiersV16(),['T1','T2','T3','T4']);
assert.deepEqual([6,18,30,52],(['T1','T2','T3','T4'] as MarketTierIdV16[])
 .map(tier=>marketTierFloorPolicyV16(tier)!.marketPurchaseFloor));
for(const tier of ['T5','T6','T7','T8','T9'] as MarketTierIdV16[]){
 const policy=marketTierFloorPolicyV16(tier)!;
 assert.equal(policy.ownerApproved,false,tier+' must not be owner approved');
 assert.equal(policy.reviewStatus,'provisional_unapproved');
}
assert.equal(marketTierFloorPolicyV16('T10'),undefined);
const premiums:Array<[ItemRarity,number]>=[['common',0],['uncommon',0],['rare',2],['epic',4],['legendary',6],['mythic',8]];
for(const [rarity,expected] of premiums)assert.equal(marketRarityLevelPremiumV16(rarity),expected);

const audit=marketAcquisitionPolicyAuditV16();
assert.equal(audit.released,false);
assert.equal(audit.tierLadderMonotonic,true,'Approved market tier floors must never regress');
assert(audit.equipmentItemCount>0);
assert.equal(audit.policyCompleteEquipmentCount+audit.failClosedEquipmentCount,audit.equipmentItemCount);
assert(audit.failClosedEquipmentCount>0,'Unapproved and unreleased tiers must fail closed');

// --- Equipment requirement formula -----------------------------------------
// max(exact item requiredLevel, approved market tier floor) + rarity premium.
function sample(tier:MarketTierIdV16){
 const recipe=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier===tier);
 assert(recipe,'Expected a '+tier+' recipe');
 return recipe.output.itemId;
}
for(const tier of ['T1','T2','T3','T4'] as MarketTierIdV16[]){
 const itemId=sample(tier);
 const floor=marketTierFloorPolicyV16(tier)!.marketPurchaseFloor!;
 const itemLevel=itemDef(itemId).requiredLevel??0;
 for(const [rarity,premium] of premiums){
  const requirement=marketAcquisitionRequirementV16({itemId,rarity});
  assert.equal(requirement.assetKind,'equipment');
  assert.equal(requirement.tier,tier);
  assert.equal(requirement.approved,false);
  assert.equal(requirement.canBuyNow,false);
  assert.equal(requirement.modelVersion,16);
  assert.equal(requirement.reviewStatus,'owner_approved');
  assert.equal(requirement.policyComplete,true);
  assert.deepEqual(requirement.blockers,['market_not_released']);
  assert.equal(requirement.requiredCharacterLevel,Math.max(itemLevel,floor)+premium,
   tier+' '+rarity+' requirement must use the approved formula');
  assert(requirement.requiredCharacterLevel!>=floor,'A requirement may never drop below its tier floor');
 }
}
// Documented worked examples at the tier floors.
const expectedExamples:Array<[MarketTierIdV16,ItemRarity,number]>=[
 ['T1','common',6],['T2','rare',20],['T3','epic',34],['T4','legendary',58],['T4','mythic',60],
];
for(const [tier,rarity,expected] of expectedExamples){
 const floor=marketTierFloorPolicyV16(tier)!.marketPurchaseFloor!;
 assert.equal(floor+marketRarityLevelPremiumV16(rarity)!,expected,
  tier+' '+rarity+' floor example must stay at '+expected);
}

// A missing or unknown instance rarity must never fall back to Common.
const t1=sample('T1');
const noRarity=marketAcquisitionRequirementV16({itemId:t1});
assert.equal(noRarity.requiredCharacterLevel,null);
assert(noRarity.blockers.includes('instance_rarity_required'));
const badRarity=marketAcquisitionRequirementV16({itemId:t1,rarity:'ultra' as ItemRarity});
assert.equal(badRarity.requiredCharacterLevel,null);
assert(badRarity.blockers.includes('rarity_unknown'));

// Class conflict is a separate, non-permissive state.
const classed=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T1'&&row.classId==='IRONWARDEN');
assert(classed);
const wrongClass=marketAcquisitionRequirementV16({itemId:classed.output.itemId,rarity:'common',classId:'HEXWEAVER'});
assert(wrongClass.blockers.includes('class_restricted'));
assert.equal(wrongClass.requiredCharacterLevel,null);
assert.equal(
 marketAcquisitionRequirementV16({itemId:classed.output.itemId,rarity:'common',classId:'IRONWARDEN'}).requiredCharacterLevel,
 Math.max(itemDef(classed.output.itemId).requiredLevel??0,marketTierFloorPolicyV16('T1')!.marketPurchaseFloor!),
 'The matching class keeps the ordinary approved requirement');

// T5 is released content but has no approved market floor: it must fail closed
// and must never be purchasable at its old level-40 equipment floor.
const t5=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T5');
if(t5){
 const requirement=marketAcquisitionRequirementV16({itemId:t5.output.itemId,rarity:'common'});
 assert.equal(requirement.requiredCharacterLevel,null,'T5 market acquisition must fail closed');
 assert.equal(requirement.marketTierFloor,null);
 assert(requirement.blockers.includes('market_tier_floor_not_approved'));
 const eligible=previewMarketPurchaseEligibilityV16({itemId:t5.output.itemId,rarity:'common',buyerCharacterLevel:100});
 assert.equal(eligible.meetsRequirement,false);
 assert(eligible.blockers.includes('market_level_required'));
}
// Unreleased tiers stay blocked even for a max-level character.
const unreleased=V33_EQUIPMENT_RECIPES.find(row=>Number(row.v33EquipmentTier.slice(1))>MAX_RELEASED_EQUIPMENT_TIER);
if(unreleased){
 const requirement=marketAcquisitionRequirementV16({itemId:unreleased.output.itemId,rarity:'mythic'});
 assert.equal(requirement.requiredCharacterLevel,null);
 assert(requirement.blockers.includes('equipment_tier_unreleased'));
 assert(requirement.blockers.includes('market_tier_floor_not_approved'));
}

// --- Eligibility preview ----------------------------------------------------
for(const tier of ['T1','T2','T3','T4'] as MarketTierIdV16[]){
 const itemId=sample(tier);
 const required=marketAcquisitionRequirementV16({itemId,rarity:'common'}).requiredCharacterLevel!;
 const below=previewMarketPurchaseEligibilityV16({itemId,rarity:'common',buyerCharacterLevel:required-1});
 const at=previewMarketPurchaseEligibilityV16({itemId,rarity:'common',buyerCharacterLevel:required});
 assert.equal(below.meetsRequirement,false,tier+' must block one level below the requirement');
 assert.equal(below.shortfall,1);
 assert(below.blockers.includes('market_level_required'));
 assert.equal(at.meetsRequirement,true,tier+' must be eligible at the requirement');
 assert.equal(at.shortfall,0);
 assert.equal(at.canBuyNow,false,'Eligibility is never a permission to buy');
 assert.deepEqual(at.blockers,['market_not_released']);
}
// Forged, non-integer and out-of-range buyer levels fail closed.
for(const forged of [0,-5,1.5,Number.NaN,Number.POSITIVE_INFINITY,1e9]){
 const result=previewMarketPurchaseEligibilityV16({itemId:t1,rarity:'common',buyerCharacterLevel:forged});
 assert.equal(result.meetsRequirement,false,'Buyer level '+String(forged)+' must fail closed');
 assert.equal(result.buyerCharacterLevel,null);
 assert.equal(result.shortfall,null);
}

// --- Stack source policy (owner approved 2026-12-05) ------------------------
assert.equal(MARKET_RESOURCE_SOURCE_POLICY_V16.ownerApproved,true);
assert.equal(MARKET_RESOURCE_SOURCE_POLICY_V16.basis,'released_source_zone_gate');
const stackCases=['COPPER_ORE','DUNEWOOD','SUNSTONE_ORE','FROSTIRON','COPPER_INGOT'];
for(const itemId of stackCases){
 const evidence=deriveMarketSourceEvidenceV16(itemId);
 assert.equal(evidence.itemId,itemId);
 assert.equal(evidence.reviewStatus,'derived_from_authored_sources');
 assert(evidence.sources.length>0,itemId+' should have at least one authored source');
 assert(evidence.sources.every(row=>Number.isSafeInteger(row.characterLevel)&&row.characterLevel>=1));
 const requirement=marketAcquisitionRequirementV16({itemId});
 assert.equal(requirement.assetKind,'resource');
 assert.equal(requirement.canBuyNow,false);
 assert.equal(requirement.approved,false);
 assert.equal(requirement.requiredCharacterLevel,evidence.derivedCharacterLevel,
  itemId+' must use its cheapest released source gate');
 assert.equal(requirement.reviewStatus,'owner_approved');
 assert.deepEqual(requirement.blockers,['market_not_released']);
 assert.equal(requirement.rarityPremium,0,'Stack rarity must never add market levels');
 assert.equal(requirement.marketTierFloor,null,'Stacks do not use the equipment tier ladder');
<<<<<<< HEAD
 // A persisted rarity on a stack SKU must not move the requirement.
 for(const rarity of ['rare','mythic'] as ItemRarity[])
  assert.equal(marketAcquisitionRequirementV16({itemId,rarity}).requiredCharacterLevel,
   requirement.requiredCharacterLevel,itemId+' '+rarity+' must not be re-gated by rarity');
=======
 // An instance rarity on a stack SKU is a confused caller, not a re-gating:
 // it must fail closed, exactly as private.market_acquisition_requirement_v16 does.
 for(const rarity of ['rare','mythic'] as ItemRarity[]){
  const claimed=marketAcquisitionRequirementV16({itemId,rarity});
  assert.equal(claimed.requiredCharacterLevel,null,
   itemId+' '+rarity+' must fail closed rather than be re-gated by rarity');
  assert(claimed.blockers.includes('stack_rarity_claim_invalid'),
   itemId+' '+rarity+' must report the invalid stack rarity claim');
 }
>>>>>>> claude/player-market-v16
}
// The approved gates are the live rebased zone gates, not the pre-rebase ladder.
assert.equal(marketAcquisitionRequirementV16({itemId:'COPPER_ORE'}).requiredCharacterLevel,1);
assert.equal(marketAcquisitionRequirementV16({itemId:'DUNEWOOD'}).requiredCharacterLevel,26);
assert.equal(marketAcquisitionRequirementV16({itemId:'SUNSTONE_ORE'}).requiredCharacterLevel,26);
assert.equal(marketAcquisitionRequirementV16({itemId:'FROSTIRON'}).requiredCharacterLevel,51);
// A material shared by a T4 recipe keeps its own T3 Sunscar source gate.
assert(marketAcquisitionRequirementV16({itemId:'DUNEWOOD'}).requiredCharacterLevel!
 <marketAcquisitionRequirementV16({itemId:'FROSTIRON'}).requiredCharacterLevel!);
// Buying a resource is level-gated by its source; one level below stays blocked.
for(const itemId of stackCases){
 const required=marketAcquisitionRequirementV16({itemId}).requiredCharacterLevel!;
 if(required>1)assert.equal(previewMarketPurchaseEligibilityV16({itemId,buyerCharacterLevel:required-1}).meetsRequirement,false);
 assert.equal(previewMarketPurchaseEligibilityV16({itemId,buyerCharacterLevel:required}).meetsRequirement,true);
}
// Every V10 draft corridor resolves a gate or fails closed, never a silent 1.
assert.equal(audit.policyCompleteResourceCount+audit.failClosedResourceCount,audit.draftResourceCount);
assert(audit.draftResourceCount>=35);
for(const row of audit.resourceGates){
 if(row.requiredCharacterLevel===null)assert.equal(row.releasedSourceCount,0,
  row.itemId+' failed closed, so it must have no released source');
 else assert(row.releasedSourceCount>0&&row.requiredCharacterLevel>=1);
}

// An unknown or restricted item never produces a requirement.
for(const itemId of ['NOT_A_REAL_ITEM','']){
 const requirement=marketAcquisitionRequirementV16({itemId});
 assert.equal(requirement.requiredCharacterLevel,null);
 assert(requirement.blockers.includes('item_unknown')||requirement.blockers.includes('item_not_market_candidate'));
}

console.log(JSON.stringify({
 approvedEquipmentTiers:audit.approvedEquipmentTiers,
 approvedTierFloors:audit.approvedTierFloors,
 equipmentItemCount:audit.equipmentItemCount,
 policyCompleteEquipmentCount:audit.policyCompleteEquipmentCount,
 failClosedEquipmentCount:audit.failClosedEquipmentCount,
 approvedResourceGates:audit.resourceGates,
 derivedStackGates:stackCases.map(itemId=>({itemId,
  derivedCharacterLevel:deriveMarketSourceEvidenceV16(itemId).derivedCharacterLevel,
  sources:deriveMarketSourceEvidenceV16(itemId).sources.length})),
},null,1));
console.log('market acquisition policy v16: PASS (hidden, fail-closed, no activation)');
