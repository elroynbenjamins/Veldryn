/** Presentation positions for ordered party and enemy rosters.
 * Stable slot order is supplied by the host; never reorder by HP or effects.
 */
import type {ReplayActorAnchorV2} from './replay-cue-visuals-v2';
export function partyVisualAnchorsV2(players:readonly string[],enemies:readonly string[]):readonly ReplayActorAnchorV2[]|null{
 if(!Array.isArray(players)||!Array.isArray(enemies)||players.length<1||players.length>4||enemies.length<1||enemies.length>4)return null;
 const ids=[...players,...enemies];
 if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)return null;
 // Portrait-first: one centered row per team, with stable roster order.
 // Four slots fit across the width; no horizontal battle lanes.
 const side=(rows:readonly string[],enemy:boolean)=>rows.map((id,i)=>({
  id,x:.5+(i-(rows.length-1)/2)*.24,y:enemy?.23:.77,
 }));
 return [...side(players,false),...side(enemies,true)];
}
