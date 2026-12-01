/** Preserve hidden preset metadata without activating any blessing or pet.
 * Current character Faith remains legacy until the runtime is reconciled. */
import {FAITH_BLESSING_GROUPS,faithBlessingDef,type FaithBlessingGroup} from '../content/faith';
export type ActivityLoadoutFaithGroup=Exclude<FaithBlessingGroup,'events'>;
export type ActivityLoadoutSelections={
 readonly petId?:string|null;
 readonly faithSelections?:Partial<Record<ActivityLoadoutFaithGroup,string>>;
};
export const ACTIVITY_LOADOUT_FAITH_GROUPS=['combat','gathering','production','experience'] as const;
export function isActivityLoadoutFaithGroup(value:string):value is ActivityLoadoutFaithGroup{
 return ACTIVITY_LOADOUT_FAITH_GROUPS.some(group=>group===value);
}
export function activityLoadoutBlessingMatchesGroup(group:ActivityLoadoutFaithGroup,id:string){
 const blessing=faithBlessingDef(id);
 return !!blessing&&FAITH_BLESSING_GROUPS.some(row=>row.id===group&&row.families.includes(blessing.family));
}
export function normalizeSavedActivitySelections(raw:unknown):ActivityLoadoutSelections{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
 const source=raw as Record<string,unknown>,pet=source.petId,faith=source.faithSelections;
 const petField=pet===null||typeof pet==='string'&&pet.trim().length>0&&pet.length<=180?{petId:pet}:{};
 if(!faith||typeof faith!=='object'||Array.isArray(faith))return petField;
 const selections:Partial<Record<ActivityLoadoutFaithGroup,string>>={};
 for(const [group,id] of Object.entries(faith)){
  if(isActivityLoadoutFaithGroup(group)&&typeof id==='string'&&activityLoadoutBlessingMatchesGroup(group,id))selections[group]=id;
 }
 return {...petField,faithSelections:selections};
}
