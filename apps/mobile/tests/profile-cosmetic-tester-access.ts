import {createCharacter,newGame} from '../src/core/game';
import {profileAnimatedCosmeticsEnabled,profileCosmeticsTester,PROFILE_COSMETICS_TESTER_ENTITLEMENT} from '../src/core/profile-cosmetic-access';
import {PROFILE_ALL_EFFECTS} from '../src/core/profile-effects';
import {profileWardrobe,wardrobeAnimatedSetPiece,wardrobeDisplaySections,type WardrobeRow} from '../src/core/profile-wardrobe';
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
const backgroundAssetSource=fs.readFileSync('src/theme/profile-background-assets.ts','utf8');
import {profileCosmeticRuntimeByBorder,profileCosmeticRuntimeByEffect} from '../src/theme/profile-cosmetic-runtime-v1';
import {COLLECTIBLE_PLAYER_BADGE_IDS} from '../src/core/player-badges';

function fail(message:string):never{throw new Error(message)}
function ok(value:unknown,message:string){if(!value)fail(message)}
function equal(actual:unknown,expected:unknown,message:string){if(actual!==expected)fail(message+': expected '+String(expected)+', got '+String(actual))}
let state=createCharacter(newGame(0),'IRONWARDEN','Cosmetics Tester');
ok(!profileCosmeticsTester(state),'fresh accounts are not cosmetics testers');
ok(!profileAnimatedCosmeticsEnabled(state),'unreleased animations stay disabled for normal accounts');
state={...state,account:{...state.account,entitlements:{...(state.account.entitlements??{}),[PROFILE_COSMETICS_TESTER_ENTITLEMENT]:true}}};
ok(profileCosmeticsTester(state),'tester entitlement is account-scoped');
ok(!profileAnimatedCosmeticsEnabled(state),'tester entitlement alone does not unlock animation rendering');
const DELETED_PIECES=[['frame','premium:celestial-sovereign:crown-of-cosmos'],['effect','premium:celestial-sovereign:celestial-alignment'],['scene','premium:celestial-sovereign:astral-sanctum'],['frame','premium:abyssal-majesty:crown-of-the-depths'],['effect','premium:abyssal-majesty:call-of-the-deep'],['scene','premium:abyssal-majesty:forgotten-abyss'],['frame','ascendant-celestial-crown-of-the-cosmos'],['scene','ascendant-celestial-astral-sanctum'],['frame','ascendant-abyssal-crown-of-the-depths'],['scene','ascendant-abyssal-forgotten-abyss'],['frame','cosmetic:gloamward:arcane-frame'],['effect','effect_gloamward_wisps'],['scene','cosmetic:gloamward:scene']] as const;
for(const [,id] of DELETED_PIECES){
 ok(!PROFILE_ALL_EFFECTS.some(row=>String(row.id)===id||String(row.borderId)===id),id+' is no longer in the effect/border catalog');
 ok(!backgroundAssetSource.includes(id),id+' has no registered background');
 ok(!profileCosmeticRuntimeByBorder.get(id)&&!profileCosmeticRuntimeByEffect.get(id),id+' has no animation runtime');
}
for(const badge of ['ascendant_sovereign_of_stars','ascendant_monarch_of_deep'])ok(!(COLLECTIBLE_PLAYER_BADGE_IDS as readonly string[]).includes(badge),badge+' is no longer a collectible badge');
const categories=profileWardrobe(state,{scenes:[],frames:[],effects:[]});
ok(!categories.some(row=>row.kind==='effect'),'tester without owned effects does not see Effects');
console.log('PASS: no unowned cosmetic disclosure through the historical tester entitlement');


/** Both granted premium IDs and the original private showcase IDs must resolve
 * to the same actual native art, without treating either as an ownership alias. */
const petArt=fs.readFileSync('src/theme/pet-art.ts','utf8');
const frameArt=fs.readFileSync('src/theme/profile-border-assets.ts','utf8');
const lookPanel=fs.readFileSync('src/components/profile/ProfileLookPanel.tsx','utf8');
const stage=fs.readFileSync('src/components/profile/ProfileStage.tsx','utf8');
ok(!/celestial|abyssal|cosmetic:gloamward/.test(frameArt),'deleted set frames are not registered as art');
ok(lookPanel.includes('new Set([...profileBorderSourceById.keys(),...PROFILE_ALL_EFFECTS.map'), 'art registry aliases must not duplicate frame rows');
ok(lookPanel.includes('row.clear?profileT(language,"Solo")'), 'only the explicit no-pet choice may say Solo');
ok(stage.includes('borderArt?.border??directFrame??'), 'customization preview must prefer actual frame art over runtime fallback');


// Sectioning is a presentation-only partition: never manufacture hidden rows or change ownership.
const row=(kind:WardrobeRow['kind'],id:string,unlocked=true,clear=false):WardrobeRow=>({kind,id,name:id,group:'Fixture',unlocked,equipped:false,clear});
for(const [kind,id] of DELETED_PIECES)ok(!wardrobeAnimatedSetPiece(row(kind,id)),'a deleted set piece is an ordinary unknown row, never an animated one: '+id);
for(const effect of PROFILE_ALL_EFFECTS){
 ok(wardrobeAnimatedSetPiece(row('frame',effect.borderId)),'animated border definition is grouped');
 ok(wardrobeAnimatedSetPiece(row('effect',effect.id)),'animated effect definition is grouped');
}
const ordinary=row('frame','frame_gloamward'),clear=row('frame','',true,true),locked=row('frame',PROFILE_ALL_EFFECTS[0].borderId,false);
const partition=wardrobeDisplaySections([clear,locked,ordinary]);
equal(partition.standard.length,2,'standard section preserves clear and ordinary rows');
equal(partition.standard[0],clear,'clear remains first');
equal(partition.standard[1],ordinary,'ordinary row identity is preserved');
equal(partition.animated[0],locked,'animated row identity and locked state are preserved');
equal(partition.animated[0].unlocked,false,'partition does not unlock an item');
equal(wardrobeDisplaySections([ordinary]).animated.length,0,'no animated items means no animated section');
ok(lookPanel.includes('sections.animated.length>0?')&&lookPanel.includes('profileT(language,"Animated sets")'),'inline divider appears only for visible animated rows');

// Exact ownership is sufficient without the old tester entitlement.
import {privateAnimatedProfileAccess} from '../src/core/profile-cosmetic-access';
import {canUseProfileCosmetic} from '../src/core/profile-cosmetics';
import {canUseProfileEffect} from '../src/core/profile-effects';
import {executeGameCommand} from '../src/core/game-commands';
import {canUseProfileIcon} from '../src/core/profile-icons';
import {PROFILE_COSMETIC_PORTRAITS} from '../src/core/profile-cosmetic-icons';
import {STANDARD_REWORK_REPLACEMENTS} from '../src/core/profile-standard-rework';
const revoked={...state,account:{...state.account,entitlements:{...state.account.entitlements,profile_cosmetics_tester_v1:false},unlockedProfileBorderIds:PROFILE_ALL_EFFECTS.map(r=>r.borderId),unlockedProfileEffectIds:PROFILE_ALL_EFFECTS.map(r=>r.id),unlockedProfileBackgroundIds:['bg_veilbreak'],unlockedProfileIconIds:PROFILE_COSMETIC_PORTRAITS.map(r=>r.id)}};
for(const r of PROFILE_ALL_EFFECTS){
 ok(canUseProfileCosmetic(revoked,'border',r.borderId)&&canUseProfileEffect(revoked,r.id),'owned frame and effect permitted without tester');
 for(const args of [{profileBorderId:r.borderId},{profileEffectId:r.id}]){executeGameCommand(revoked,{type:'profile',args},0);let denied=false;try{executeGameCommand(state,{type:'profile',args},0);}catch(e){denied=String(e).includes('cosmetic_not_owned');}ok(denied,'shared command rejects unowned piece even for tester');}
}
for(const r of PROFILE_COSMETIC_PORTRAITS)ok(canUseProfileIcon(revoked,r.id),'owned portrait allowed');
for(const r of STANDARD_REWORK_REPLACEMENTS){for(const id of [r.sceneId,r.borderId,r.effectId])ok(privateAnimatedProfileAccess(revoked,id),'owned replacement available');for(const id of r.iconIds)ok(!privateAnimatedProfileAccess(revoked,id),'unowned replacement portrait denied');}
ok(canUseProfileCosmetic(revoked,'background','bg_veilbreak'),'ordinary owned scene unaffected');
ok(privateAnimatedProfileAccess(revoked,'frame_gloamward')&&privateAnimatedProfileAccess(revoked,'guild-border-royal'),'ordinary reward namespaces unaffected');
console.log('PASS private animated selection requires exact account ownership, not tester access');
