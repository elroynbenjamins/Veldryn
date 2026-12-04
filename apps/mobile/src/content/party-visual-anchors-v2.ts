/** Presentation positions for ordered party and enemy rosters.
 * Stable slot order is supplied by the host; never reorder by HP or effects.
 */
import type {ReplayActorAnchorV2} from './replay-cue-visuals-v2';
export function partyVisualAnchorsV2(players:readonly string[],enemies:readonly string[]):readonly ReplayActorAnchorV2[]|null{
 if(!Array.isArray(players)||!Array.isArray(enemies)||players.length<1||players.length>4||enemies.length<1||enemies.length>4)return null;
 const ids=[...players,...enemies];
 if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)return null;
 const side=(rows:readonly string[],enemy:boolean)=>rows.map((id,i)=>{
  const n=rows.length;
  const x=n>2?(i%2===0?.14:.36):.25;
  const y=n===1?.5:n===2?(i===0?.27:.73):i<2?.27:.73;
  return {id,x:enemy?1-x:x,y};
 });
 return [...side(players,false),...side(enemies,true)];
}
