/** The dungeons and tiers a scoped Leaderboard can be pointed at.
 *
 * Dungeon names are content the co-op server owns, not something this client
 * can invent, so the options are whatever the Dungeon browser last listed for
 * this player. The cache lives for the session only: it is repopulated every
 * time the player opens Dungeons, and an empty cache makes the Fastest Clear
 * board say so rather than offering made-up names or a board with no subject. */
export interface DungeonScopeOption{
  /** The expedition id the server scores by, e.g. EXP_001. */
  id:string;
  /** The dungeon's own display name, as the co-op catalogue gave it. */
  name:string;
  /** Tiers this dungeon offers, ascending. Only 1-5 are scoreable. */
  tiers:readonly number[];
}
let cached:readonly DungeonScopeOption[]=[];
/** Called by the Dungeon browser with the catalogue it just rendered. */
export function rememberDungeonScopes(
  dungeons:readonly {id?:unknown;name?:unknown;difficulties?:unknown;tierMinLevels?:unknown}[],
):void{
  const next:DungeonScopeOption[]=[];
  for(const dungeon of dungeons){
    const id=typeof dungeon.id==='string'?dungeon.id:'';
    const name=typeof dungeon.name==='string'?dungeon.name.trim():'';
    if(!/^[A-Z][A-Z0-9_]{2,31}$/.test(id)||!name)continue;
    // Either way of describing tiers is the catalogue's own; a dungeon that
    // describes none is left out rather than given a guessed set.
    const declared=Array.isArray(dungeon.difficulties)?dungeon.difficulties
      :dungeon.tierMinLevels&&typeof dungeon.tierMinLevels==='object'
        ? Object.keys(dungeon.tierMinLevels as Record<string,unknown>).map(Number)
        : [];
    const tiers=[...new Set(declared.filter(
      (tier):tier is number=>Number.isSafeInteger(tier)&&tier>=1&&tier<=5))].sort((a,b)=>a-b);
    if(!tiers.length)continue;
    if(next.some(row=>row.id===id))continue;
    next.push({id,name,tiers});
  }
  // A browse that returned nothing (an offline tab, a failed request) must not
  // erase options the player could use a moment ago.
  if(next.length)cached=next;
}
export function dungeonScopeOptions():readonly DungeonScopeOption[]{return cached;}
/** Test seam: the cache is module state, so a suite must be able to clear it. */
export function forgetDungeonScopes():void{cached=[];}
