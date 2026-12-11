import {createCharacter,newGame} from '../src/core/game';
import {profileAnimatedCosmeticsEnabled,profileCosmeticsTester,PROFILE_COSMETICS_TESTER_ENTITLEMENT} from '../src/core/profile-cosmetic-access';
import {PREMIUM_PROFILE_COSMETICS} from '../src/core/profile-premium-cosmetics';
import {PROFILE_ALL_EFFECTS} from '../src/core/profile-effects';
import {profileWardrobe,wardrobeAnimatedSetPiece,wardrobeDisplaySections,type WardrobeRow} from '../src/core/profile-wardrobe';
import {CELESTIAL_IDS} from '../src/core/ascendant-cosmetics';
import {DRACONIC_IDS} from '../src/core/draconic-showcase-layout';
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
equal(PREMIUM_PROFILE_COSMETICS.length,4,'four Ascendant tester collections are modeled');
for(const set of PREMIUM_PROFILE_COSMETICS){
 ok(PROFILE_ALL_EFFECTS.some(row=>row.id===set.effectId&&row.borderId===set.borderId),set.name+' is in the hidden effect/border catalog');
 ok(backgroundAssetSource.includes('id:'+JSON.stringify(set.backgroundId))||backgroundAssetSource.includes("id:'"+set.backgroundId+"'"),set.name+' tester background is registered');
 ok(!!profileCosmeticRuntimeByBorder.get(set.borderId)&&!!profileCosmeticRuntimeByEffect.get(set.effectId),set.name+' has a responsive native animation fallback');
 ok(String(set.borderId)!==String(set.fallbackBorderId)&&String(set.backgroundId)!==String(set.fallbackBackgroundId),set.name+' ownership ids never reuse fallback identities');
 ok(COLLECTIBLE_PLAYER_BADGE_IDS.includes(set.badgeId as never),set.name+' Ascendant badge is a server-owned collectible badge');
}
const categories=profileWardrobe(state,{scenes:[],frames:[],effects:[]});
ok(!categories.some(row=>row.kind==='effect'),'tester without owned effects does not see Effects');
console.log('PASS: hidden tester entitlement exposes standard and Ascendant profile cosmetics without releasing the Store');


/** Both granted premium IDs and the original private showcase IDs must resolve
 * to the same actual native art, without treating either as an ownership alias. */
const petArt=fs.readFileSync('src/theme/pet-art.ts','utf8');
const frameArt=fs.readFileSync('src/theme/profile-border-assets.ts','utf8');
const lookPanel=fs.readFileSync('src/components/profile/ProfileLookPanel.tsx','utf8');
const stage=fs.readFileSync('src/components/profile/ProfileStage.tsx','utf8');
for(const set of PREMIUM_PROFILE_COSMETICS.slice(0,2)){
 const celestial=set.id==='celestial-sovereign';
 ok(backgroundAssetSource.split('\n').some(line=>line.includes(set.backgroundId)&&line.includes((celestial?'celestial':'draconic')+'.scene.background')),set.name+' granted background uses actual showcase art');
 ok(frameArt.split('\n').some(line=>line.includes(set.borderId)&&line.includes(celestial?'celestial_border_standard.webp':'draconic.standardBorder')),set.name+' granted frame uses actual showcase art');
}
ok(lookPanel.includes('new Set([...profileBorderSourceById.keys(),...PROFILE_ALL_EFFECTS.map'), 'art registry aliases must not duplicate frame rows');
ok(lookPanel.includes('row.clear?profileT(language,"Solo")'), 'only the explicit no-pet choice may say Solo');
ok(stage.includes('borderArt?.border??directFrame??'), 'customization preview must prefer actual frame art over runtime fallback');


// Sectioning is a presentation-only partition: never manufacture hidden rows or change ownership.
const row=(kind:WardrobeRow['kind'],id:string,unlocked=true,clear=false):WardrobeRow=>({kind,id,name:id,group:'Fixture',unlocked,equipped:false,clear});
for(const set of PREMIUM_PROFILE_COSMETICS){
 for(const piece of [row('scene',set.backgroundId),row('frame',set.borderId),row('effect',set.effectId)])ok(wardrobeAnimatedSetPiece(piece),set.name+' animated set piece '+piece.kind);
 for(const fallback of [row('scene',set.fallbackBackgroundId),row('frame',set.fallbackBorderId)])ok(!wardrobeAnimatedSetPiece(fallback),'ordinary fallback artwork is not labeled animated');
}
for(const ids of [CELESTIAL_IDS,DRACONIC_IDS]){
 ok(wardrobeAnimatedSetPiece(row('scene',ids.background)),'private scene alias is grouped');
 ok(wardrobeAnimatedSetPiece(row('frame',ids.border)),'private frame alias is grouped');
}
for(const effect of PROFILE_ALL_EFFECTS){
 ok(wardrobeAnimatedSetPiece(row('frame',effect.borderId)),'animated border definition is grouped');
 ok(wardrobeAnimatedSetPiece(row('effect',effect.id)),'animated effect definition is grouped');
}
const ordinary=row('frame','frame_gloamward'),clear=row('frame','',true,true),locked=row('frame',PREMIUM_PROFILE_COSMETICS[0].borderId,false);
const partition=wardrobeDisplaySections([clear,locked,ordinary]);
equal(partition.standard.length,2,'standard section preserves clear and ordinary rows');
equal(partition.standard[0],clear,'clear remains first');
equal(partition.standard[1],ordinary,'ordinary row identity is preserved');
equal(partition.animated[0],locked,'animated row identity and locked state are preserved');
equal(partition.animated[0].unlocked,false,'partition does not unlock an item');
equal(wardrobeDisplaySections([ordinary]).animated.length,0,'no animated items means no animated section');
ok(lookPanel.includes('sections.animated.length>0?')&&lookPanel.includes('profileT(language,"Animated sets")'),'inline divider appears only for visible animated rows');

// Revoking the test entitlement must block current private pieces even if their
// Exact ownership is sufficient without the old tester entitlement.
import {privateAnimatedProfileAccess} from '../src/core/profile-cosmetic-access';
import {canUseProfileCosmetic} from '../src/core/profile-cosmetics';
import {canUseProfileEffect} from '../src/core/profile-effects';
import {executeGameCommand} from '../src/core/game-commands';
import {canUseProfileIcon} from '../src/core/profile-icons';
import {PROFILE_COSMETIC_PORTRAITS} from '../src/core/profile-cosmetic-icons';
import {STANDARD_REWORK_REPLACEMENTS} from '../src/core/profile-standard-rework';
const revoked={...state,account:{...state.account,entitlements:{...state.account.entitlements,profile_cosmetics_tester_v1:false},unlockedProfileBorderIds:PROFILE_ALL_EFFECTS.map(r=>r.borderId),unlockedProfileEffectIds:PROFILE_ALL_EFFECTS.map(r=>r.id),unlockedProfileBackgroundIds:[...PREMIUM_PROFILE_COSMETICS.map(r=>r.backgroundId),'bg_veilbreak'],unlockedProfileIconIds:PROFILE_COSMETIC_PORTRAITS.map(r=>r.id)}};
for(const r of PROFILE_ALL_EFFECTS){
 ok(canUseProfileCosmetic(revoked,'border',r.borderId)&&canUseProfileEffect(revoked,r.id),'owned frame and effect permitted without tester');
 for(const args of [{profileBorderId:r.borderId},{profileEffectId:r.id}]){executeGameCommand(revoked,{type:'profile',args},0);let denied=false;try{executeGameCommand(state,{type:'profile',args},0);}catch(e){denied=String(e).includes('cosmetic_not_owned');}ok(denied,'shared command rejects unowned piece even for tester');}
}
for(const r of PREMIUM_PROFILE_COSMETICS)ok(canUseProfileCosmetic(revoked,'background',r.backgroundId),'owned Luxe scene allowed');
for(const r of PROFILE_COSMETIC_PORTRAITS)ok(canUseProfileIcon(revoked,r.id),'owned portrait allowed');
for(const r of STANDARD_REWORK_REPLACEMENTS){for(const id of [r.sceneId,r.borderId,r.effectId])ok(privateAnimatedProfileAccess(revoked,id),'owned replacement available');for(const id of r.iconIds)ok(!privateAnimatedProfileAccess(revoked,id),'unowned replacement portrait denied');}
ok(canUseProfileCosmetic(revoked,'background','bg_veilbreak'),'ordinary owned scene unaffected');
ok(privateAnimatedProfileAccess(revoked,'frame_gloamward')&&privateAnimatedProfileAccess(revoked,'guild-border-royal'),'ordinary reward namespaces unaffected');
console.log('PASS private animated selection requires exact account ownership, not tester access');
