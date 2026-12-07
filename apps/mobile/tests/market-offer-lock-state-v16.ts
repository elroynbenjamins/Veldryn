import {PLAYER_MARKET_RELEASED} from '../src/core/release-flags';
import {MAX_RELEASED_EQUIPMENT_TIER} from '../src/content/equipment-release';
import {V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {itemDef} from '../src/content/items';
import {marketAcquisitionRequirementV16,marketTierFloorPolicyV16,
 marketRarityLevelPremiumV16,
} from '../src/core/market-acquisition-policy-v16';
import {marketOfferLockV16,marketOfferLockToneV16,marketCanBuyNowOffersV16,
 marketOfferLockSummaryV16,
} from '../src/core/market-offer-lock-state-v16';
import type {ItemRarity} from '../src/core/item-rarity';

const check=(value:unknown,message:string)=>{if(!value)throw new Error(message);};
const sample=(tier:string)=>{
 const recipe=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier===tier);
 if(!recipe)throw new Error('Expected a '+tier+' recipe');
 return recipe;
};

// While the Market is unreleased every offer must resolve to market_closed, so
// no screen can present a buyable listing before the transport is audited.
check(!PLAYER_MARKET_RELEASED,'This test assumes the Market is still unreleased');
const t1=sample('T1');
const closed=marketOfferLockV16({itemId:t1.output.itemId,rarity:'common',buyerCharacterLevel:99});
check(closed.state==='market_closed','An unreleased Market must mask every per-item state');
check(closed.purchaseDisabled===true,'Purchase must always be disabled');
check(marketOfferLockToneV16(closed)==='blocked','market_closed must never read as ready');

// The underlying requirement is still exposed, so the UI shows real numbers
// without recomputing them.
const floor=marketTierFloorPolicyV16('T1')!.marketPurchaseFloor!;
const itemLevel=itemDef(t1.output.itemId).requiredLevel??0;
check(closed.requiredCharacterLevel===Math.max(itemLevel,floor),
 'The lock must carry the policy requirement, not a UI-invented level');
check(closed.buyerCharacterLevel===99,'The lock must echo the authoritative buyer level');
check(closed.shortfall===0,'A level-99 buyer has no shortfall for a T1 Common piece');

// Forged buyer levels fail closed through the lock too.
for(const forged of [0,-1,1.5,Number.NaN]){
 const lock=marketOfferLockV16({itemId:t1.output.itemId,rarity:'common',buyerCharacterLevel:forged});
 check(lock.buyerCharacterLevel===null,'Buyer level '+String(forged)+' must not be accepted');
 check(lock.shortfall===null,'A rejected buyer level must not report a shortfall');
}

// Items with no approved policy keep their own distinct, non-level state.
const t5=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T5');
if(t5){
 const lock=marketOfferLockV16({itemId:t5.output.itemId,rarity:'common',buyerCharacterLevel:99});
 check(lock.requiredCharacterLevel===null,'T5 must stay fail-closed');
 check(lock.blockers.includes('market_tier_floor_not_approved'),
  'T5 must report the unapproved tier floor');
}
const unreleased=V33_EQUIPMENT_RECIPES.find(row=>
 Number(row.v33EquipmentTier.slice(1))>MAX_RELEASED_EQUIPMENT_TIER);
if(unreleased){
 const lock=marketOfferLockV16({itemId:unreleased.output.itemId,rarity:'mythic',buyerCharacterLevel:99});
 check(lock.blockers.includes('equipment_tier_unreleased'),
  'Unreleased tiers must be reported as unreleased, not as a level requirement');
 check(lock.requiredCharacterLevel===null,'An unreleased tier must never carry a requirement');
}
const notTradable=marketOfferLockV16({itemId:'TRAVEL_RATION',buyerCharacterLevel:99});
check(notTradable.blockers.includes('item_not_market_candidate'),
 'Food must be reported as outside the market catalog');
check(notTradable.requiredCharacterLevel===null,'A non-candidate must carry no requirement');
const unknown=marketOfferLockV16({itemId:'NOT_A_REAL_ITEM',buyerCharacterLevel:99});
check(unknown.blockers.includes('item_unknown'),'Unknown items must be reported as unknown');

// Class conflict stays a separate state from a level requirement.
const classed=V33_EQUIPMENT_RECIPES.find(row=>
 row.v33EquipmentTier==='T1'&&row.classId==='IRONWARDEN')!;
const conflict=marketOfferLockV16({itemId:classed.output.itemId,rarity:'common',
 classId:'HEXWEAVER',buyerCharacterLevel:99});
check(conflict.blockers.includes('class_restricted'),'A class conflict must be reported');
check(conflict.requiredCharacterLevel===null,
 'A class conflict must not advertise an achievable level');

// Stacks use their source gate, and rarity never moves it.
const copper=marketOfferLockV16({itemId:'COPPER_ORE',buyerCharacterLevel:1});
check(copper.requiredCharacterLevel===1,'Copper Ore must stay reachable at level 1');
check(copper.shortfall===0,'A level-1 buyer meets the Copper Ore gate');
const frostiron=marketOfferLockV16({itemId:'FROSTIRON',buyerCharacterLevel:30});
check(frostiron.requiredCharacterLevel===51,'Frostiron must use its Frostmarch source gate');
check(frostiron.shortfall===21,'The shortfall must be the exact level difference');
check(marketOfferLockV16({itemId:'FROSTIRON',rarity:'mythic',buyerCharacterLevel:30})
 .requiredCharacterLevel===null,
 'A rarity claim on a stack must fail closed rather than re-gate it');

// The badge copy must name the real level, and only for requires_level.
const requirement=marketAcquisitionRequirementV16({itemId:t1.output.itemId,rarity:'mythic'});
check(requirement.requiredCharacterLevel===floor+marketRarityLevelPremiumV16('mythic')!
 ||requirement.requiredCharacterLevel===Math.max(itemLevel,floor)+8,
 'T1 Mythic must carry the approved premium');

// `Can Buy Now` must never be wider than the policy allows.
const offers:Array<{itemId:string;rarity?:ItemRarity}>=[
 {itemId:'COPPER_ORE'},{itemId:'FROSTIRON'},{itemId:'BLACKGLASS_ORE'},
 {itemId:'TRAVEL_RATION'},{itemId:'NOT_A_REAL_ITEM'},
 {itemId:t1.output.itemId,rarity:'common'},
 ...(t5?[{itemId:t5.output.itemId,rarity:'common' as ItemRarity}]:[]),
];
const atLevel1=marketCanBuyNowOffersV16(offers,1).map(row=>row.itemId);
check(atLevel1.includes('COPPER_ORE'),'Copper Ore must be buyable at level 1');
check(!atLevel1.includes('FROSTIRON'),'Frostiron must not be buyable at level 1');
check(!atLevel1.includes('BLACKGLASS_ORE'),'An unreleased-source SKU is never buyable');
check(!atLevel1.includes('TRAVEL_RATION')&&!atLevel1.includes('NOT_A_REAL_ITEM'),
 'Non-candidates must never pass the filter');
if(t5)check(!atLevel1.includes(t5.output.itemId),'An unapproved tier must never pass the filter');
const atLevel60=marketCanBuyNowOffersV16(offers,60).map(row=>row.itemId);
check(atLevel60.includes('FROSTIRON')&&atLevel60.includes('COPPER_ORE'),
 'A level-60 buyer meets both released source gates');
check(atLevel60.length>=atLevel1.length,'A higher level can never reduce what is buyable');
check(marketCanBuyNowOffersV16(offers,1.5).length===0,
 'A forged buyer level must empty the filter, not widen it');

const summary=marketOfferLockSummaryV16(offers,60);
check(summary.total===offers.length,'The summary must count every offer');
check(summary.purchaseDisabled===true,'The summary must not imply purchasing is open');
check(summary.canBuyNow===atLevel60.length,'The summary must agree with the filter');
check(Object.values(summary.counts).reduce((a,b)=>a+b,0)===offers.length,
 'Every offer must land in exactly one state');
check(summary.counts.market_closed===offers.length,
 'While the Market is closed every offer reports market_closed');

console.log(JSON.stringify({
 states:summary.counts,canBuyNowAtLevel1:atLevel1.length,
 canBuyNowAtLevel60:atLevel60.length,
 sampleRequirements:{t1Common:closed.requiredCharacterLevel,
  t1Mythic:requirement.requiredCharacterLevel,
  copperOre:copper.requiredCharacterLevel,frostiron:frostiron.requiredCharacterLevel},
},null,1));
console.log('PASS: V16 locked-offer states read the shared policy, stay purchase-disabled and never widen Can Buy Now');
