/**
 * Applying the build a player has bound to an activity.
 *
 * This sits below both playability and game so either can reach it. Keeping it
 * with transitionActivity instead would have made game and playability import
 * each other, and the queue advance lives in game.
 */
import {GATHERING} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import type {ActivityLoadoutCategory,GameState} from './types';
import {applyCharacterLoadoutFull,characterLoadoutSlotCount,normalizeCharacterLoadouts} from './character-loadouts';
import {resolveActivityLoadoutRoute} from './activity-loadout-routing';

/** Herbalism nodes are checked first: they are gathering nodes too, and the
 * generic lookup would report their underlying skill instead. */
export function resolveActivityLoadoutCategory(next:{kind:'combat'|'gathering';id:string}):ActivityLoadoutCategory|undefined{
 if(next.kind==='combat')return 'combat';
 if(HERB_NODES.some(row=>row.id===next.id))return 'herbalism';
 const node=GATHERING.find(row=>row.id===next.id);
 return node?node.skillId as ActivityLoadoutCategory:undefined;
}

/**
 * Applies the build bound to an activity category, when the player has
 * auto-switch on and has bound one. Returns the state unchanged when
 * auto-switch is off, nothing is bound, or a fight is already underway — gear
 * cannot change mid-combat, and a boss attempt should not fail over it.
 */
export function applyBoundActivityLoadout(state:GameState,category:ActivityLoadoutCategory):GameState{
 if(!state.character?.activityLoadoutAutoSwitch||state.activity?.kind==='combat')return state;
 const slotCount=characterLoadoutSlotCount(state);
 const presets=normalizeCharacterLoadouts(state.character.savedLoadouts,state.character.classId,slotCount);
 const route=resolveActivityLoadoutRoute({slotCount,autoSwitch:true,activity:category,
  bindings:state.character.activityLoadoutBindings??[],
  availablePresets:presets.map(p=>({id:p.id,slotIndex:p.slotIndex}))});
 if(route.decision==='candidate'&&route.presetId)return applyCharacterLoadoutFull(state,route.presetId);
 if(route.decision==='locked'||route.decision==='missing')
  throw new Error(`Assigned ${category} loadout is ${route.decision}. Review its saved equipment before starting.`);
 return state;
}

/**
 * The same switch for a queued activity. The queue starts activities directly
 * rather than through transitionActivity, so without this a build bound to
 * mining applied when the player tapped the node and not when the queue
 * reached it, which is the case where they are least able to set it by hand.
 *
 * Kinds with no category of their own, such as crafting or faith, keep
 * whatever is equipped. A bound build that is locked or missing throws, as it
 * does elsewhere, which pauses the queue with the reason rather than running
 * the activity in the wrong gear.
 */
export function applyQueuedActivityLoadout(state:GameState,next:{kind:string;targetId:string}):GameState{
 if(next.kind!=='combat'&&next.kind!=='gathering')return state;
 const category=resolveActivityLoadoutCategory({kind:next.kind,id:next.targetId});
 return category?applyBoundActivityLoadout(state,category):state;
}
