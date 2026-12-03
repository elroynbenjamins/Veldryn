/** Explicit synthetic QA snapshots, never applied to a player or written to storage. */
import {createCharacter,newGame} from '../core/game';
import {masteryPointsForRank} from '../core/profession-mastery-v40';
import type {GameState,RewardBundle} from '../core/types';
export type RewardReviewModeV2='routine'|'progression'|'mixed';
export function rewardReviewFixtureV2(mode:RewardReviewModeV2,now:number){
 const base=createCharacter(newGame(now-900000),'IRONWARDEN','Reward Review','female');
 const before:GameState={...base,character:{...base.character!,level:10},skills:base.skills.map(skill=>skill.skillId==='mining'?{...skill,level:7}:skill),account:{...base.account,professionMasteryByAction:{GREENWOOD_TREE:{actionId:'GREENWOOD_TREE',points:masteryPointsForRank(9),updatedAtMs:now-1000}}}};
 const advanced:GameState={...before,character:{...before.character!,level:11},skills:before.skills.map(skill=>skill.skillId==='mining'?{...skill,level:8}:skill),account:{...before.account,professionMasteryByAction:{GREENWOOD_TREE:{actionId:'GREENWOOD_TREE',points:masteryPointsForRank(10),updatedAtMs:now}}}};
 const reward:RewardBundle={xp:mode==='routine'?90:840,gold:mode==='routine'?15:120,kills:0,elapsedSeconds:900,items:[{itemId:'COPPER_ORE',quantity:45},...(mode==='mixed'?[{itemId:'ASTERFALL_BOTANICAL_ESSENCE',quantity:1}]:[])]};
 return {before,after:mode==='routine'?before:mode==='mixed'?{...advanced,defeatedBossIds:[...advanced.defeatedBossIds,'FALLEN_KNIGHT']}:advanced,reward};
}
