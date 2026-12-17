import {createCharacter,newGame,beginProcessingBatch,claimActivity,previewActivityReward,startGathering,effectiveStats} from '../src/core/game';
import {eventCandyWindow} from '../src/core/live-events';
import {activeGatheringRuntimeProjection,craftingPaceProjection} from '../src/core/balance-projection';
import {activityCycleSeconds,activityRate} from '../src/core/dashboard';
import {recipeDef} from '../src/content/skills';
import {activeCombatRuntimeProjection} from '../src/core/game';
import {seasonalActionXpAverage,candyXpAtCompletion,seasonalActionXpFactor,currentActionXpFactor} from '../src/core/seasonal-action-xp';
import {combatTimeline} from '../src/core/combat-timing';
import {dailySupplyCraftCompletionClock} from '../src/core/daily-supplies';
import {advanceForgeSupply,equipmentCraftingQueue} from '../src/core/equipment-crafting-queue';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import {characterClassSkills} from '../src/core/class-skills';
import type {GameState} from '../src/core/types';

const ok=(v:unknown,m:string)=>{if(!v)throw Error(m);};
const near=(a:number,b:number,m:string)=>ok(Math.abs(a-b)<1e-6,m+': '+a+' vs '+b);
const id='EVT_ANNUAL_012_2026',sale=Date.UTC(2026,11,25),end=Date.UTC(2026,11,27),grace=Date.UTC(2026,11,29);
const t=end-30000,cut=t+20000;
const runtime={eventId:id,enabled:true,startsAtMs:Date.UTC(2026,11,3),endsAtMs:end,graceEndsAtMs:grace};
const timer=(kind:'skill'|'combat',startsAtMs:number,endsAtMs:number)=>({eventId:id,itemId:id+':candy:'+kind,lastUpdatedAtMs:startsAtMs,remainingSeconds:(endsAtMs-startsAtMs)/1000});
const guild={percent:100 as const,startsAt:new Date(sale).toISOString(),endsAt:new Date(end).toISOString(),gatheringSpeedBps:1000,skillXpBps:1000,combatXpBps:1000};
const base=createCharacter(newGame(sale),'IRONWARDEN','FrostMath');
const state:GameState={...base,account:{...base.account,liveEvent:runtime},winterHearthBonusWindows:[guild],character:{...base.character!,gold:100000,activeEventCandies:{skill:timer('skill',sale,cut)}},inventory:{...base.inventory,stacks:[{itemId:'COPPER_ORE',quantity:1000},{itemId:'GREENWOOD_LOG',quantity:500}]}};
const window=eventCandyWindow(state,'skill')!;
near(candyXpAtCompletion(window,cut),1.1,'Completion at candy cutoff earns final boosted work');
near(candyXpAtCompletion(window,cut+1),1,'No candy XP after expiry');
near(candyXpAtCompletion(window,sale),1,'No retroactive XP at activation');
near(seasonalActionXpFactor(state,cut,'skill',1.1),1.21,'Overlapping 10% bonuses multiply');
near(seasonalActionXpAverage(state,[{atMs:t+10000,candy:true},{atMs:t+20000,candy:true},{atMs:end,candy:false},{atMs:end+10000,candy:false}],'skill'),1.105,'Average product per completion, not product of averages');
near(seasonalActionXpAverage(state,[{atMs:t+10000,candy:false},{atMs:end+10000,candy:true}],'combat'),1.1,'Non-overlapping bonuses do not cross multiply');

const craft=beginProcessingBatch(state,'SMELT_COPPER_INGOT',t,4);
const processing={...craft.activity!.processing!,cycleSeconds:10,xpPerBatch:100};
const crafted={...craft,activity:{...craft.activity!,processing}};
const beforeXp=crafted.skills.find(x=>x.skillId==='smithing')!.xp;
const preview=previewActivityReward(crafted,t+40000);
ok(preview.craftingActions===4&&preview.xp===442,'Two completions with both buffs, two at baseline: 121+121+100+100');
const settled=claimActivity(crafted,t+40000);
ok(settled.reward.xp===preview.xp,'Actual timed processing equals preview');
ok(settled.state.skills.find(x=>x.skillId==='smithing')!.xp-beforeXp===442,'Exactly 442 XP persisted');
ok(claimActivity(settled.state,t+40000).reward.xp===0,'No duplicate XP on same-clock retry');
const first=claimActivity(crafted,t+20000),second=claimActivity(first.state,t+40000);
ok(first.reward.xp+second.reward.xp===442,'Split claims preserve exact XP at the buff cutoff');

const fast:GameState={...crafted,account:{...crafted.account,dailySupplies:{schemaVersion:2,totalClaims:14,lastClaimDayKey:'2026-12-26',bank:{},active:{crafting_speed:{type:'crafting_speed',bonus:.25,seconds:7200,remainingSeconds:7200}},queued:{}}}};
near(dailySupplyCraftCompletionClock(fast)(t+10000),t+8000,'+25% speed maps ten work seconds to eight actual seconds');
const fastReward=previewActivityReward(fast,t+32000);
// Actual completions at 8,16,24,32 seconds: first two both boosts,
// third guild only, fourth neither.
ok(fastReward.craftingActions===4&&fastReward.xp===452,'Speed-boosted craft earns XP from real completion times');

const bareGather=startGathering(createCharacter(newGame(t),'IRONWARDEN','FrostGather'),'GREENWOOD_TREE',t);
const gather={...bareGather,account:{...bareGather.account,liveEvent:runtime},character:{...bareGather.character!,activeEventCandies:{skill:timer('skill',sale,end+3600000)}}};
const after=end+1800000;
ok(previewActivityReward(gather,after).kills>previewActivityReward(bareGather,after).kills,'Gathering remains faster after event end');
ok(previewActivityReward(gather,after).xp>previewActivityReward(bareGather,after).xp,'Gathering earns boosted Skill XP after event end');
const nextEvent={...gather,account:{...gather.account,liveEvent:undefined}};
ok(previewActivityReward(nextEvent,after).xp===previewActivityReward(gather,after).xp,'Removing event row preserves earned timer');

const region=REGIONAL_COMBAT_FIXTURES.find(row=>row.regionId==='KINGS_ROAD')!;
const fight=regionalCombatFixture(region,'prepared','WAYFINDER');
fight.character!.currentHp=effectiveStats(fight).hp;fight.inventory.stacks=[{itemId:region.foodId,quantity:10000}];
fight.activity={kind:'combat',targetId:region.monsterId,combatTacticId:'balanced',startedAtMs:end,lastClaimAtMs:end};
const plain=structuredClone(fight);
fight.account.liveEvent=runtime;fight.character!.activeEventCandies={combat:timer('combat',sale,end+3600000)};
const fightPreview=previewActivityReward(fight,end+600000),plainPreview=previewActivityReward(plain,end+600000),fightClaim=claimActivity(fight,end+600000);
ok(fightPreview.kills>plainPreview.kills&&fightPreview.xp>plainPreview.xp,'Battle candy retains regional speed and XP after event end');
const prior=characterClassSkills(fight.character!);
for(const row of characterClassSkills(fightClaim.state.character!)){
 const previous=prior.find(x=>x.skillId===row.skillId)!;
 ok(row.xp-previous.xp===(fightClaim.reward.classSkillXp?.find(x=>x.skillId===row.skillId)?.xp??0),'Class XP preview must actually persist');
}

const owner=state.character!.id;
const jobs=[{id:'early',recipeId:'test',ownerCharacterId:owner,startedAtMs:t,completesAtMs:cut},{id:'late',recipeId:'test',ownerCharacterId:owner,startedAtMs:t,completesAtMs:end+1000}];
const ready=advanceForgeSupply({...state,account:{...state.account,equipmentCraftingQueue:jobs}},end+2000);
const frozen=equipmentCraftingQueue(ready);
ok(frozen.find(x=>x.id==='early')?.seasonalSkillXpBps===2100,'Forge locks the actual 21% earned at completion');
ok(frozen.find(x=>x.id==='late')?.seasonalSkillXpBps===0,'Forge does not apply expired boosts at claim time');
const erased={...ready,character:{...ready.character!,activeEventCandies:undefined},winterHearthBonusWindows:[]};
ok(equipmentCraftingQueue(advanceForgeSupply(erased,end+3000)).find(x=>x.id==='early')?.seasonalSkillXpBps===2100,'Later timer replacement cannot erase earned Forge bonus');
const speed= combatTimeline({startsAtMs:end,elapsedSeconds:100,progressFraction:0,preparationEncounters:0,cycleSeconds:10,preparedCycleSeconds:10,candy:{startsAtMs:end,endsAtMs:end+100000}});
ok(speed.encounters.length===11,'Ten percent faster means 11 ten-second actions in 100 seconds');
console.log('PASS Frostfall reward math: exact windows, combined XP, real crafting clocks, offline gathering/combat, class XP persistence, Forge freeze and replay');

import {validateFrostfallRedeemWindow,frostfallRedeemFactor,winterHearthGatheringTimeline} from '../src/core/winter-hearth-bonus-windows';
const promoStart=Date.UTC(2026,11,3,12),promoEnd=promoStart+72*3600000;
const promo=validateFrostfallRedeemWindow({startsAt:new Date(promoStart).toISOString(),endsAt:new Date(promoEnd).toISOString()})!;
ok(validateFrostfallRedeemWindow(null)===undefined,'No claim grants nothing');
for(const invalid of [{startsAt:promo.startsAt,endsAt:new Date(promoEnd+1).toISOString()},{startsAt:'invalid',endsAt:promo.endsAt},{}]){
 let rejected=false;try{validateFrostfallRedeemWindow(invalid);}catch{rejected=true;}ok(rejected,'Malformed or extended promotion rejected');
}
near(frostfallRedeemFactor(promo,promoStart-1),1,'No retroactive boost');
near(frostfallRedeemFactor(promo,promoStart),1.1,'Boost starts at redemption');
near(frostfallRedeemFactor(promo,promoEnd-1),1.1,'Last eligible millisecond');
near(frostfallRedeemFactor(promo,promoEnd),1,'Expires exactly after 72h');
near(seasonalActionXpFactor({frostfallRedeemWindow:promo},promoStart+1000,'skill'),1.1,'Skill XP without guild');
near(seasonalActionXpFactor({frostfallRedeemWindow:promo},promoStart+1000,'combat'),1,'No combat XP');
near(seasonalActionXpAverage({frostfallRedeemWindow:promo},[{atMs:promoStart-1,candy:false},{atMs:promoStart+1,candy:false},{atMs:promoEnd,candy:false}],'skill'),1+0.1/3,'Offline settlement only boosts eligible completions');
const guildOverlap={...guild,startsAt:promo.startsAt,endsAt:promo.endsAt};
near(seasonalActionXpFactor({winterHearthBonusWindows:[guildOverlap],frostfallRedeemWindow:promo},promoStart+1000,'skill',1.1),1.331,'Existing guild and candy bonuses independently multiply');
const promoGather=(start:number,seconds:number,window?:typeof promo)=>winterHearthGatheringTimeline({startsAtMs:start,elapsedSeconds:seconds,progressFraction:0,cycleSeconds:10},[],window);
ok(promoGather(promoStart,100,promo).encounters.length===11,'+10% gathering speed: 11 actions per 100 seconds');
ok(promoGather(promoStart-100000,200,promo).encounters.length===21,'Gathering splits at activation');
ok(promoGather(promoEnd-100000,200,promo).encounters.length===21,'Gathering splits at expiry');
ok(promoGather(promoEnd,100,promo).encounters.length===10,'Expired reward leaves baseline pace');
const pBase=startGathering(createCharacter(newGame(promoStart),'IRONWARDEN','PromoGather'),'GREENWOOD_TREE',promoStart);
const pBoost={...pBase,frostfallRedeemWindow:promo};
const pAt=promoStart+1800000;
ok(previewActivityReward(pBoost,pAt).kills>previewActivityReward(pBase,pAt).kills,'Promotion applies to gathering simulation without guild or live event');
ok(previewActivityReward(pBoost,pAt).xp>previewActivityReward(pBase,pAt).xp,'Promotion applies to skill XP simulation');
const pClaim=claimActivity(pBoost,pAt);
ok(pClaim.reward.xp===previewActivityReward(pBoost,pAt).xp,'Authoritative claim and preview agree');
ok(claimActivity(pClaim.state,pAt).reward.xp===0,'No duplicate XP on same-clock settlement');
console.log('PASS Frostfall redeem: exact 72h, independent guild/candy stacking, no combat bonus, gathering boundaries and claim replay');

// Current-rate forecasts honor current activation/expiry, not a past completed-action boundary.
near(currentActionXpFactor(state,cut-1,'skill'),1.21,'current overlapping seasonal and candy XP');
near(currentActionXpFactor(state,cut,'skill'),1.1,'current rate drops at candy expiry');
near(currentActionXpFactor(state,end,'skill'),1,'current rate drops at seasonal expiry');
const supplyRate:GameState={...state,account:{...state.account,dailySupplies:{schemaVersion:2,totalClaims:14,lastClaimDayKey:'2026-12-26',bank:{},active:{skill_xp:{type:'skill_xp',bonus:.10,seconds:7200,remainingSeconds:7200}},queued:{}}}};
near(currentActionXpFactor(supplyRate,cut-1,'skill'),1.32,'supply adds to the non-candy seasonal base');
const gp=activeGatheringRuntimeProjection(bareGather,after)!,gb=activeGatheringRuntimeProjection(gather,after)!;
near(gb.actionsPerHour/gp.actionsPerHour,1.1,'live gathering candy pace');
near(gb.xpPerHour/gp.xpPerHour,1.21,'live gathering candy pace and XP');
const cp=activeCombatRuntimeProjection(plain,end+1000)!,cb=activeCombatRuntimeProjection(fight,end+1000)!;
near(cb.killsPerHour/cp.killsPerHour,1.1,'live battle candy pace');
near(cb.xpPerHour/cp.xpPerHour,1.21,'live battle candy pace and XP');

const activeCraftRate=activityRate(fast,t+1000);
near(activityCycleSeconds(fast,t+1000),8,'Home crafting timer includes daily supply speed');
near(activeCraftRate.actionsPerHour,450,'Home crafting rate applies supply speed exactly once');
const paceRecipe=recipeDef('SMELT_COPPER_INGOT')!;
const batchRate=craftingPaceProjection(fast,paceRecipe,10,100,1,'batch',t+1000);
near(batchRate.craftsPerHour,450,'recipe batch preview matches Home speed');
near(batchRate.xpPerHour,450*121,'recipe batch preview uses current candy and guild XP');
const parallelForge=craftingPaceProjection(fast,paceRecipe,10,100,1,'forge',t+1000);
near(parallelForge.craftsPerHour,360,'Forge cannot also consume supply speed during a primary batch');
const forgeNoBatch=craftingPaceProjection({...fast,activity:null},paceRecipe,10,100,1,'forge',t+1000);
near(forgeNoBatch.craftsPerHour,450,'Forge can use supply speed without a primary batch');
