import type {GameState} from '../src/core/types';
import type {WardrobeCategory} from '../src/core/profile-wardrobe';
import {NEW_ULTRA_LUXE_WARDROBE,appendOwnedUltraLuxeWardrobe,candidateShowcase,canonicalLuxeEffect,newUltraLuxePatchAllowed,standaloneLuxeEffect,wornProfileEffect} from '../src/core/ultra-luxe-owned-wardrobe';
import {wardrobeCollectionLabel,wardrobeVisualTier} from '../src/components/profile/wardrobe-visual-tiers';

function ok(value:unknown,message:string){if(!value)throw new Error(message);}
for(const set of NEW_ULTRA_LUXE_WARDROBE){
 const state=(effects:string[],hero:Record<string,string>={})=>({character:{id:'c',classId:'IRONWARDEN',...hero},account:{unlockedProfileBackgroundIds:[set.ids.background],unlockedProfileBorderIds:[set.ids.border],unlockedProfileEffectIds:effects,unlockedTitleIds:[]}}) as unknown as GameState;
 const scope={accountId:'a',characterId:'c'},grant={accountId:'a',collectionIds:[set.id]},none={accountId:'a',collectionIds:[]};
 const categories:WardrobeCategory[]=[{kind:'effect',label:'Effects',rows:[],owned:0,total:0}];
 const rows=(s:GameState,g=grant)=>appendOwnedUltraLuxeWardrobe(categories,s,scope,g)[0].rows;
 const owned=state([set.effectId]),row=rows(owned)[0];
 ok(row?.id===set.effectId&&row.unlocked&&!row.equipped,'owned signature effect is listed');
 ok(!rows(state([])).length&&!rows(owned,none).length,'no row without both the unlock and the verified collection');
 ok(wardrobeVisualTier(row)==='premium'&&wardrobeCollectionLabel(row)?.collection===set.name,'effect names its Luxe set');
 ok(newUltraLuxePatchAllowed(owned,scope,grant,{effect:set.effectId}),'owner may equip');
 ok(!newUltraLuxePatchAllowed(owned,scope,none,{effect:set.effectId})&&!newUltraLuxePatchAllowed(state([]),scope,grant,{effect:set.effectId}),'others may not');
 const pair={icon:'i',scene:set.ids.background,frame:set.ids.border,effect:'',pet:'',title:'t'};
 ok(wornProfileEffect(pair)===set.effectId,'complete pair shows its implicit effect as worn');
 ok(rows(state([set.effectId],{profileBackgroundId:set.ids.background,profileBorderId:set.ids.border}))[0].equipped,'and the tile agrees');
 ok(canonicalLuxeEffect({...pair,effect:set.effectId}).effect==='','pair saves the form the full-set readback expects');
 const apart={...pair,scene:'asterfall-night',effect:set.effectId};
 ok(canonicalLuxeEffect(apart)===apart,'an effect worn on its own keeps its id');
 ok(canonicalLuxeEffect({...pair,effect:'effect_nightreaver'}).effect==='effect_nightreaver','other effects are untouched');
 ok(standaloneLuxeEffect(set.effectId,[set.id])===set.id&&!standaloneLuxeEffect(set.effectId,[])&&!standaloneLuxeEffect('effect_nightreaver',[set.id]),'standalone art needs a verified collection');
 const look={background:set.ids.background,border:set.ids.border,displayedBadges:[]};
 ok(candidateShowcase({...look,effect:set.effectId},[set.id])?.id===set.id&&!candidateShowcase({...look,effect:'effect_nightreaver'},[set.id]),'showcase accepts only its own effect');
}
console.log('PASS Luxe signature effects: listing, ownership, labels and saved form');
