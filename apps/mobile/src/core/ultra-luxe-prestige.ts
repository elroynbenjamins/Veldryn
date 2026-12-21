import type {GameState} from './types';

/** These assets are private, cosmetic-only account grants. A crest is not a badge. */
export const ULTRA_LUXE_ICONS=[
 {id:'ascendant-sakura-enchantment-portrait-female',name:'Sakura Enchantment (Female)'},
 {id:'ascendant-sakura-enchantment-portrait-male',name:'Sakura Enchantment (Male)'},
 {id:'ascendant-stormforged-sovereign-portrait-female',name:'Stormforged Sovereign (Female)'},
 {id:'ascendant-stormforged-sovereign-portrait-male',name:'Stormforged Sovereign (Male)'},
] as const;
export function isUltraLuxeIcon(id:string){return ULTRA_LUXE_ICONS.some(row=>row.id===id);}
export function ownedUltraLuxeIcons(state:GameState){
 const owned=new Set(state.account.unlockedProfileIconIds??[]);
 return ULTRA_LUXE_ICONS.filter(row=>owned.has(row.id));
}
