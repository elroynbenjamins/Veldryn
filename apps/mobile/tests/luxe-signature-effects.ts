import type {GameState} from '../src/core/types';
import {WARDROBE_LABELS,type WardrobeCategory} from '../src/core/profile-wardrobe';
import {NEW_ULTRA_LUXE_WARDROBE,appendOwnedUltraLuxeWardrobe,candidateShowcase,canonicalLuxeEffect,newUltraLuxePatchAllowed,standaloneLuxeEffect,wardrobeRowsOnOffer,wornProfileEffect} from '../src/core/ultra-luxe-owned-wardrobe';
import {wardrobeCollectionLabel,wardrobeVisualTier} from '../src/components/profile/wardrobe-visual-tiers';
import {profileText} from '../src/i18n/profile';
// As in the app: the panel loads this module too, and it brings the tables that translate "Effects".
import '../src/i18n/content-text';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};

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
// "No effect" saves an empty effect, which the complete pair shows as its own effect: it is not offered there.
for(const set of NEW_ULTRA_LUXE_WARDROBE){
 const none={kind:'effect' as const,id:'',name:'No effect',group:'Starter',unlocked:true,equipped:false,clear:true},own={...none,id:set.effectId,clear:undefined},noPet={...none,kind:'pet' as const};
 const pair={scene:set.ids.background,frame:set.ids.border};
 ok(wardrobeRowsOnOffer([none,own,noPet],pair).map(row=>row.kind+row.id).join()===['effect'+set.effectId,'pet'].join(),'a complete pair offers its own effect and No Pet, but not No effect');
 for(const apart of [{...pair,frame:''},{...pair,scene:'asterfall-night'}])ok(wardrobeRowsOnOffer([none,own,noPet],apart).length===3,'without the complete pair the effect can be turned off');
}
// Every sentence of the Look tab that is written in the panel itself is translated, status messages included.
const panel=fs.readFileSync('src/components/profile/ProfileLookPanel.tsx','utf8');
ok(panel.includes('wardrobeRowsOnOffer(category?.rows??[],live)')&&panel.includes("chip==='effect'&&luxeSignatureEffect(live.scene,live.frame)"),'the grid leaves the tile out and says why');
const written=[...panel.matchAll(/'([A-Z][^'\n]* [^'\n]*[.…])'|profileText\(language,'([^'\n]+)'\)/g)].map(match=>match[1]??match[2]);
ok(new Set(written).size>=11,'the messages are found in the source: '+written.length);
for(const text of new Set([...written,...Object.values(WARDROBE_LABELS)]))for(const language of SUPPORTED_LANGUAGES.filter(id=>id!=='en'))ok(profileText(language,text)!==text,language+' has no translation: '+text);
console.log('PASS Luxe signature effects: listing, ownership, labels and saved form');
