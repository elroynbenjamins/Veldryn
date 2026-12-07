import assert from 'node:assert/strict';
import {newGame,createCharacter,startGathering,beginProcessingBatch,beginAlchemyBatch,previewActivityReward,claimActivity} from '../../../apps/mobile/src/core/game';
import {frostfallRedeemFactor,validateFrostfallRedeemWindow,winterHearthGatheringTimeline} from '../../../apps/mobile/src/core/winter-hearth-bonus-windows';
const start=Date.parse('2026-12-03T12:00:00Z'),end=start+72*3600000,window={startsAt:new Date(start).toISOString(),endsAt:new Date(end).toISOString()};
assert.deepEqual(validateFrostfallRedeemWindow(window),window);
assert.equal(frostfallRedeemFactor(window,start-1),1);assert.equal(frostfallRedeemFactor(window,start),1.1);assert.equal(frostfallRedeemFactor(window,end),1);
const pace=(at:number,elapsedSeconds:number)=>winterHearthGatheringTimeline({startsAtMs:at,elapsedSeconds,progressFraction:0,cycleSeconds:10},[],window).encounters.length;
assert.equal(pace(start,100),11);assert.equal(pace(start,99.999),10,'No early award before exact cutoff');
const part1=winterHearthGatheringTimeline({startsAtMs:start,elapsedSeconds:45,progressFraction:0,cycleSeconds:10},[],window);
const part2=winterHearthGatheringTimeline({startsAtMs:start+45000,elapsedSeconds:55,progressFraction:part1.nextProgressFraction,cycleSeconds:10},[],window);
assert.equal(part1.encounters.length+part2.encounters.length,11,'Split claims preserve fractional completion progress');assert.equal(pace(start-100000,200),21);assert.equal(pace(end-100000,200),21);assert.equal(pace(end,100),10);
const base=startGathering(createCharacter(newGame(start),'IRONWARDEN','PromoGather'),'GREENWOOD_TREE',start),boosted={...base,frostfallRedeemWindow:window},at=start+1800000;
const plain=previewActivityReward(base,at),promo=previewActivityReward(boosted,at);assert.ok(promo.kills>plain.kills&&promo.xp>plain.xp);
const result=claimActivity(boosted,at);assert.equal(result.reward.xp,promo.xp);assert.equal(claimActivity(result.state,at).reward.xp,0);
console.log('PASS v77 Frostfall window, gathering speed, skill XP and replay');

import {dailySupplyCraftCompletionClock} from '../../../apps/mobile/src/core/daily-supplies';
import {alchemyRecipeDef} from '../../../apps/mobile/src/content/alchemy';
import {startFaithPractice} from '../../../apps/mobile/src/core/faith';
import {FAITH_TIERS,HOLY_WATER_ID} from '../../../apps/mobile/src/content/faith';
import {V33_EQUIPMENT_RECIPES} from '../../../apps/mobile/src/content/equipment-recipes-v33';
import {startEquipmentCraft,equipmentCraftingQueue,claimForgeJob} from '../../../apps/mobile/src/core/equipment-crafting-queue';
import {totalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import type {GameState} from '../../../apps/mobile/src/core/types';

const t=end-30000,fresh=createCharacter(newGame(t),'IRONWARDEN','PromoCraft');
const materials:GameState={...fresh,frostfallRedeemWindow:window,character:{...fresh.character!,gold:100000},inventory:{...fresh.inventory,stacks:[{itemId:'COPPER_ORE',quantity:1000},{itemId:'GREENWOOD_LOG',quantity:500},{itemId:HOLY_WATER_ID,quantity:100}]}};
const batch=beginProcessingBatch(materials,'SMELT_COPPER_INGOT',t,4);
const craft:GameState={...batch,activity:{...batch.activity!,processing:{...batch.activity!.processing!,cycleSeconds:10,xpPerBatch:100}}};
const craftPreview=previewActivityReward(craft,t+40000);
assert.equal(craftPreview.craftingActions,4);assert.equal(craftPreview.xp,420,'Only the first two completions precede expiry');
const done=claimActivity(craft,t+40000);assert.equal(done.reward.xp,420);
assert.equal(done.state.skills.find(x=>x.skillId==='smithing')!.xp-craft.skills.find(x=>x.skillId==='smithing')!.xp,420);
const first=claimActivity(craft,t+20000),second=claimActivity(first.state,t+40000);assert.equal(first.reward.xp+second.reward.xp,420);
const fast:GameState={...craft,account:{...craft.account,dailySupplies:{schemaVersion:2,totalClaims:14,lastClaimDayKey:'2026-12-03',bank:{},active:{crafting_speed:{type:'crafting_speed',bonus:.25,seconds:7200,remainingSeconds:7200}},queued:{}}}};
assert.equal(dailySupplyCraftCompletionClock(fast)(t+10000),t+8000);
assert.equal(previewActivityReward(fast,t+32000).xp,430,'Three completions occur before expiry under +25% craft speed');

const brewRecipe=alchemyRecipeDef('BREW_VERDANT_BINDING_RESIN')!;
assert.ok(brewRecipe);
const brewBase:GameState={...materials,inventory:{...materials.inventory,stacks:brewRecipe.inputs.map(row=>({itemId:row.itemId,quantity:row.quantity*4}))}};
const brew=beginAlchemyBatch(brewBase,brewRecipe.id,t,4);
const brewing:GameState={...brew,activity:{...brew.activity!,brew:{...brew.activity!.brew!,cycleSeconds:10,xpPerBatch:100}}};
assert.equal(previewActivityReward(brewing,t+40000).xp,420);
assert.equal(claimActivity(brewing,t+40000).reward.xp,420,'Alchemy preview and settlement use the same expiry boundary');

const faithStart=end-60000,faithBase=startFaithPractice({...materials,activity:null},FAITH_TIERS[0].id,3,faithStart);
const faithReward=previewActivityReward(faithBase,faithStart+90000);
assert.equal(faithReward.faithActions,3);assert.equal(faithReward.xp,Math.floor(FAITH_TIERS[0].xp*3.1+1e-9));
assert.equal(claimActivity(faithBase,faithStart+90000).reward.xp,faithReward.xp);

const recipe=V33_EQUIPMENT_RECIPES.find(row=>row.v33SetId==='T1_001'&&row.skillId==='smithing')!;
assert.ok(recipe);
const origin=createCharacter(newGame(start),recipe.classId,'FrostForge');
const level=Math.max(20,recipe.level);
const equipped:GameState={...origin,character:{...origin.character!,level:Math.max(15,recipe.characterLevel??1),gold:100000},skills:origin.skills.map(row=>row.skillId==='smithing'?{...row,level,xp:totalXpAtLevel(level)}:row),inventory:{...origin.inventory,capacity:100,stacks:recipe.inputs.map(input=>({itemId:input.itemId,quantity:input.quantity*2}))}};
const jobStart=startEquipmentCraft(equipped,recipe.id,start),job=equipmentCraftingQueue(jobStart.state)[0];
assert.ok(job.completesAtMs<end);
const normal=claimForgeJob(jobStart.state,job.id,end+1000,.041);
const promoForge=claimForgeJob({...jobStart.state,frostfallRedeemWindow:window},job.id,end+1000,.041);
for(const id of ['smithing','forge']){
 const before=equipped.skills.find(row=>row.skillId===id)?.xp??0,baseGain=(normal.state.skills.find(row=>row.skillId===id)?.xp??0)-before,boostedGain=(promoForge.state.skills.find(row=>row.skillId===id)?.xp??0)-before;
 assert.ok(baseGain>0);assert.ok(boostedGain>=Math.floor(baseGain*1.1),'Forge should use completion, not claim, time for '+id);
}
assert.equal(equipmentCraftingQueue(promoForge.state).length,0);
console.log('PASS v77 timed processing, real-clock speed conversion, Faith, delayed Forge claims and XP persistence');
