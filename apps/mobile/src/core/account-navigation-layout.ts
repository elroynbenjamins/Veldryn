import {earlyFeatureLockReason} from './feature-unlocks';
import type {GameState} from './types';

export const ACCOUNT_LAYOUTS=['glyph','tiles','dropdown'] as const;
export type AccountLayout=typeof ACCOUNT_LAYOUTS[number];
export const DEFAULT_ACCOUNT_LAYOUT:AccountLayout='glyph';
export function normalizeAccountLayout(value:unknown):AccountLayout{
 return ACCOUNT_LAYOUTS.includes(value as AccountLayout)?value as AccountLayout:DEFAULT_ACCOUNT_LAYOUT;
}
/** Only visibility on the Account hub; actual feature entry/permission rules are unchanged. */
// First published regular dungeon: EXP_001 Rootbound Vault is Level 10 in
// server/coop/dungeon-entry-policy.ts and the in-game guide.
// feature-unlocks.DUNGEON_UNLOCK_LEVEL=25 is the separate leaderboard group, not entry.
export const ACCOUNT_DUNGEON_REVEAL_LEVEL=10;
export const PROGRESSIVE_ACCOUNT_DESTINATIONS=['DailySupplies','AccountBonuses','Companions','Friends','Recruitment','MasteryHall','Guild','Rankings','Party','Dungeon'] as const;
export type ProgressiveAccountDestination=typeof PROGRESSIVE_ACCOUNT_DESTINATIONS[number];
export function accountNavigationLocks(state:GameState):Partial<Record<ProgressiveAccountDestination,string>>{
 const entries=PROGRESSIVE_ACCOUNT_DESTINATIONS.flatMap(id=>{
  // A new character cannot hide Dungeons once another character earned access.
  // The actual dungeon screen still applies the current character's own requirement.
  const reason=id==='Dungeon'?(Math.max(state.character?.level??0,...(state.otherCharacters??[]).map(row=>row.character?.level??0))<ACCOUNT_DUNGEON_REVEAL_LEVEL?'Reach Level '+ACCOUNT_DUNGEON_REVEAL_LEVEL+'.':''):earlyFeatureLockReason(state,id);
  return reason?[[id,reason] as const]:[];
 });
 return Object.fromEntries(entries);
}
export function accountLayoutPresentation(choice:AccountLayout,width:number,fontScale:number,language:string){
 // Never squeeze captions or long translated labels into fixed-height glyph cells.
 if(choice==='dropdown')return 'dropdown';
 if(width<350||fontScale>=1.6)return 'rows';
 if(choice==='tiles'||fontScale>=1.2||(language==='de'&&width<=380)||width<375)return 'tiles';
 return 'glyph';
}
/** Initial observation seeds silently. Persisted observations are only for
 * notifications, never for overriding actual feature access or hiding earned content. */
export function accountNavigationReveal(previous:readonly ProgressiveAccountDestination[]|null,available:readonly ProgressiveAccountDestination[]){
 const known=new Set(previous??[]);
 const newDestinations=previous===null?[]:available.filter(id=>!known.has(id));
 for(const id of available)known.add(id);
 return {seen:PROGRESSIVE_ACCOUNT_DESTINATIONS.filter(id=>known.has(id)),newDestinations};
}
