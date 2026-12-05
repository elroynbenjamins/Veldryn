import assert from 'node:assert/strict';
import {planOwnedTrainingReservation,inspectOwnedTrainingTools,TRAINING_OWNED_STOCK_RELEASED} from '../equipment-crafting-v2-training-owned-stock';
import {professionTotalXpForLevelV2} from '../../progression/v2/character-progression';
const recipe='SMELT_EQ2_GLASSBOUND_ALLOY_BAR';
const proof={accountId:'account',characterId:'hero',revision:7,walletGold:1000,professionXp:{smithing:professionTotalXpForLevelV2(34)}};
const row={account_id:'account',character_id:'hero',revision:7,state:{
 character:{id:'hero',gold:1000,equippedToolIds:{mining:'COPPER_PICKAXE'},equippedToolIdsByTier:{mining:{1:'COPPER_PICKAXE'}},equippedToolInstanceIdsByTier:{mining:{1:'tool-copy'}}},
 inventory:{stacks:[{itemId:'SUNSTONE_ORE',quantity:1},{itemId:'EQ2_GLASSBOUND_DUST',quantity:4},{itemId:'SUNSTONE_ORE',quantity:1,instanceId:'physical-copy'}]},
 bank:{gold:999999,stacks:[{itemId:'SUNSTONE_ORE',quantity:5},{itemId:'EQ2_GLASSBOUND_DUST',quantity:3}]},
 overflow:{stacks:[{itemId:'EQ2_GLASSBOUND_DUST',quantity:500}]},activity:null,otherCharacters:[],
 account:{entitlements:{vip:true},craftedGatheringToolInstances:[{id:'tool-copy',itemId:'COPPER_PICKAXE',ownerCharacterId:'hero',rarity:'rare',quality:0,bonus:{stat:'xp',basisPoints:240},sourceReceiptKey:'receipt',createdAtMs:5}]},
}};
const clone=()=>JSON.parse(JSON.stringify(row));
const before=JSON.stringify(row);
assert.equal(TRAINING_OWNED_STOCK_RELEASED,false);
const p=planOwnedTrainingReservation(row,proof,recipe,2);
assert.deepEqual(p.debits,[{itemId:'SUNSTONE_ORE',inventory:1,bank:3},{itemId:'EQ2_GLASSBOUND_DUST',inventory:4,bank:2}]);
assert.equal(p.gold,480);assert.equal(p.authorizesWrite,false);
assert.equal(p.expectedRevision,7);
assert.equal(JSON.stringify(row),before);
for(const [change,error] of [
 [(r:any)=>r.state.bank.stacks=[],/insufficient_material/],
 [(r:any)=>r.state.character.gold=0,/wallet_drift/],
 [(r:any)=>r.state.activity={kind:'processing'},/legacy_activity_not_drained/],
 [(r:any)=>r.state.inventory.stacks[0].quantity=-1,/invalid_stack/],
 [(r:any)=>r.state.bank.stacks[0].quantity=Number.MAX_SAFE_INTEGER+1,/invalid_stack/],
 [(r:any)=>r.revision++,/scope/],
 [(r:any)=>r.state.character.id='other',/scope/],
] as const){const r=clone();change(r);assert.throws(()=>planOwnedTrainingReservation(r,proof,recipe,2),error);}
assert.throws(()=>planOwnedTrainingReservation(row,{...proof,walletGold:999},recipe,2),/wallet_drift/);
assert.throws(()=>planOwnedTrainingReservation(row,{...proof,professionXp:{smithing:0}},recipe,2),/profession_level/);
assert.throws(()=>planOwnedTrainingReservation(row,proof,'not-recipe',1),/unknown_recipe/);
assert.throws(()=>planOwnedTrainingReservation(row,proof,recipe,0),/duration/);
const low=clone();low.state.character.gold=200;assert.throws(()=>planOwnedTrainingReservation(low,{...proof,walletGold:200},recipe,1),/insufficient_gold/);
const tools=inspectOwnedTrainingTools(row,proof);
assert.equal(tools.authorizesBonus,false);assert.equal(tools.conversionRequired,true);
assert.deepEqual(tools.tools[0].sourceRoll,row.state.account.craftedGatheringToolInstances[0]);
assert.equal(tools.tools[0].copyId,'tool-copy');
const changes=[
 (r:any)=>r.state.character.savedToolInstanceIdsByTier={mining:{1:'tool-copy'}},
 (r:any)=>{r.state.character.equippedToolIdsByTier={mining:{2:'COPPER_PICKAXE'}};r.state.character.equippedToolInstanceIdsByTier={};},
 (r:any)=>r.state.account.craftedGatheringToolInstances[0].ownerCharacterId='foreign',
 (r:any)=>r.state.account.craftedGatheringToolInstances[0].itemId='different',
 (r:any)=>r.state.account.craftedGatheringToolInstances.push(r.state.account.craftedGatheringToolInstances[0]),
 (r:any)=>r.state.bank.stacks.push({itemId:'COPPER_PICKAXE',quantity:1,instanceId:'tool-copy'}),
 (r:any)=>r.state.character.equippedToolInstanceIdsByTier.mining[2]='tool-copy',
 (r:any)=>r.state.otherCharacters.push({character:{equippedToolInstanceIdsByTier:{mining:{1:'tool-copy'}}},inventory:{stacks:[]},overflow:{stacks:[]}}),
 (r:any)=>r.state.character.equippedToolIdsByTier={mining:{}},
 (r:any)=>r.state.account.craftedGatheringToolInstances=[],
];
for(const change of changes){const r=clone();change(r);assert.throws(()=>inspectOwnedTrainingTools(r,proof),/tool_/);}
const legacy=clone();legacy.state.character.equippedToolInstanceIdsByTier={};
assert.equal(inspectOwnedTrainingTools(legacy,proof).tools[0].sourceRoll,null);
assert.equal(JSON.stringify(row),before);
console.log('PASS: persisted stock/wallet reservation projection, exact tool custody and legacy evidence; no live writes or bonus grants');

const oldSingle=clone();delete oldSingle.state.character.equippedToolIdsByTier;oldSingle.state.character.equippedToolInstanceIdsByTier={};
assert.equal(inspectOwnedTrainingTools(oldSingle,proof).tools[0].itemId,'COPPER_PICKAXE');
assert.equal(inspectOwnedTrainingTools(oldSingle,proof).tools[0].copyId,null);
