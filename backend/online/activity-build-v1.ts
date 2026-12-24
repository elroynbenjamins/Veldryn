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
 * never refuses a fight.
 *
 * IMPORTANT: `state` must have been read from `public.online_game_states` by the server.
 */
import {resolveActivityLoadoutRoute} from '../../apps/mobile/src/core/activity-loadout-routing';
import {applyCharacterLoadoutFull,characterLoadoutSlotCount,normalizeCharacterLoadouts} from '../../apps/mobile/src/core/character-loadouts';
import type {ActivityLoadoutCategory,GameState} from '../../apps/mobile/src/core/types';

export interface ActivityBuildV1{readonly state:GameState;readonly presetId:string|null;readonly name:string|null;}
export function activityBuildStateV1(state:GameState,activity:ActivityLoadoutCategory):ActivityBuildV1{
 const character=state?.character;
 const worn:ActivityBuildV1={state,presetId:null,name:null};
 if(!character?.activityLoadoutAutoSwitch||!character.activityLoadoutBindings?.length)return worn;
 try{
  const slotCount=characterLoadoutSlotCount(state);
  const presets=normalizeCharacterLoadouts(character.savedLoadouts,character.classId,slotCount);
  const route=resolveActivityLoadoutRoute({slotCount,autoSwitch:true,activity,bindings:character.activityLoadoutBindings,
   availablePresets:presets.map(preset=>({id:preset.id,slotIndex:preset.slotIndex}))});
  if(route.decision!=='candidate'||!route.presetId)return worn;
  // The loadout rules refuse a change during combat; this is a projection, so the ongoing activity is set aside and put back.
  const dressed=applyCharacterLoadoutFull({...structuredClone(state),activity:null},route.presetId);
  return {state:{...dressed,activity:state.activity},presetId:route.presetId,
   name:(presets.find(preset=>preset.id===route.presetId)?.name??'').trim().slice(0,24)||null};
 }catch{return worn;}
}
