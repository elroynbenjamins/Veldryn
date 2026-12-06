import {V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {characterTotalXpAtLevel} from '../src/core/progression';
import {marketAcquisitionRequirementV16} from '../src/core/market-acquisition-policy-v16';
import {planMarketEquipmentClaimV16,marketClaimRosterV16,
 MARKET_EQUIPMENT_CLAIM_DESTINATIONS_V16,
 type MarketClaimRosterCharacterV16,
} from '../src/core/market-equipment-claim-targets-v16';

const check=(value:unknown,message:string)=>{if(!value)throw new Error(message);};
const recipe=(tier:string)=>{
 const row=V33_EQUIPMENT_RECIPES.find(entry=>entry.v33EquipmentTier===tier);
 if(!row)throw new Error('Expected a '+tier+' recipe');
 return row;
};
const at=(level:number)=>characterTotalXpAtLevel(level);
const t1=recipe('T1').output.itemId;
const rareRequirement=marketAcquisitionRequirementV16({itemId:t1,rarity:'rare'});
const commonRequirement=marketAcquisitionRequirementV16({itemId:t1,rarity:'common'});
check(rareRequirement.requiredCharacterLevel!==null,'The T1 policy must resolve for a known rarity');
const rareLevel=rareRequirement.requiredCharacterLevel!;
const commonLevel=commonRequirement.requiredCharacterLevel!;
check(rareLevel>commonLevel,'A rare roll must cost more than a common one, or this test proves nothing');

// --- The level comes from TOTAL XP, exactly like the server gate ------------
// A character sitting one XP below the threshold must not be offered as
// eligible, because market_character_level_from_xp_v16 will not round up.
const roster:MarketClaimRosterCharacterV16[]=[
 {id:'main',name:'Main',classId:'BASTION',totalXp:at(rareLevel)},
 {id:'short',name:'Short',classId:'BASTION',totalXp:at(rareLevel)-1},
 {id:'high',name:'High',classId:'BASTION',totalXp:at(rareLevel+20)},
];
const plan=planMarketEquipmentClaimV16({itemId:t1,roster,rarity:'rare'});
check(plan.requirementKnown,'A supplied rarity must give an exact requirement');
const byId=new Map(plan.targets.map(target=>[target.characterId,target]));
check(byId.get('main')!.expectation==='eligible','Exactly at the requirement must be eligible');
check(byId.get('short')!.expectation==='needs_level','One XP short must not be eligible');
check(byId.get('short')!.shortfall===1,'A one-level shortfall must be reported');
check(byId.get('high')!.expectation==='eligible','Above the requirement must be eligible');
check(plan.eligibleCount===2,'Only the two qualifying characters may count');
// Highest level, not the active character, maximises the chance the server
// accepts when the exact roll is unknown.
check(plan.recommendedCharacterId==='high','The highest eligible character must be recommended');
check(!plan.noneExpectedEligible,'Eligible characters exist here');

// --- Every target stays attemptable; a claim is never withheld --------------
check(plan.targets.every(target=>target.attemptable===true),
 'No predicted refusal may withhold the claim control for an item already owned');

// --- No roster character qualifies: still attemptable, clearly flagged ------
const stuck=planMarketEquipmentClaimV16({itemId:t1,rarity:'rare',
 roster:[{id:'low',name:'Low',classId:'BASTION',totalXp:0}]});
check(stuck.noneExpectedEligible,'A roster below the requirement must report none expected');
check(stuck.recommendedCharacterId===null,'Nothing may be recommended when nothing qualifies');
check(stuck.targets[0].attemptable===true,'The delivery must stay claimable; the server refuses safely');
check(stuck.targets[0].shortfall===rareLevel-1,'The shortfall must be measured from level 1');

// --- Unknown rarity reports the rarity-independent minimum, not a guess -----
const unknown=planMarketEquipmentClaimV16({itemId:t1,roster});
check(!unknown.requirementKnown,'Without a rarity the requirement is not known');
check(unknown.targets[0].requiredLevel===commonLevel,
 'The minimum must be the zero-premium floor, so no workable character is hidden');
check(unknown.targets.every(target=>target.requiredLevelIsMinimum),
 'A minimum must be labelled as one, never shown as the exact requirement');
// The minimum must never exceed the exact requirement for any roll, or the UI
// would discourage a claim the server would have accepted.
for(const rarity of ['common','uncommon','rare','epic','legendary','mythic'] as const){
 const exact=marketAcquisitionRequirementV16({itemId:t1,rarity}).requiredCharacterLevel;
 check(exact!==null&&commonLevel<=exact,
  'The reported minimum must not exceed the real requirement for '+rarity);
}

// --- An unknown item fails closed on the requirement, not on attemptability -
const bogus=planMarketEquipmentClaimV16({itemId:'NOT_A_REAL_ITEM',roster});
check(bogus.targets.every(target=>target.requiredLevel===null),'An unknown item has no requirement');
check(bogus.targets.every(target=>target.expectation==='requirement_unknown'),
 'An unresolvable policy must say so rather than claim eligibility');
check(bogus.noneExpectedEligible,'An unresolvable policy may never report an eligible target');
check(bogus.targets.every(target=>target.attemptable===true),
 'Even an unresolvable policy leaves the server as the authority');

// --- Roster reading is shape-tolerant and keeps the active character first --
const read=marketClaimRosterV16({
 character:{id:'active',name:'Active',classId:'BASTION',xp:at(10)},
 otherCharacters:[{character:{id:'alt',name:'Alt',classId:'EMBER',xp:at(3)}},
  {character:{id:'active',name:'Duplicate',xp:at(99)}},
  {character:{id:'',name:'Nameless',xp:5}},
  {character:{id:'noxp'}}],
});
check(read.length===3,'A duplicate id and an id-less entry must be dropped');
check(read[0].id==='active','The active character must be listed first');
check(read[2].totalXp===0,'A missing xp field must read as zero, never as undefined');
check(read[2].name==='noxp','A missing name must fall back to the id rather than render blank');
check(marketClaimRosterV16({character:null}).length===0,'No character means no claim target');

// --- Bank is not an escape hatch -------------------------------------------
// market_claim_equipment_purchase_v9 asserts the level before it branches on
// destination, so every destination binds to the chosen character.
check(MARKET_EQUIPMENT_CLAIM_DESTINATIONS_V16.length===3
 &&MARKET_EQUIPMENT_CLAIM_DESTINATIONS_V16.includes('bank'),
 'All three server destinations must be offered, none of them gate-free');

console.log(JSON.stringify({rareLevel,commonLevel,
 eligible:plan.eligibleCount,recommended:plan.recommendedCharacterId,
 minimumWhenRarityUnknown:unknown.targets[0].requiredLevel}));
console.log('PASS: V16 equipment claim targets mirror the server level gate, never withhold a claim and never hide a workable character');
