import {ULTRA_LUXE_GRADIENTS,ultraLuxeGradient,STANDARD_SET_NAME_STYLES,standardSetNameStyle,type UltraLuxeGradientId} from '../core/ultra-luxe-name-gradients';
import type {PlayerNameStylePreference} from '../core/player-name-style';
import type {VerifiedFullSetNames} from '../core/ultra-luxe-full-set-name';
declare const process:{env:Record<string,string|undefined>};
/** Presentation and self-RPC readback only, not server authority. */
export const sixLuxeNamesEnabled=typeof process!=='undefined'&&process.env.EXPO_PUBLIC_ULTRA_LUXE_FULL_SET==='true';
export function normalizeLuxeNameReadback(raw:unknown,accountId:string,allSix=sixLuxeNamesEnabled):VerifiedFullSetNames|undefined{
 if(!raw||typeof raw!=='object'||!accountId)return undefined;
 const row=raw as {accountId?:unknown;ownedIds?:unknown;selectedId?:unknown};
 if(row.accountId!==accountId||!Array.isArray(row.ownedIds))return undefined;
 const owned:unknown[]=row.ownedIds;
 const standardIds=STANDARD_SET_NAME_STYLES.filter(p=>owned.includes(p.id)).map(p=>p.id);
 // Without the Luxe gate no Luxe name style is projected, whatever the payload lists.
 const luxeIds=allSix?ULTRA_LUXE_GRADIENTS.filter(p=>owned.includes(p.id)).map(p=>p.id):[];
 const ids=[...luxeIds,...standardIds];
 if(!allSix&&!standardIds.length)return {accountId,ownedIds:ids,selectedId:null};
 // A non-null unknown or unowned selection is malformed, never coerce it to
 // a valid compare-and-set expectation.
 if(row.selectedId!==null&&!ids.some(id=>id===row.selectedId))return undefined;
 return {accountId,ownedIds:ids,selectedId:ids.find(id=>id===row.selectedId)??null};
}
export function verifiedLuxeNameReadbackStyle(verified:VerifiedFullSetNames|undefined):PlayerNameStylePreference|undefined{
 if(!verified?.selectedId||!verified.ownedIds.includes(verified.selectedId))return undefined;
 const luxePreset=ultraLuxeGradient(verified.selectedId);
 if(luxePreset)return {mode:'gradient',gradientColors:[...luxePreset.colors],animation:'flow'};
 const stdPreset=standardSetNameStyle(verified.selectedId);
 if(stdPreset)return {mode:'solid',solidColor:stdPreset.color,animation:'none'};
 return undefined;
}
export function ownedLuxePickerPresets(ids:readonly string[],allSix=sixLuxeNamesEnabled){
 const luxe=allSix?ULTRA_LUXE_GRADIENTS.filter(p=>ids.includes(p.id)):[];
 const std=STANDARD_SET_NAME_STYLES.filter(p=>ids.includes(p.id)).map(p=>({id:p.id,name:p.name,colors:[p.color] as readonly string[],motion:'solid' as const}));
 return [...luxe,...std];
}
export type {UltraLuxeGradientId};
