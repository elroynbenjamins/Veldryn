import {gatheringToolEffectiveReduction} from '../src/core/gathering-tool-rolls';
import assert from 'node:assert/strict';
import {createCharacter,newGame,startGathering,claimActivity} from '../src/core/game';
import {totalXpAtLevel} from '../src/core/progression';
import {reviewCumulativeTools,CURRENT_CUMULATIVE_TOOL_CATALOG,type FrozenCumulativeToolsReview} from '../src/core/gathering-tool-cumulative-review';
import {GATHERING_TOOL_XP_RANGE_BPS_BY_TIER,type CraftedGatheringTool,type GatheringToolBonusStat} from '../src/core/gathering-tool-rolls';
import {reviewGatheringSettlementV2,type FrozenGatheringRateReview} from '../../../backend/online/gathering-speed-settlement-review';
import {activityLoadoutSnapshotDigest} from '../../../backend/online/activity-loadout-reservation-review';
const time=Date.UTC(2026,10,27,10);
let state=createCharacter(newGame(time),'IRONWARDEN','Tools QA');
state={...state,character:{...state.character!,level:75,xp:totalXpAtLevel(75)},skills:state.skills.map(row=>({...row,level:75,xp:totalXpAtLevel(75)}))};
const skills=['mining','woodcutting','fishing'] as const;
const targets={mining:'GREENFIELDS_COPPER_OUTCROP',woodcutting:'GREENWOOD_TREE',fishing:'MEADOW_PERCH_POOL'};
const frozen=(activeSlots:FrozenCumulativeToolsReview['activeSlots']):FrozenCumulativeToolsReview=>({policy:'current-cumulative-tools-v1',receiptDigest:'a'.repeat(64),activeSlots});
function rolled(itemId:string,tier:1|2|3|4|5,stat:GatheringToolBonusStat):CraftedGatheringTool{
 return {id:'qa-tool-'+itemId,itemId,ownerCharacterId:state.character!.id,rarity:'rare',quality:50,bonus:{stat,basisPoints:stat==='speed'?800:stat==='rarity'?500:GATHERING_TOOL_XP_RANGE_BPS_BY_TIER[tier][1]},sourceReceiptKey:'qa-'+itemId,createdAtMs:time};
}
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-9,JSON.stringify({a,b}));
let subsets=0,settlements=0;
for(const skill of skills){
 const catalogue=CURRENT_CUMULATIVE_TOOL_CATALOG.filter(row=>row.skill===skill);
 for(let mask=0;mask<1<<catalogue.length;mask++){
  const selected=catalogue.filter((_,index)=>mask&(1<<index));
  const result=reviewCumulativeTools(state,skill,frozen(selected.map(row=>({itemId:row.itemId}))));
  close(result.timeMultiplier,selected.length?1-gatheringToolEffectiveReduction(selected.reduce((sum,row)=>sum+1-row.actionTimeMultiplier,0)):1.15);
  assert.equal(result.count,selected.length);assert.equal(result.skillXpMultiplier,1);assert.equal(result.rarityChanceMultiplier,1);subsets++;
 }
 const plain=frozen(catalogue.map(row=>({itemId:row.itemId})));
 const byStat=(stat:GatheringToolBonusStat)=>frozen(catalogue.map(row=>{const roll=rolled(row.itemId,row.tier,stat);return {itemId:row.itemId,instanceId:roll.id,roll}}));
 const speed=byStat('speed'),xp=byStat('xp'),rarity=byStat('rarity');
 close(reviewCumulativeTools(state,skill,plain).timeMultiplier,1-gatheringToolEffectiveReduction(.75));
 close(reviewCumulativeTools(state,skill,speed).timeMultiplier,1-gatheringToolEffectiveReduction(1-.25*.975*.965**2*.955**2));
 close(reviewCumulativeTools(state,skill,xp).skillXpMultiplier,1.285);
 // Five rare tools roll 6% rare-find each, which would sum to 1.30. The
 // settlement review rejects any tool set above 1.25, so the sum is capped
 // there. Rarity still scales the bonus below the cap and for partial sets.
 close(reviewCumulativeTools(state,skill,rarity).rarityChanceMultiplier,1.25);
 const legacyStarted=startGathering({...state,character:{...state.character!,equippedToolIds:{[skill]:catalogue[3].itemId}}},targets[skill],time);
 const started=startGathering({...state,character:{...state.character!,equippedToolIds:{[skill]:catalogue[3].itemId},equippedToolIdsByTier:{[skill]:Object.fromEntries(catalogue.map(row=>[row.tier,row.itemId]))}}},targets[skill],time);
 const digest=activityLoadoutSnapshotDigest(started);
 const run=(tools:FrozenCumulativeToolsReview,gear=false)=>{
  const snapshot:FrozenGatheringRateReview={accountId:'qa',characterId:started.character!.id,activityId:'qa-'+skill,skill,targetId:targets[skill],startedAtMs:time,gearRatingBps:gear?10000:0,matchingSetPieces:gear?10:0,exactCopyIds:gear?Array.from({length:10},(_,i)=>'gear-'+i):[],equippedReceiptDigest:'b'.repeat(64),cumulativeTools:tools};
  const frozenDigest=activityLoadoutSnapshotDigest(snapshot);
  const review=reviewGatheringSettlementV2({accountId:'qa',state:started,nowMs:time+3600000,sourceRevision:1,frozen:snapshot,verifyPersisted:(account,rev,source,receipt)=>account==='qa'&&rev===1&&source===digest&&receipt===frozenDigest});
  assert.equal(review.preview.kills,review.candidateReward.kills);
  assert.equal(review.preview.xp,review.candidateReward.xp);
  assert.equal(review.candidateReward.elapsedSeconds,3600);assert.equal(review.rewardGranted,false);assert.equal(activityLoadoutSnapshotDigest(started),digest);settlements++;
  return review;
 };
 const noTools=run(frozen([])),base=run(plain),speedRun=run(speed),xpRun=run(xp),rareRun=run(rarity),gearRun=run(xp,true);
 assert.ok(base.candidateReward.kills>noTools.candidateReward.kills);
 // Compare the same five equipped tiers in both engines, including the legacy
 // highest-tool pointer. It must not be counted again. A legacy-only save has
 // one active tool, not five; verify that its pacing remains lower.
 const legacyReward=claimActivity(legacyStarted,time+3600000).reward;
 assert.ok(legacyReward.kills<base.candidateReward.kills);
 assert.deepEqual(base.candidateReward,claimActivity(started,time+3600000).reward);
 assert.ok(speedRun.candidateReward.kills>base.candidateReward.kills);
 assert.equal(xpRun.candidateReward.kills,base.candidateReward.kills);assert.ok(xpRun.candidateReward.xp>base.candidateReward.xp);
 assert.deepEqual(xpRun.candidateReward.items,base.candidateReward.items);
 assert.equal(rareRun.candidateReward.kills,base.candidateReward.kills);
 assert.ok(gearRun.candidateReward.kills>xpRun.candidateReward.kills);
 assert.throws(()=>reviewCumulativeTools(state,skill,frozen([plain.activeSlots[0],plain.activeSlots[0]])));
 assert.throws(()=>reviewCumulativeTools(state,skill,frozen([{itemId:CURRENT_CUMULATIVE_TOOL_CATALOG.find(row=>row.skill!==skill)!.itemId}])));
 const first=xp.activeSlots[0];
 assert.throws(()=>reviewCumulativeTools(state,skill,frozen([{...first,roll:{...first.roll!,ownerCharacterId:'other'}}])));
 assert.throws(()=>reviewCumulativeTools(state,skill,frozen([first]),[first.instanceId!]));
 assert.throws(()=>reviewCumulativeTools(state,skill,frozen([{...first,roll:{...first.roll!,bonus:{stat:'xp',basisPoints:9999}}}])));
 assert.throws(()=>reviewCumulativeTools(state,skill,frozen([{itemId:first.itemId,instanceId:first.instanceId}])));
}
assert.equal(subsets,96);assert.equal(settlements,18);
console.log('CUMULATIVE_TOOLS_REVIEW: 96 tier subsets; 18 actual one-hour settlements; XP/rarity/speed separation, legacy non-double-counting and custody fences');
