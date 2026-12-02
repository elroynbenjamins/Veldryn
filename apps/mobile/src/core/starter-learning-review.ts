/** Hidden presentation contract only. Inputs must be projected from the same
 * authenticated character snapshot and canonical released content by a future
 * host adapter. This does not authorize actions or predict combat safety.
 */
import {CLASSES} from '../content/classes';

type Scope={accountId:string;characterId:string;revision:number};
type Evidence<T>=Scope&{value:T};
type ActionState='idle'|'running'|'claimable'|'pending'|'failed';
type CombatEvidence={
 classId:string;
 actionState:ActionState;
 targetAvailable:boolean;
 foodConfigured:boolean;
 carriedHealingFood:number;
 queuedHealingFood:number;
 recoveryAvailable:boolean;
};
type UpgradeEvidence={
 equippedUpgrade:boolean;
 ownedEquippableUpgrade:boolean;
 recipeAvailable:boolean;
 recipeAffordable:boolean;
 missingMaterials:boolean;
 reachableMaterialSource:boolean;
 craftState:ActionState;
};
const token=(v:unknown)=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
const validScope=(s:Scope)=>!!s&&token(s.accountId)&&token(s.characterId)&&Number.isSafeInteger(s.revision)&&s.revision>=0;
const matches=<T>(scope:Scope,e:Evidence<T>|undefined):e is Evidence<T>=>validScope(scope)&&!!e&&e.accountId===scope.accountId&&e.characterId===scope.characterId&&e.revision===scope.revision&&!!e.value;
const count=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const bools=(...values:unknown[])=>values.every(v=>typeof v==='boolean');
const action=(s:unknown):s is ActionState=>['idle','running','claimable','pending','failed'].includes(s as ActionState);
export type StarterCombatGuideId='review_pending'|'collect_hunt'|'hunt_running'|'recover_hunt'|'configure_food'|'replenish_food'|'food_unavailable'|'choose_available_hunt'|'review_hunt';
export type StarterUpgradeGuideId='review_pending'|'claim_craft'|'craft_running'|'recover_craft'|'upgrade_equipped'|'equip_owned_upgrade'|'review_recipe'|'find_materials'|'review_other_sources';
const result=<T extends string>(id:T)=>({id,authorizesAction:false as const,grantsReward:false as const});
export function starterCombatGuideReview(scope:Scope,e?:Evidence<CombatEvidence>):{id:StarterCombatGuideId;role?:'Tank'|'Damage'|'Support';authorizesAction:false;grantsReward:false}{
 if(!matches(scope,e))return result('review_pending' as const);
 const v=e.value,role=CLASSES.find(c=>c.id===v.classId)?.role;
 if(!role||!action(v.actionState)||!bools(v.targetAvailable,v.foodConfigured,v.recoveryAvailable)||!count(v.carriedHealingFood)||!count(v.queuedHealingFood)||v.queuedHealingFood>v.carriedHealingFood||(!v.foodConfigured&&v.queuedHealingFood>0))return result('review_pending' as const);
 let id:StarterCombatGuideId;
 switch(v.actionState){
 case 'pending':id='review_pending';break;
 case 'claimable':id='collect_hunt';break;
 case 'running':id='hunt_running';break;
 case 'failed':id='recover_hunt';break;
 default:
  if(v.queuedHealingFood===0){
   if(v.carriedHealingFood>0)id='configure_food';
   else id=v.recoveryAvailable?'replenish_food':'food_unavailable';
  }else id=v.targetAvailable?'review_hunt':'choose_available_hunt';
 }
 return {...result(id),role};
}
export function starterUpgradeGuideReview(scope:Scope,e?:Evidence<UpgradeEvidence>){
 if(!matches(scope,e))return result('review_pending' as const);
 const v=e.value;
 if(!action(v.craftState)||!bools(v.equippedUpgrade,v.ownedEquippableUpgrade,v.recipeAvailable,v.recipeAffordable,v.missingMaterials,v.reachableMaterialSource)||(v.recipeAffordable&&(!v.recipeAvailable||v.missingMaterials)))return result('review_pending' as const);
 let id:StarterUpgradeGuideId;
 switch(v.craftState){
 case 'pending':id='review_pending';break;
 case 'claimable':id='claim_craft';break;
 case 'running':id='craft_running';break;
 case 'failed':id='recover_craft';break;
 default:
  if(v.equippedUpgrade)id='upgrade_equipped';
  else if(v.ownedEquippableUpgrade)id='equip_owned_upgrade';
  else if(v.recipeAvailable&&v.recipeAffordable)id='review_recipe';
  else if(v.recipeAvailable&&v.missingMaterials&&v.reachableMaterialSource)id='find_materials';
  else id='review_other_sources';
 }
 return result(id);
}
