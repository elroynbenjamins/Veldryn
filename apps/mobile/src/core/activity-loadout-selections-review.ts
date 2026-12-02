/** Non-mutating selection review for an inactive preset. This deliberately
 * cannot apply grouped bonuses until the combined Faith runtime is ready. */
import type {GameState} from './types';
import {faithBlessingDef} from '../content/faith';
import {COLLECTIBLES} from '../content/collectibles';
import {selectCollectible} from './collectibles';
import {faithLevel} from './faith';
import {activityLoadoutBlessingMatchesGroup,isActivityLoadoutFaithGroup,type ActivityLoadoutSelections,type ActivityLoadoutFaithGroup} from './activity-loadout-selection-storage';
export type {ActivityLoadoutSelections} from './activity-loadout-selection-storage';
export function validateActivityLoadoutSelectionsReview(state:GameState,raw:ActivityLoadoutSelections,nowMs:number):ActivityLoadoutSelections{
 if(!state.character||!raw||typeof raw!=='object'||Array.isArray(raw)||!Number.isSafeInteger(nowMs)||nowMs<0)throw Error('loadout_invalid_selection');
 const pet=raw.petId;
 if(pet!==undefined){
  if(pet!==null&&(typeof pet!=='string'||!COLLECTIBLES.some(row=>row.id===pet&&row.kind==='pet')))throw Error('loadout_unknown_pet');
  // Existing selector checks real ownership and feature unlock. Do not retain
  // its returned projection. A null selection is just saved metadata.
  if(pet!==null)selectCollectible(state,'pet',pet);
 }
 const faith=raw.faithSelections;
 const petField=pet!==undefined?{petId:pet}:{};
 if(faith===undefined)return petField;
 if(!faith||typeof faith!=='object'||Array.isArray(faith))throw Error('loadout_invalid_faith');
 const selected:Partial<Record<ActivityLoadoutFaithGroup,string>>={};
 const level=faithLevel(state);
 for(const [group,id] of Object.entries(faith)){
  if(!isActivityLoadoutFaithGroup(group)||typeof id!=='string')throw Error('loadout_invalid_faith_group');
  const blessing=faithBlessingDef(id);
  if(!blessing||!activityLoadoutBlessingMatchesGroup(group,id)||blessing.level>level)throw Error('loadout_locked_faith');
  selected[group]=id;
 }
 return {...petField,faithSelections:selected};
}
