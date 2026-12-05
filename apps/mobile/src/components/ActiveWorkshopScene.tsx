import {useMemo} from 'react';
import type {StyleProp,ViewStyle} from 'react-native';
import type {GameState} from '../core/types';
import {offlineCapBreakdown,previewActivityReward} from '../core/game';
import {workshopSceneForRecipe,workshopSceneModel} from '../core/workshop-scene';
import {equipmentCraftQueueModel} from '../core/equipment-crafting-queue';
import {recipeDef} from '../content/skills';
import {bucketedMs} from '../core/use-delayed-busy';
import {WorkshopScene,WorkshopSceneView} from './WorkshopScene';

/**
 * The workshop scene for the batch the player is crafting right now, or nothing.
 * `skillId` limits it to one skill so a skill page only shows its own batch.
 * The crafter keeps working only while the batch can still progress.
 *
 * With no batch running, a skill page shows the timed forge craft of that skill that is in
 * progress instead, and the finished piece appears when that craft's own timer runs out.
 */
export function ActiveWorkshopScene({state,nowMs,skillId,style}:{state:GameState;nowMs:number;skillId?:string;style?:StyleProp<ViewStyle>}){
  const activity=state.activity;
  const model=useMemo(()=>workshopSceneModel(activity),[activity]);
  const visible=!!activity&&!!model&&(!skillId||model.station===skillId);
  const checkedAtMs=bucketedMs(nowMs,5_000);
  const working=useMemo(()=>{
    if(!visible||!activity)return false;
    const preview=previewActivityReward(state,checkedAtMs);
    const finished=preview.nextProcessingRemaining===0||preview.nextBrewRemaining===0||(activity.processing??activity.brew)?.remainingBatches===0;
    return !finished&&!preview.stoppedReason&&preview.elapsedSeconds<offlineCapBreakdown(state).hours*3600;
  },[visible,activity,state,checkedAtMs]);
  // Reading the forge queue is a projection on a copy; it never advances or spends anything.
  const forge=useMemo(()=>{
    if(visible||!skillId)return undefined;
    const job=equipmentCraftQueueModel(state,checkedAtMs).jobs.find(row=>row.active&&row.ownerCharacterId===state.character?.id&&recipeDef(row.recipeId)?.skillId===skillId);
    const scene=job&&workshopSceneForRecipe(recipeDef(job.recipeId));
    return job&&scene?{scene,clock:{lastClaimAtMs:job.startedAtMs,cycleSeconds:Math.max(1,(job.completesAtMs-job.startedAtMs)/1000)}}:undefined;
  },[visible,skillId,state,checkedAtMs]);
  if(forge)return <WorkshopSceneView model={forge.scene} clock={forge.clock} reduceMotion={state.settings.reduceMotion} style={style}/>;
  if(!visible||!activity)return null;
  return <WorkshopScene activity={activity} reduceMotion={state.settings.reduceMotion} working={working} style={style}/>;
}
