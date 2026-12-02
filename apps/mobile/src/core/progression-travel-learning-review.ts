/** Review-only teaching projection. No imports from unreleased branches,
 * no runtime mount, no local time or quest/permission/reward mutation.
 * The future host must supply an authenticated, same-snapshot projection
 * from the canonical progression, travel, scouting and feature services.
 */
type Scope={accountId:string;characterId:string;revision:number};
type Evidence<T>=Scope&{value:T};
const token=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
const revision=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const validScope=(s:Scope)=>!!s&&token(s.accountId)&&token(s.characterId)&&revision(s.revision);
const matches=<T>(s:Scope,e:Evidence<T>|undefined):e is Evidence<T>=>validScope(s)&&!!e&&e.accountId===s.accountId&&e.characterId===s.characterId&&e.revision===s.revision&&!!e.value;
const level=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=1&&v<=100;
const view=<T extends string>(id:T)=>({id,authorizesAction:false as const,grantsReward:false as const});
type ProgressionEvidence={overallLevel:number;combatLevel:number;masteryLevel:number;masterySkillId:'class_combat';abilityAvailable:boolean;skillPointAvailable:boolean};
export function progressionLearningReview(scope:Scope,e?:Evidence<ProgressionEvidence>){
 if(!matches(scope,e))return view('progression_unavailable');
 const v=e.value;
 if(!level(v.overallLevel)||!level(v.combatLevel)||!level(v.masteryLevel)||v.masterySkillId!=='class_combat'||typeof v.abilityAvailable!=='boolean'||typeof v.skillPointAvailable!=='boolean')return view('progression_unavailable');
 return {...view('explain_progression'),overallLevel:v.overallLevel,combatLevel:v.combatLevel,masteryLevel:v.masteryLevel,masterySkillId:v.masterySkillId,showAbilityGuide:v.abilityAvailable,showSkillTreeGuide:v.skillPointAvailable};
}
type TravelEvidence={mode:'legacy'|'scouting2';questId:string;questStatus:'locked'|'active'|'complete'|'claimed';routeId:string;travel:'available'|'locked'|'arrived'|'unknown';scouting:'not_required'|'available'|'running'|'claimable'|'pending'|'other_character_busy'|'discovered'|'unavailable';assignmentId?:string};
export function travelLearningReview(scope:Scope,e?:Evidence<TravelEvidence>){
 if(!matches(scope,e))return view('travel_review_pending');
 const v=e.value;
 if(!['legacy','scouting2'].includes(v.mode)||!token(v.questId)||!token(v.routeId)||!['locked','active','complete','claimed'].includes(v.questStatus)||!['available','locked','arrived','unknown'].includes(v.travel)||!['not_required','available','running','claimable','pending','other_character_busy','discovered','unavailable'].includes(v.scouting))return view('travel_review_pending');
 if(v.questStatus==='locked'||v.questStatus==='claimed')return view('no_active_travel_objective');
 if(v.questStatus==='complete')return {...view('review_quest_claim'),questId:v.questId};
 if(v.scouting==='pending')return view('travel_review_pending');
 if(v.scouting==='other_character_busy')return view('review_account_scouting_slot');
 if(v.scouting==='running'||v.scouting==='claimable'){
  if(!token(v.assignmentId))return view('travel_review_pending');
  return {...view(v.scouting==='running'?'view_scouting_assignment':'review_scouting_report'),mode:v.mode,routeId:v.routeId,assignmentId:v.assignmentId};
 }
 if(v.travel==='unknown')return view('travel_review_pending');
 // A canonically available background assignment does not itself grant travel.
 if(v.mode==='scouting2'&&v.scouting==='available')return {...view('review_scout_dispatch'),routeId:v.routeId};
 if(v.travel==='locked')return view('review_travel_requirements');
 if(v.travel==='available')return {...view('review_travel'),routeId:v.routeId};
 if(v.scouting==='available')return {...view('review_legacy_exploration'),routeId:v.routeId};
 if(v.scouting==='discovered'||v.scouting==='not_required')return {...view('review_current_objective'),questId:v.questId};
 return view('review_scouting_requirements');
}
/** Only pre-2.1 baseline features. Later content requires a separately reviewed
 * release-specific catalog, not a local version comparison or arbitrary ID.
 */
export const STARTER_FEATURE_GUIDES=['faith','pets','companions','loadouts','guild','party','dungeons'] as const;
type FeatureId=typeof STARTER_FEATURE_GUIDES[number];
type FeatureEvidence={features:readonly {id:string;released:boolean;unlocked:boolean;routeAvailable:boolean}[]};
export function featureLearningReview(scope:Scope,e:Evidence<FeatureEvidence>|undefined,acknowledged:readonly string[]=[]){
 if(!matches(scope,e)||!Array.isArray(e.value.features))return [];
 const rows=e.value.features;
 if(rows.some(r=>!r||!token(r.id)||typeof r.released!=='boolean'||typeof r.unlocked!=='boolean'||typeof r.routeAvailable!=='boolean')||new Set(rows.map(r=>r.id)).size!==rows.length)return [];
 return STARTER_FEATURE_GUIDES.filter(id=>rows.some(r=>r.id===id&&r.released&&r.unlocked&&r.routeAvailable)).map((id:FeatureId)=>({...view(id),automaticPromptEligible:!acknowledged.includes(id)}));
}
