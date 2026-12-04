import {useMemo} from 'react';
import type {StyleProp,ViewStyle} from 'react-native';
import type {GameState} from '../core/types';
import {offlineCapBreakdown,previewActivityReward} from '../core/game';
import {workshopSceneModel} from '../core/workshop-scene';
import {bucketedMs} from '../core/use-delayed-busy';
import {WorkshopScene} from './WorkshopScene';

/**
 * The workshop scene for the batch the player is crafting right now, or nothing.
 * `skillId` limits it to one skill so a skill page only shows its own batch.
 * The crafter keeps working only while the batch can still progress.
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
  if(!visible||!activity)return null;
  return <WorkshopScene activity={activity} reduceMotion={state.settings.reduceMotion} working={working} style={style}/>;
}
