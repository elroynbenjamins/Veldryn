/** Review-only composition seam; NOT an authenticated transport.
 * The future host binds current account/session and obtains each projection
 * from the canonical service. No commands, raw local timers or legacy V2 copy.
 */
import {firstSessionObjectiveReview} from './first-session-objective-review';
import type {FirstSessionTutorialHost} from './first-session-tutorial';
import {starterCombatGuideReview,starterUpgradeGuideReview} from './starter-learning-review';
import {starterUpgradePathReview} from './starter-upgrade-path-review';
import {progressionLearningReview,travelLearningReview,featureLearningReview} from './progression-travel-learning-review';
import {returningTourReview,type ReturningTourEvidence,type ReturningTourScope} from './returning-tour-review';
import {selectGlobalPopup,type GlobalPopupCandidates} from './global-popup-priority';

type Scope=ReturningTourScope;
type Bound<T>=Scope&{value:T};
type ValueOf<F extends (...args:any[])=>any>=NonNullable<Parameters<F>[1]> extends {value:infer T}?T:never;
type QuestEvidence={questId:string;status:'active'|'complete';progress:number;required:number};
export type TutorialReviewSnapshot=Scope&{
 mode:'legacy'|'v2';
 coordinatedReleaseReady:boolean;
 legacy?:Bound<FirstSessionTutorialHost>;
 objective?:Bound<QuestEvidence>;
 combat?:Bound<ValueOf<typeof starterCombatGuideReview>>;
 upgrade?:Bound<ValueOf<typeof starterUpgradeGuideReview>>;
 upgradePath?:Bound<ValueOf<typeof starterUpgradePathReview>>;
 progression?:Bound<ValueOf<typeof progressionLearningReview>>;
 travel?:Bound<ValueOf<typeof travelLearningReview>>;
 features?:Bound<ValueOf<typeof featureLearningReview>>;
 returning?:ReturningTourEvidence;
};
type Preferences={legacyAcknowledged?:readonly string[];featureAcknowledged?:readonly string[];returning?:unknown};
const id=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
const valid=(s:Scope)=>!!s&&id(s.accountId)&&id(s.characterId)&&Number.isSafeInteger(s.revision)&&s.revision>=0;
const same=(s:Scope,e:Scope|undefined)=>valid(s)&&!!e&&e.accountId===s.accountId&&e.characterId===s.characterId&&e.revision===s.revision;
const bound=<T>(s:Scope,e:Bound<T>|undefined):Bound<T>|undefined=>same(s,e)&&e?.value?e:undefined;
export function composeTutorialReview(scope:Scope,snapshot:TutorialReviewSnapshot|undefined,preferences:Preferences={},popup:GlobalPopupCandidates={}){
 if(!snapshot||!same(scope,snapshot))return null;
 const flags={authorizesAction:false as const,grantsReward:false as const,mayMountLive:false as const};
 if(snapshot.mode==='legacy'){
  const legacy=bound(scope,snapshot.legacy);
  const objective=legacy?firstSessionObjectiveReview(legacy.value,preferences.legacyAcknowledged):undefined;
  return {mode:'legacy' as const,objective,automaticPopup:selectGlobalPopup({...popup,firstSession:!!objective?.automaticPrompt}),...flags};
 }
 if(snapshot.mode!=='v2'||snapshot.coordinatedReleaseReady!==true)return null;
 const q=bound(scope,snapshot.objective)?.value;
 const objective=q&&id(q.questId)&&['active','complete'].includes(q.status)&&Number.isSafeInteger(q.progress)&&q.progress>=0&&Number.isSafeInteger(q.required)&&q.required>0&&q.progress<=q.required?{...q}:undefined;
 // Never fall back to the legacy quest selector: its copy contains legacy gates.
 const combat=starterCombatGuideReview(scope,bound(scope,snapshot.combat));
 const upgrade=starterUpgradeGuideReview(scope,bound(scope,snapshot.upgrade));
 const upgradePath=starterUpgradePathReview(scope,bound(scope,snapshot.upgradePath));
 const progression=progressionLearningReview(scope,bound(scope,snapshot.progression));
 const travelEvidence=bound(scope,snapshot.travel);
 const travel=travelLearningReview(scope,objective&&travelEvidence?.value.questId===objective.questId&&travelEvidence.value.questStatus===objective.status?travelEvidence:undefined);
 const features=featureLearningReview(scope,bound(scope,snapshot.features),preferences.featureAcknowledged);
 const returning=returningTourReview(scope,snapshot.returning,preferences.returning);
 // A V2 guidance consumer must explicitly opt in; no synthetic automatic modal
 // or arbitrary route choice is introduced by this composition seam.
 return {mode:'v2' as const,objective,combat,upgrade,upgradePath,progression,travel,features,returning,automaticPopup:selectGlobalPopup({...popup,firstSession:false}),...flags};
}
