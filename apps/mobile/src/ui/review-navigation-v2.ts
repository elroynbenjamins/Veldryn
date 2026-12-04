import type {PrimaryDestinationV2,ShellContextV2} from './shell-directory-v2';
import type {GuidanceTargetV2} from '../core/contextual-guidance-v2';
export type ReviewRouteV2={home:boolean;active:PrimaryDestinationV2;section:string;detail:string|null;query:string;context:ShellContextV2;dungeonMode:'solo'|'seasonal';shopPhase:'active'|'claiming';cue:GuidanceTargetV2|null;scrollY:number};
export function pushReviewRouteV2(history:readonly ReviewRouteV2[],current:ReviewRouteV2,next:ReviewRouteV2){
 const same=(a:ReviewRouteV2,b:ReviewRouteV2)=>a.home===b.home&&a.active===b.active&&a.section===b.section&&a.detail===b.detail&&a.query===b.query&&a.context===b.context&&a.dungeonMode===b.dungeonMode&&a.shopPhase===b.shopPhase;
 return same(current,next)?history:[...history,current].slice(-24);
}
export function popReviewRouteV2(history:readonly ReviewRouteV2[]){
 return {route:history[history.length-1],history:history.slice(0,-1)};
}
