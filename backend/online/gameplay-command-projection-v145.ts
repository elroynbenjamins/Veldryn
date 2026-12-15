/** Shared canonical gameplay contribution and response projection.
 * Extracted without changing the existing normal handler calculations.
 * No storage writes, no external calls, no client-provided contribution units.
 */
import type {GameCommand,GameCommandResult} from '../../apps/mobile/src/core/game-commands';
import type {GameState} from '../../apps/mobile/src/core/types';
import {GATHERING,RECIPES} from '../../apps/mobile/src/content/skills';
import {HERB_NODES} from '../../apps/mobile/src/content/herbalism';
import {MONSTERS} from '../../apps/mobile/src/content/monsters';
import {restoreCumulativeMonsterUnlocks} from '../../apps/mobile/src/core/world-navigation';
import {gemCombineRecipeV1,gemRefineRecipeV1} from '../../apps/mobile/src/core/gem-progression-v1';

export function canonicalGameplayCommandV145(value:unknown):string{
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(canonicalGameplayCommandV145).join(',')+']';
 return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonicalGameplayCommandV145((value as Record<string,unknown>)[key])).join(',')+'}';
}
export async function hashGameplayCommandV145(command:GameCommand):Promise<string>{
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonicalGameplayCommandV145(command))))).map(b=>b.toString(16).padStart(2,'0')).join('');
}
export function projectGameplayCommandV145(input:{state:GameState;result:GameCommandResult;version:number;serverNow:number;accountId:string;adminQa:boolean}){
 const {state,result,version,serverNow,accountId,adminQa}=input;
 const loaded={version,serverNow};
  const contributions=(adminQa?[]:result.contributions).map(event=>{
   let metric='',units=event.units;
   if(event.kind==='gathering'){const target=[...GATHERING,...HERB_NODES].find(row=>row.id===event.contentId);if(!target)throw new Error('unknown_gathering');metric='verified_weighted_gather_actions';return {...event,metric,units:units*target.seconds/22,skillId:target.skillId,questUnits:event.units};}
   else if(event.kind==='crafting'){
    metric='verified_weighted_crafts';
    // Timed gem jobs share the Forge lane, but their dynamic recipe ids are not
    // listed in RECIPES. They still need to reach the authoritative contribution
    // projection after a successful claim.
    const recipe=RECIPES.find(row=>row.id===event.contentId)??gemRefineRecipeV1(event.contentId)??gemCombineRecipeV1(event.contentId);
    if(!recipe)throw new Error('unknown_recipe');
    return {...event,metric,units,skillId:recipe.skillId,questUnits:event.units};
   }
   else if(event.kind==='boss')metric='verified_regional_boss_kills';
   else {const monster=MONSTERS.find(row=>row.id===event.contentId);if(!monster)throw new Error('unknown_monster');metric=monster.boss?'verified_regional_boss_kills':'verified_standard_enemy_kills';}
   return {...event,metric,units};
  });
  // Private simulation intervals travel through the service-only commit; QA never contributes.
  const guildPveEffort=adminQa?[]:(result.reward?.activityResults?.map(segment=>segment.reward)??[result.reward]).flatMap(earned=>earned?.combatEffort?[{kind:'combat',combatEffort:earned.combatEffort}]:[]);
  const projectSegments=result.reward?.activityResults?.length?result.reward.activityResults:(result.reward&&state.activity?[{activity:state.activity,reward:result.reward}]:[]);
  // Every verified weekly path contributes to the SAME 20-effort/minute pool and daily cap.
  // Crafting is counted only from server-verified contribution events, never client-provided units.
  const guildProjectEffort=adminQa?[]:[
   ...projectSegments.flatMap(({activity,reward:earned})=>earned.combatEffort?[{kind:'combat',...earned.combatEffort}]:['mining','woodcutting','fishing','herbalism'].includes(activity.kind)&&earned.elapsedSeconds>0?[{kind:'skilling',activity:'gathering',startsAtMs:activity.lastClaimAtMs,endsAtMs:activity.lastClaimAtMs+earned.elapsedSeconds*1000}]:['alchemy','processing'].includes(activity.kind)&&earned.elapsedSeconds>0?[{kind:'crafting',startsAtMs:activity.lastClaimAtMs,endsAtMs:activity.lastClaimAtMs+earned.elapsedSeconds*1000}]:[]),
   // Count verified instant crafts only when no timed crafting lane was settled.
   ...(projectSegments.some(({activity})=>activity.kind==='alchemy'||activity.kind==='processing')?[]:contributions.filter(event=>event.kind==='crafting'&&event.units>0).map(event=>({kind:'crafting',units:Math.min(100,event.units)}))),
  ];
  const response={guildProjectEffort,guildPveEffort,state:restoreCumulativeMonsterUnlocks(result.state),version:loaded.version+1,serverNow:loaded.serverNow,accountId,reward:result.reward,activity:result.activity,message:result.message,won:result.won,storyBossBattle:result.storyBossBattle,upgrade:result.upgrade,forgeResults:result.forgeResults};
 return {response,contributions};
}
