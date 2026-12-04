import {createCharacter,newGame,beginProcessingBatch,claimActivity,previewActivityReward,startGathering,effectiveStats} from '../src/core/game';
import {eventCandyWindow} from '../src/core/live-events';
import {seasonalActionXpAverage,candyXpAtCompletion,seasonalActionXpFactor} from '../src/core/seasonal-action-xp';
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
