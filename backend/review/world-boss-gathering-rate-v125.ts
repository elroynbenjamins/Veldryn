/** Review-only real equipped-copy projection for activity start. The
 * caller owns the gameplay transaction and supplies the canonical node and
 * baseline tool/boost rates. Do not mount in normal settlement yet. */
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import {readGatheringLoadoutV125} from '../src/server/combat/v2/world-boss-gathering-loadouts-v125';
import {reviewWorldBossGatheringSpeedV99} from '../src/server/combat/world-boss-gathering-speed-v99';
import type {WorldBossGatheringSkillV64} from '../src/server/combat/world-boss-gathering-loot-v64';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {GATHERING} from '../../apps/mobile/src/content/skills';
import type {FrozenGatheringRateReview} from '../../apps/mobile/src/core/gathering-activity-snapshot-review';

export async function freezeWorldBossGatheringRateV125(sql:WorldBossSqlV110,input:{
 accountId:string;characterId:string;skill:WorldBossGatheringSkillV64;activityId:string;targetId:string;
 startedAtMs:number;baseActionSeconds:number;toolTimeMultiplier:number;existingRateMultiplier:number;
}){
 const {accountId,characterId,skill,activityId,targetId,startedAtMs}=input;
 const node=GATHERING.find(n=>n.id===targetId);
 if(!node||node.skillId!==skill||!activityId||!Number.isSafeInteger(startedAtMs)||startedAtMs<0)
  throw Error('world_boss_v110_invalid_gathering_activity');
 const readback=await readGatheringLoadoutV125(sql,{accountId,characterId,skill});
 const copies=readback.copies.map(c=>({accountId,characterId,instanceId:c.instanceId,roll:c.roll}));
 const rate=reviewWorldBossGatheringSpeedV99({accountId,characterId,skill,copies,
  baseActionSeconds:input.baseActionSeconds,toolTimeMultiplier:input.toolTimeMultiplier,
  existingRateMultiplier:input.existingRateMultiplier,
  verifyEquippedCopy:c=>readback.copies.some(x=>x.instanceId===c.instanceId&&x.rollDigest===enemyV2SnapshotDigest(c.roll))});
 const frozen:FrozenGatheringRateReview={accountId,characterId,skill,activityId,targetId,startedAtMs,
  gearRatingBps:rate.gearRatingBps,matchingSetPieces:rate.pieces,exactCopyIds:copies.map(c=>c.instanceId).sort(),
  equippedReceiptDigest:readback.digest,rewardChannels:{skillXpAffixBps:rate.channels.skillXpAffixBps,rareChanceAffixBps:rate.channels.rareChanceAffixBps}};
 return {frozen,digest:enemyV2SnapshotDigest(frozen),rate,releaseReady:false as const};
}
