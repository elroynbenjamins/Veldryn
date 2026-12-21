import type {GameState} from './types';
import {STANDARD_REWORK_TARGET_SETS} from './profile-standard-rework';
import {STANDARD_SET_BANNER_THEMES} from './standard-set-banner';

/** The solid name colour each standard animated set brings.
 *
 * Owning a set's frame is owning the set, so the frame decides who may wear the colour.
 * The server applies the same rule when a name style is saved and when it is shown to
 * other players; this list only mirrors it and grants nothing. */
export interface StandardSetNameColor{setKey:string;setName:string;borderId:string;color:string}
export const STANDARD_SET_NAME_COLORS:readonly StandardSetNameColor[]=STANDARD_REWORK_TARGET_SETS.map(row=>{
 const theme=STANDARD_SET_BANNER_THEMES[row.borderId];
 if(!theme)throw new Error('standard_set_name_color_missing:'+row.setKey);
 return {setKey:row.setKey,setName:row.setName,borderId:row.borderId,color:theme.accent.toUpperCase()};
});
export function standardSetNameColor(setKey:string){return STANDARD_SET_NAME_COLORS.find(row=>row.setKey===setKey)?.color;}
/** The set colours this account may wear, in catalogue order. */
export function ownedStandardSetNameColors(state:GameState):readonly StandardSetNameColor[]{
 const owned=state.account.unlockedProfileBorderIds??[];
 return STANDARD_SET_NAME_COLORS.filter(row=>owned.includes(row.borderId));
}
export function ownsStandardSetNameColor(state:GameState,color:string|undefined){
 const hex=(color??'').trim().toUpperCase();
 return ownedStandardSetNameColors(state).some(row=>row.color===hex);
}
