/**
 * The build a player assigned to an activity, as the server fights it.
 *
 *   save  ->  the active character dressed in the build bound to this activity  ->  the fight's loadout
 *
 * Used where the SERVER compiles the character: dungeons and World Bosses. Nothing is written. The fight reads the
 * result and the save keeps what the character wears, so a character that is busy elsewhere is not re-equipped under
 * its own feet. The build is applied by the game's own loadout rules: gear, food, companion, pet and blessings. A
 * piece the account no longer holds is skipped and that slot keeps what is worn. With automatic switching off,
 * nothing assigned, or a build that cannot be applied at all, the character fights as it stands — an assignment
 * never refuses a fight. `problem` says why an assigned build was not used, or only in part, so a screen can tell
 * the player; it changes nothing about the fight.
 *
 * IMPORTANT: `state` must have been read from `public.online_game_states` by the server.
 */
import {resolveActivityLoadoutRoute} from '../../apps/mobile/src/core/activity-loadout-routing';
import {applyCharacterLoadoutFullWithReport,characterLoadoutSlotCount,normalizeCharacterLoadouts} from '../../apps/mobile/src/core/character-loadouts';
import type {ActivityLoadoutCategory,GameState} from '../../apps/mobile/src/core/types';

/** `missing`: the assigned build was deleted or its slot is locked. `unusable`: it could not be put on. `incomplete`: some of its items are gone. */
export type ActivityBuildProblemV1='missing'|'unusable'|'incomplete';
export interface ActivityBuildV1{readonly state:GameState;readonly presetId:string|null;readonly name:string|null;readonly problem?:ActivityBuildProblemV1;}
export function activityBuildStateV1(state:GameState,activity:ActivityLoadoutCategory):ActivityBuildV1{
 const character=state?.character;
 const worn:ActivityBuildV1={state,presetId:null,name:null};
 if(!character?.activityLoadoutAutoSwitch||!character.activityLoadoutBindings?.length)return worn;
 try{
  const slotCount=characterLoadoutSlotCount(state);
  const presets=normalizeCharacterLoadouts(character.savedLoadouts,character.classId,slotCount);
  const route=resolveActivityLoadoutRoute({slotCount,autoSwitch:true,activity,bindings:character.activityLoadoutBindings,
   availablePresets:presets.map(preset=>({id:preset.id,slotIndex:preset.slotIndex}))});
  if(route.decision==='missing'||route.decision==='locked')return {...worn,problem:'missing'};
  if(route.decision!=='candidate'||!route.presetId)return worn;
  // The loadout rules refuse a change during combat; this is a projection, so the ongoing activity is set aside and put back.
  const {state:dressed,skipped}=applyCharacterLoadoutFullWithReport({...structuredClone(state),activity:null},route.presetId);
  const chosen=presets.find(preset=>preset.id===route.presetId);
  // Food runs out in ordinary play and does not make a build incomplete.
  return {...(skipped.some(id=>id!==chosen?.foodId)?{problem:'incomplete' as const}:{}),state:{...dressed,activity:state.activity},presetId:route.presetId,
   name:(chosen?.name??'').trim().slice(0,24)||null};
 }catch{return {...worn,problem:'unusable'};}
}
