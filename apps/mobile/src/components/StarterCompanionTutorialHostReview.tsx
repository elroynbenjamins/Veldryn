/** Review host. The owning shell supplies confirmed state and an accepted navigation
 * result. Do not mount against legacy navigation or optimistic state. */
import {StarterCompanionHandoffReview} from './StarterCompanionHandoffReview';
import {starterHandoffReview} from '../core/starter-companion-handoff-review';
import type {GameCommand} from '../core/game-commands';
import {useStarterHandoffPreferenceReview} from '../storage/use-starter-handoff-preference-review';
export type StarterTutorialDestination='combat'|'scouting';
export function StarterCompanionTutorialHostReview(props:Omit<Parameters<typeof starterHandoffReview>[0],'introAcknowledged'>&{
 onCommand:(command:GameCommand)=>Promise<void>;
 navigate:(destination:StarterTutorialDestination)=>boolean;
}){
 const preference=useStarterHandoffPreferenceReview(props.scope,props.enabled);
 if(!preference.ready)return null;
 const input={...props,introAcknowledged:preference.acknowledged===true};
 const view=starterHandoffReview(input);
 if(view.kind==='hidden')return null;
 return <StarterCompanionHandoffReview key={JSON.stringify([props.scope.accountId,props.scope.characterId])} {...input}
  onCommand={props.onCommand}
  onOpenCombat={()=>{if(view.kind==='introduce'&&view.equipped)props.navigate('combat');}}
  onContinueScouting={()=>{if(view.kind==='introduce'&&props.navigate('scouting'))preference.acknowledge();}}
 />;
}
