import {gatheringToolEffectiveReduction} from '../src/core/gathering-tool-rolls';
/** Frozen-rate review on the current legacy node/tool/recipe runtime.
 * Synthetic receipts, no actual equipment ownership or resource grant. */
import assert from 'node:assert/strict';
import {createCharacter,newGame} from '../src/core/game';
import {totalXpAtLevel} from '../src/core/progression';
import {reviewGatheringSettlementV2,type FrozenGatheringRateReview} from '../../../backend/online/gathering-speed-settlement-review';
import {activityLoadoutSnapshotDigest} from '../../../backend/online/activity-loadout-reservation-review';
import {GATHERING,RECIPES} from '../src/content/skills';
import {GATHERING_TOOLS} from '../src/content/gathering-tools';
import {WORLD_ZONES} from '../src/content/world-map';
import {startGathering} from '../src/core/game';
import {gatheringToolTimeMultiplier,equippedGatheringTool} from '../src/core/gathering-tools';
import type {GatheringGearSkillV2} from '../src/core/gathering-speed-v2-review';
import {CURRENT_CUMULATIVE_TOOL_CATALOG,type FrozenCumulativeToolsReview} from '../src/core/gathering-tool-cumulative-review';
// Representative resource bands, NOT final EQ2 equip requirements.
// Preserve the older single-tool comparison and independently exercise the
// frozen cumulative-tool policy with synthetic, receipt-scoped slots.
const bands=[
 {tier:1,level:3,nodes:['GREENFIELDS_COPPER_OUTCROP','GREENWOOD_TREE','MEADOW_PERCH_POOL'],recipe:'SMELT_COPPER_INGOT'},
 {tier:2,level:10,nodes:['ASTER_IRON_VEIN','IRONWOOD_TREE','ROOTSTREAM_TROUT_POOL'],recipe:'SMELT_ASTER_IRON_INGOT'},
 {tier:3,level:20,nodes:['OATHSTONE_SEAM','CROWNWOOD_TREE','OATHSCALE_POOL'],recipe:'SMELT_OATHSTONE_INGOT'},
 {tier:4,level:35,nodes:['SUNSTONE_OUTCROP','DUNEWOOD_TREE','OASIS_CARP_POOL'],recipe:'SMELT_SUNSTONE_INGOT'},
 {tier:5,level:50,nodes:['FROSTIRON_VEIN','WHITEPINE_TREE','ICEFISH_POOL'],recipe:'SMELT_FROSTIRON_INGOT'},
] as const;
const gearArms=[
 {name:'none',pieces:0,perPiece:0},
 {name:'common_1',pieces:1,perPiece:1000},
 {name:'common_3',pieces:3,perPiece:1000},
 {name:'common_5',pieces:5,perPiece:1000},
 {name:'common_8',pieces:8,perPiece:1000},
 {name:'common_10',pieces:10,perPiece:1000},
 {name:'rare_10',pieces:10,perPiece:1280},
 {name:'epic_10',pieces:10,perPiece:1500},
 {name:'mythic_10',pieces:10,perPiece:2000},
 {name:'mythic_q100_10',pieces:10,perPiece:2500},
] as const;
const matrixRows:{tier:number;skill:string;toolMode:string;arm:string;primaryItem:string;primaryQuantity:number;actions:number;xp:number;rate:number;baselineActions:number}[]=[];
const startMs=Date.UTC(2026,10,27,10);
for(const band of bands)for(const targetId of band.nodes)for(const toolMode of ['none','best_eligible_tool','cumulative_eligible_tools'] as const){
 const node=GATHERING.find(x=>x.id===targetId)!;
 assert.ok(node&&node.skillId!=='herbalism');
 const skill=node.skillId as GatheringGearSkillV2;
 let base=createCharacter(newGame(startMs),'IRONWARDEN','Gathering QA');
 const zone=WORLD_ZONES.find(z=>z.id===node.zoneId)!;
 const skillLevel=Math.max(band.level,node.unlockLevel);
 const characterLevel=Math.max(skillLevel,zone.minLevel);
 const equipped=toolMode!=='none'?GATHERING_TOOLS.filter(t=>t.skillId===skill&&t.unlockLevel<=skillLevel&&t.requiredCharacterLevel<=characterLevel):[];
 base={...base,currentRegionId:node.zoneId,defeatedBossIds:['FALLEN_KNIGHT'],exploredRouteIds:['SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD','SCOUT_SUNSCAR'],skills:base.skills.map(row=>row.skillId===skill?{...row,level:skillLevel,xp:totalXpAtLevel(skillLevel)}:row),
  character:{...base.character!,level:characterLevel,xp:totalXpAtLevel(characterLevel),equippedToolIds:equipped.length?{[skill]:[...equipped].sort((a,b)=>b.tier-a.tier)[0].id}:{}}};
 const started=startGathering(base,targetId,startMs);
 const source=activityLoadoutSnapshotDigest(started);
 const tool={count:equippedGatheringTool(started,skill)?1:0,timeMultiplier:gatheringToolTimeMultiplier(started,skill)};
 const cumulativeTools:FrozenCumulativeToolsReview|undefined=toolMode==='cumulative_eligible_tools'?{policy:'current-cumulative-tools-v1',receiptDigest:'c'.repeat(64),activeSlots:equipped.map(t=>({itemId:t.id}))}:undefined;
 const expectedTime=cumulativeTools?(equipped.length?1-gatheringToolEffectiveReduction(equipped.reduce((sum,t)=>sum+1-CURRENT_CUMULATIVE_TOOL_CATALOG.find(row=>row.itemId===t.id)!.actionTimeMultiplier,0)):1.15):tool.timeMultiplier;
 let previous=-1,zeroGearActions=-1;
 for(const arm of gearArms){
  const frozen:FrozenGatheringRateReview={accountId:'matrix-account',characterId:started.character!.id,
   activityId:'matrix-'+targetId,skill,targetId,startedAtMs:startMs,gearRatingBps:arm.pieces*arm.perPiece,
   matchingSetPieces:arm.pieces,exactCopyIds:Array.from({length:arm.pieces},(_,i)=>'synthetic-'+i),equippedReceiptDigest:'b'.repeat(64),...(cumulativeTools?{cumulativeTools}:{})};
  const digest=activityLoadoutSnapshotDigest(frozen);
  const review=reviewGatheringSettlementV2({accountId:'matrix-account',state:started,nowMs:startMs+3600000,sourceRevision:1,frozen,
   verifyPersisted:(a,rev,s,g)=>a==='matrix-account'&&rev===1&&s===source&&g===digest});
  const reward=review.candidateReward;
  assert.equal(review.preview.kills,reward.kills);
  assert.equal(review.preview.xp,reward.xp);
  assert.equal(reward.elapsedSeconds,3600);
  assert.ok(reward.kills>=previous);
  if(!arm.pieces)zeroGearActions=reward.kills;
  assert.ok(reward.kills>=zeroGearActions);
  if(cumulativeTools){
   assert.equal(review.toolEffects?.count,equipped.length);
   assert.ok(Math.abs((review.toolEffects?.timeMultiplier??0)-expectedTime)<1e-9);
  }else assert.ok(reward.kills>=review.baselineReward.kills);
  assert.equal(activityLoadoutSnapshotDigest(started),source);
  if(!arm.pieces&&!cumulativeTools)assert.deepEqual(reward,review.baselineReward);
  if(arm.name==='common_10'||arm.name==='mythic_q100_10'){
   // Matched speed-only vs same-speed full reward channels.
   const rewardChannels=arm.name==='common_10'?{skillXpAffixBps:0,rareChanceAffixBps:0}:{skillXpAffixBps:3300,rareChanceAffixBps:8250};
   const combined={...frozen,rewardChannels};
   const combinedDigest=activityLoadoutSnapshotDigest(combined);
   const full=reviewGatheringSettlementV2({accountId:'matrix-account',state:started,nowMs:startMs+3600000,sourceRevision:1,frozen:combined,
    verifyPersisted:(a,rev,s,g)=>a==='matrix-account'&&rev===1&&s===source&&g===combinedDigest});
   const qty=(r:typeof reward,id:string)=>r.items.filter(row=>row.itemId===id).reduce((sum,row)=>sum+row.quantity,0);
   assert.equal(full.candidateReward.kills,reward.kills);
   assert.equal(full.preview.xp,full.candidateReward.xp);
   assert.equal(full.pace.gearRateMultiplier,review.pace.gearRateMultiplier);
   assert.ok(full.candidateReward.xp>=reward.xp);
   assert.equal(qty(full.candidateReward,node.itemId),qty(reward,node.itemId));
   // Existing ordinary gathering rare-drop consumer is mining essence only.
   for(const item of reward.items.filter(row=>row.itemId!==node.itemId)){
    if(skill==='mining')assert.ok(qty(full.candidateReward,item.itemId)>=item.quantity);
    else assert.equal(qty(full.candidateReward,item.itemId),item.quantity);
   }
   console.log('GATHERING_MATRIX_CHANNELS',JSON.stringify({tier:band.tier,skill,toolMode,arm:arm.name,actions:reward.kills,
    speedOnlyXp:reward.xp,combinedXp:full.candidateReward.xp,primaryBefore:qty(reward,node.itemId),primaryAfter:qty(full.candidateReward,node.itemId),
    channels:full.channels}));
  }
  previous=reward.kills;
  matrixRows.push({tier:band.tier,skill,toolMode,arm:arm.name,primaryItem:node.itemId,
   primaryQuantity:reward.items.filter(row=>row.itemId===node.itemId).reduce((s,row)=>s+row.quantity,0),
   actions:reward.kills,xp:reward.xp,rate:review.pace.gearRateMultiplier,baselineActions:review.baselineReward.kills});
 }
 console.log('GATHERING_MATRIX_PROFILE',JSON.stringify({tier:band.tier,skill,toolMode,toolCount:cumulativeTools?equipped.length:tool.count,toolTimeMultiplier:expectedTime,
  rows:matrixRows.slice(-gearArms.length).map(x=>({arm:x.arm,actions:x.actions,quantity:x.primaryQuantity,xp:x.xp,rate:x.rate}))}));
}
assert.equal(matrixRows.length,450);
assert.equal(matrixRows.filter(row=>row.toolMode==='cumulative_eligible_tools').length,150);
// Raw-material opportunity cost for actual existing smelting recipes only;
// excludes crafting duration, gold, rare inputs, gear affixes and set yield/XP.
for(const band of bands)for(const toolMode of ['best_eligible_tool','cumulative_eligible_tools'])for(const arm of ['none','common_10','mythic_q100_10']){
 const recipe=RECIPES.find(row=>row.id===band.recipe)!;
 assert.ok(recipe);
 const ingredients=recipe.inputs.map(input=>{
  const row=matrixRows.find(x=>x.tier===band.tier&&x.toolMode===toolMode&&x.arm===arm&&x.primaryItem===input.itemId);
  assert.ok(row&&row.primaryQuantity>0);
  return {itemId:input.itemId,quantity:input.quantity,minutes:60*input.quantity/row.primaryQuantity};
 });
 console.log('GATHERING_MATRIX_SMELT',JSON.stringify({tier:band.tier,toolMode,arm,recipe:recipe.id,output:recipe.output,ingredients,rawMinutes:ingredients.reduce((s,x)=>s+x.minutes,0)}));
}
console.log('GATHERING_MATRIX_REVIEW: 450 actual one-hour reward rehearsals; 90 matched channel cases; 30 raw-material cost comparisons; no economy or live changes');

