import assert from 'node:assert/strict';
import {previewLegacyTrainingToolEffects,freezeLegacyTrainingToolTerms} from '../equipment-crafting-v2-training-legacy-tools';
import {gatheringToolEffects} from '../../../../../apps/mobile/src/core/gathering-tools';
import type {GameState} from '../../../../../apps/mobile/src/core/types';
const proof={accountId:'a',characterId:'hero',revision:7,walletGold:99,professionXp:{}};
const ids=['COPPER_PICKAXE','ASTER_IRON_PICKAXE','OATHSTONE_PICKAXE','FROSTIRON_PICKAXE'];
const rolls=[
 {rarity:'rare',quality:0,bonus:{stat:'xp',basisPoints:240}},
 {rarity:'mythic',quality:100,bonus:{stat:'speed',basisPoints:790}},
 {rarity:'common',quality:50,bonus:{stat:'xp',basisPoints:560}},
 {rarity:'epic',quality:87,bonus:{stat:'rarity',basisPoints:350}},
].map((r,i)=>({...r,id:'copy-'+i,itemId:ids[i],ownerCharacterId:'hero',sourceReceiptKey:'receipt-'+i,createdAtMs:5}));
const empty=()=>({stacks:[],capacity:12});
const fixture=()=>({account_id:'a',character_id:'hero',revision:7,state:{character:{id:'hero',gold:99,equippedToolIds:{mining:ids[3]},equippedToolIdsByTier:{mining:{1:ids[0],2:ids[1],3:ids[2],4:ids[3]}},equippedToolInstanceIdsByTier:{mining:{1:'copy-0',2:'copy-1',3:'copy-2',4:'copy-3'}}},inventory:empty(),bank:empty(),overflow:empty(),otherCharacters:[],account:{craftedGatheringToolInstances:structuredClone(rolls)}}});
const row=fixture(),before=JSON.stringify(row);
const p=previewLegacyTrainingToolEffects(row,proof,'mining');
assert.deepEqual(p.effects,gatheringToolEffects(row.state as unknown as GameState,'mining'));
assert.equal(p.effects.count,4);
assert.ok(Math.abs(p.effects.skillXpMultiplier-1.083)<1e-12);
assert.ok(Math.abs(p.effects.rarityChanceMultiplier-1.065)<1e-12);
assert.equal(p.requiresRareAuthority,true);
assert.equal(p.authorizesBonus,false);
assert.throws(()=>freezeLegacyTrainingToolTerms(row,proof,'mining',120),/rare_authority_required/);
assert.equal(JSON.stringify(row),before);
const speed=fixture();speed.state.account.craftedGatheringToolInstances[3].bonus={stat:'speed',basisPoints:800};
const f=freezeLegacyTrainingToolTerms(speed,proof,'mining',120);
assert.equal(f.xpBps,830);assert.equal(f.cycleMs,Math.max(1000,Math.round(120000*gatheringToolEffects(speed.state as unknown as GameState,'mining').timeMultiplier)));
const capped=fixture();
for(const copy of capped.state.account.craftedGatheringToolInstances){copy.rarity='mythic';copy.quality=100;copy.bonus={stat:'speed',basisPoints:800};}
const cappedTerms=freezeLegacyTrainingToolTerms(capped,proof,'mining',120);
const raw=1-.22*.95*.94**2*.93, effective=raw-.3*(raw-.3)**2/1.4;
assert.ok(Math.abs(cappedTerms.snapshot.effects.timeMultiplier-(1-effective))<1e-9);
assert.equal(cappedTerms.cycleMs,Math.round(120000*(1-effective)));
const old=fixture();const legacy={...old,state:{...old.state,character:{id:'hero',gold:99,equippedToolIds:{mining:ids[0]}}}};
const l=freezeLegacyTrainingToolTerms(legacy,proof,'mining',120);
assert.equal(l.cycleMs,108000);assert.equal(l.xpBps,0);assert.equal(l.snapshot.tools[0].copyId,null);
const invalid=fixture();invalid.state.account.craftedGatheringToolInstances[0].bonus.basisPoints=241;
assert.throws(()=>previewLegacyTrainingToolEffects(invalid,proof,'mining'),/invalid_roll/);
const foreign=fixture();foreign.state.account.craftedGatheringToolInstances[0].ownerCharacterId='alt';
assert.throws(()=>previewLegacyTrainingToolEffects(foreign,proof,'mining'),/tool_custody/);
const stored=fixture();stored.state.bank.stacks.push({itemId:ids[0],quantity:1,instanceId:'copy-0'} as never);
assert.throws(()=>previewLegacyTrainingToolEffects(stored,proof,'mining'),/tool_custody/);
console.log('PASS: exact legacy tool effect parity, fractional basis points, rare authority gate and custody validation');
