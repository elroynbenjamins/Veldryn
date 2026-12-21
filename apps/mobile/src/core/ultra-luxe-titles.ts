import type {GameState} from './types';

/** Private title grants, separate from scene/frame and badge selections. */
export const ULTRA_LUXE_TITLES:readonly {id:string;name:string;color:string;lightColor:string}[]=[];
export type UltraLuxeTitleId=string;
export function ultraLuxeTitleById(id:unknown){return ULTRA_LUXE_TITLES.find(row=>row.id===id);}
export function ownedUltraLuxeTitles(state:GameState){return ULTRA_LUXE_TITLES.filter(row=>state.account.unlockedTitleIds?.includes(row.id));}
export function ownedUltraLuxeTitleColor(state:GameState,title:string|undefined,dark=true){
 const def=ownedUltraLuxeTitles(state).find(row=>row.name===title);
 return def?(dark?def.color:def.lightColor):undefined;
}
/** Only consume the server's explicit verified title ID; arbitrary text never proves a grant. */
export function verifiedUltraLuxeTitleColor(title:string|undefined,verifiedId:unknown,dark=true){
 const def=ultraLuxeTitleById(verifiedId);
 return def&&def.name===title?(dark?def.color:def.lightColor):undefined;
}
