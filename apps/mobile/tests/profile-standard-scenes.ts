import {createCharacter,newGame} from '../src/core/game';
import {STANDARD_SET_SCENES,standardSetScene} from '../src/core/profile-standard-scenes';
import {canUseProfileCosmetic,profileCosmeticReleased} from '../src/core/profile-cosmetics';
import {collectibleCatalogForState,collectionBonusBreakdown} from '../src/core/collectibles';
import {WAVE2_SETS} from '../src/core/profile-cosmetic-wave2';
function ok(value:unknown,message:string){if(!value)throw new Error(message);}

ok(STANDARD_SET_SCENES.length===5,'one matching scene per standard animated set');
ok(new Set(STANDARD_SET_SCENES.map(row=>row.sceneId)).size===STANDARD_SET_SCENES.length,'distinct scene IDs');
for(const set of WAVE2_SETS)ok(STANDARD_SET_SCENES.some(row=>row.borderId===set.borderId),'wave 2 set has a scene slot: '+set.id);
ok(standardSetScene('bg_forest_sanctum')===null&&standardSetScene(undefined)===null,'ordinary backgrounds are not set scenes');

const base=createCharacter(newGame(0),'IRONWARDEN','Scene Test');
const catalog=collectibleCatalogForState(base);
for(const row of STANDARD_SET_SCENES){
 ok(!catalog.some(entry=>entry.id===row.sceneId),'scene is not a collectible with a bonus: '+row.sceneId);
 ok(!canUseProfileCosmetic(base,'background',row.sceneId),'scene locked without its frame: '+row.setKey);
 ok(!profileCosmeticReleased(base,'background',row.sceneId),'unowned scene stays undiscoverable: '+row.setKey);
 const owner={...base,account:{...base.account,entitlements:{...base.account.entitlements,profile_cosmetics_tester_v1:true},unlockedProfileBorderIds:[row.borderId],unlockedProfileBackgroundIds:[]}};
 ok(canUseProfileCosmetic(owner,'background',row.sceneId),'owning the frame owns the scene: '+row.setKey);
 ok(profileCosmeticReleased(owner,'background',row.sceneId),'owned scene is released to its owner: '+row.setKey);
 for(const other of STANDARD_SET_SCENES.filter(o=>o.sceneId!==row.sceneId))ok(!canUseProfileCosmetic(owner,'background',other.sceneId),'no cross-set scene access');
 ok(JSON.stringify(collectionBonusBreakdown(owner))===JSON.stringify(collectionBonusBreakdown({...owner,account:{...owner.account,unlockedProfileBorderIds:[]}})),'set ownership adds no collection bonus: '+row.setKey);
}
console.log('PASS standard set scenes: frame-derived ownership, art-gated, pure cosmetic');


// Target rework must not change any current ownership or grant rules before cutover.
import {STANDARD_REWORK_TARGET_SETS,STANDARD_REWORK_REPLACEMENTS,STANDARD_REWORK_RETAINED_KEYS} from '../src/core/profile-standard-rework';
import {DELETED_PROFILE_COSMETIC_IDS,DELETED_PROFILE_COSMETIC_SET_IDS} from '../src/core/deleted-profile-cosmetics';
import {profileEffectDefinition,profileAnimatedBorderDefinition} from '../src/core/profile-effects';
import {PROFILE_COSMETIC_PORTRAITS} from '../src/core/profile-cosmetic-icons';
ok(STANDARD_REWORK_TARGET_SETS.length===8,'approved rework has exactly eight target sets');
ok(new Set(STANDARD_REWORK_TARGET_SETS.map(row=>row.setKey)).size===8,'target identities unique');
ok(new Set(STANDARD_REWORK_TARGET_SETS.map(row=>row.backgroundFile)).size===8,'one distinct uploaded background per target');
for(const key of STANDARD_REWORK_RETAINED_KEYS){
 const old=STANDARD_SET_SCENES.find(row=>row.setKey===key),target=STANDARD_REWORK_TARGET_SETS.find(row=>row.setKey===key);
 ok(old&&target&&old.sceneId===target.sceneId&&old.borderId===target.borderId,'retained set keeps IDs: '+key);
}
for(const key of DELETED_PROFILE_COSMETIC_SET_IDS){
 ok(!STANDARD_SET_SCENES.some(row=>row.setKey===key),'deleted set has no scene registry row: '+key);
 ok(!STANDARD_REWORK_TARGET_SETS.some(row=>row.setKey===key),'deleted set excluded from target: '+key);
}
const reservedIds=STANDARD_REWORK_REPLACEMENTS.flatMap(row=>[row.sceneId,row.borderId,row.effectId,...row.iconIds]);
ok(new Set(reservedIds).size===15,'replacement piece IDs unique');
for(const row of STANDARD_REWORK_REPLACEMENTS){
 ok(row.ready&&standardSetScene(row.sceneId)?.borderId===row.borderId,'private scene registered');
 ok(profileEffectDefinition(row.effectId)&&profileAnimatedBorderDefinition(row.borderId),'private frame and effect registered');
 ok(row.iconIds.every(id=>!PROFILE_COSMETIC_PORTRAITS.some(p=>p.id===id)),'replacement portraits stay outside legacy catalogue');
 ok(!canUseProfileCosmetic(base,'background',row.sceneId),'pending background not granted to fresh player');
}
console.log('PASS standard rework target catalogue and legacy preservation fences');


// Owner review fixture: same ownership shape as the production owner, without
// embedding an account ID or granting anything from the client.
import {PROFILE_COSMETIC_WARDROBE_COLLECTIONS} from '../src/content/profile-cosmetic-store';
import {quickCosmeticSets} from '../src/core/profile-quick-set-equip';
const retainedCollections=PROFILE_COSMETIC_WARDROBE_COLLECTIONS.filter(row=>STANDARD_REWORK_RETAINED_KEYS.some(key=>key===row.id));
ok(retainedCollections.length===5,'all five retained collections resolve in current wardrobe');
const retainedOwner={...base,account:{...base.account,entitlements:{...base.account.entitlements,profile_cosmetics_tester_v1:true},unlockedProfileBorderIds:retainedCollections.map(row=>row.border.itemId),unlockedProfileEffectIds:retainedCollections.map(row=>row.effect.itemId),unlockedProfileIconIds:retainedCollections.flatMap(row=>[...row.set.iconIds])}};
const ownerChoices=quickCosmeticSets(retainedOwner);
for(const row of retainedCollections){
 const choices=ownerChoices.find(set=>set.id===row.id)?.choices;
 ok(choices?.length===2,'owner can quick-equip both portraits: '+row.id);
 ok(choices?.every(choice=>choice.patch.frame===row.border.itemId&&choice.patch.effect===row.effect.itemId&&row.set.iconIds.some(id=>id===choice.patch.icon)),'owner receives correct frame and effect: '+row.id);
}
const freshChoices=quickCosmeticSets(base);
ok(retainedCollections.every(row=>!freshChoices.some(set=>set.id===row.id)),'fresh unowned account does not see retained sets in quick equip');
ok(STANDARD_REWORK_REPLACEMENTS.every(row=>!ownerChoices.some(set=>set.id===row.setKey)),'unfinished replacements never appear in owner quick equip');
console.log('PASS retained owner quick-equip and pending replacement visibility');


// Every approved normal animated frame is present as a real image, not an
// unresolved Git LFS pointer. Pin the approved bytes independently of readiness.
import {readFileSync as readFrameAsset} from 'node:fs';
import {createHash as frameHash} from 'node:crypto';
const approvedFrames=[
 ['profile-borders/animated-frostbound-chime-v2.webp',1024,576,172350,'30c7f6974ebe33e3c491f2de1f08566b92a11fd46be562ec4b1639db5e0582fd'],
 ['profile-cosmetics-wave2/tideborne/pearlframe.png',768,432,215896,'f686705f9839766470b50f5f0240e1e2db7ff69add58c322ab423fe3f90ce778'],
 ['profile-borders/animated-briarbound-v2.webp',1024,576,187132,'96965b9afff0afca8858e6fee80f36fb6d37a50f8621c9e681b91ef879d7f32d'],
 ['profile-borders/animated-amberglass-loop-v2.webp',1024,576,184608,'b885364c55aeb470b430b04fa6c1d75aee4632895fa690eb4503c2c04e4b9f08'],
 ['profile-cosmetics-wave2/crimson-oath/oathguard.png',768,432,201683,'aa27ba858459e59f96c55598014d20a89be05ded47a06d3cf2e876eefd9b39e1'],
 ['profile-cosmetics-wave2/nightreaver/frame.png',768,432,206449,'95a0b4bffec6e9dec22e04cd1ab39c0e1f87cedcb75b6244fd5238b115f6d6fe'],
 ['profile-cosmetics-wave2/amethyst-sanctum/frame.png',768,432,205201,'6314549bccaff579abc686b3871333b3727c8e2e3673975cd0552a4d003b983f'],
 ['profile-cosmetics-wave2/sunforged-crown/frame.png',768,432,199363,'d05c3723bc66418c2826d76ab23d52bc771a392f6a48e40c90edfbe197da2868'],
] as const;
for(const [file,w,h,size,hash] of approvedFrames){
 const bytes=readFrameAsset('assets/'+file);
 const digest=frameHash('sha256').update(bytes).digest('hex');
 // Temporary exact-byte transition for the owner-uploaded stencil-safe refinement.
 // Every other frame retains its original single pinned hash.
 const refinedBriarbound=file==='profile-borders/animated-briarbound-v2.webp'&&bytes.length===229646&&digest==='e940d6d57174081704bab959f70febd153bfa9bc3dfd4f62e1805ca71dba2a74';
 ok((bytes.length===size&&digest===hash)||refinedBriarbound,'approved frame bytes: '+file);
 if(file.endsWith('.png')){
  ok(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&bytes.toString('ascii',12,16)==='IHDR','PNG signature: '+file);
  ok(bytes.readUInt32BE(16)===w&&bytes.readUInt32BE(20)===h&&bytes[25]===6,'RGBA PNG dimensions: '+file);
 }else{
  ok(bytes.toString('ascii',0,4)==='RIFF'&&bytes.readUInt32LE(4)+8===bytes.length&&bytes.toString('ascii',8,16)==='WEBPVP8L','lossless WebP header: '+file);
  const bits=bytes.readUInt32LE(21);
  ok(bytes[20]===0x2f&&1+(bits&0x3fff)===w&&1+((bits>>>14)&0x3fff)===h&&((bits>>>28)&1)===1,'alpha WebP dimensions: '+file);
 }
}
const localFrameRegistry=readFrameAsset('src/theme/profile-standard-replacement-frames.ts','utf8');
const localReview=readFrameAsset('src/dev/ProfileCosmeticsReview.tsx','utf8');
const publicRenderer=readFrameAsset('src/components/PublicProfileScene.tsx','utf8');
for(const row of STANDARD_REWORK_REPLACEMENTS){
 ok(localFrameRegistry.includes('profile-cosmetics-wave2/'+row.setKey+'/frame.png'),'candidate has dedicated reviewed art: '+row.setKey);
}
ok(localReview.includes('STANDARD_REWORK_FRAME_REVIEW.map')&&localReview.includes('borderSource:standardReworkFrameReview(set.borderId)'),'new frames selectable in developer preview');
ok(publicRenderer.includes('const review=__DEV__?reviewCosmetics:undefined;')&&publicRenderer.includes('review.borderSource??borderArt?.border'),'review artwork override is developer-only');
console.log('PASS eight approved frame assets and three isolated review routes, no live grants');

 // New scene assets must remain local review overrides until the authoritative
 // catalogue and complete matching bundles are certified together.
 // Full-bleed HD scene photography ships as lossy VP8: the 2026-12-19 artwork
 // pass re-encoded all six from the uploaded lossless masters (12.1 MB -> 2.0 MB)
 // to keep assets/card-backgrounds inside its reviewed 32 MB runtime budget.
 // Canvas sizes are unchanged, every pair is encoded the same way, and each
 // shipped byte stream stays pinned so later passes cannot drift one scene.
 const approvedScenes=[
  ['card-backgrounds/scene_nightreaver_wide_v2.webp',1672,941,180392,'bbfc7b5847097aefff59a17a77cd184db25d41a091169b86c91754c7bc64aaab'],
  ['card-backgrounds/scene_nightreaver_square_v2.webp',1254,1254,163432,'7fb94d5d929d7f5bcb80ebf97c2eb2f3edd715d96dc177d70d461853c3f77c7d'],
  ['card-backgrounds/scene_sunforged_crown_wide_v2.webp',1672,941,178256,'ecb0efb63a183b3dda145a5a7c296220abc65792cde38128519e85d974aa4d5f'],
  ['card-backgrounds/scene_sunforged_crown_square_v2.webp',1254,1254,181950,'cc3b57906d91ec0cdf18e0cbbb5b66a916ad9fb30bca4242b70c861aa890f8b2'],
  ['card-backgrounds/scene_amethyst_sanctum_wide_v2.webp',1672,941,149608,'73ccef177a3ec6fdefcd1bec0a1cac268f02cf5cd2aa756521a6a1982901692f'],
  ['card-backgrounds/scene_amethyst_sanctum_square_v2.webp',1254,1254,150690,'3dce4c7d534bbe8b21e99d946553a76ae99c2bc595f2fc3d67bc50a57da0c2a6'],
 ] as const;
 for(const [file,w,h,size,hash] of approvedScenes){
  const data=readFrameAsset('assets/'+file);
  ok(data.length===size&&data.toString('ascii',0,4)==='RIFF'&&data.readUInt32LE(4)+8===data.length&&data.toString('ascii',8,16)==='WEBPVP8 ','candidate scene is optimized lossy WebP: '+file);
  // Lossy VP8: 3-byte frame tag, 0x9d 0x01 0x2a sync code, then 14-bit w/h.
  ok(data.toString('hex',23,26)==='9d012a'&&(data.readUInt16LE(26)&0x3fff)===w&&(data.readUInt16LE(28)&0x3fff)===h,'candidate scene exact dimensions: '+file);
  if(hash)ok(frameHash('sha256').update(data).digest('hex')===hash,'uploaded approved scene bytes: '+file);
  ok(localFrameRegistry.includes(file),'candidate scene explicitly registered: '+file);
 }
 ok(!localFrameRegistry.includes('assets/profile-backgrounds/'),'replacement previews never use thumbnail fallback');
 ok((localFrameRegistry.match(/fullResolution:true/g)??[]).length===3,'all three replacement pairs are HD');
 ok(localReview.includes('backgroundSources:candidateScene?.sources'),'candidate background used by actual review renderer');
 ok(publicRenderer.includes('review?.backgroundSources?<CardBackground sources={review.backgroundSources}'),'scene override follows dev-only review gate');
 console.log('PASS candidate scene previews use uploaded art, not live release authorization');
 
// Candidate choreography is confined to the same DEV review override; never
// register pending effects in live lookup maps or grant readiness.
import {STANDARD_REWORK_MOTION_REVIEW} from '../src/dev/standard-rework-motion-review';
import {samplePresentedCosmeticTrack,samplePresentedCosmeticGlow,standardCosmeticTracks,standardTrackInterpolation,MOTION_STEPS} from '../src/core/profile-cosmetic-motion-v2';
import {profileCosmeticRuntimeByBorder,profileCosmeticRuntimeByEffect,usesArtworkGlowAnchors} from '../src/theme/profile-cosmetic-runtime-v1';
ok(STANDARD_REWORK_MOTION_REVIEW.length===3&&new Set(STANDARD_REWORK_MOTION_REVIEW.map(r=>r.motionProfile)).size===3,'distinct replacement motion identities');
for(const row of STANDARD_REWORK_MOTION_REVIEW){
 ok(profileCosmeticRuntimeByBorder.has(row.borderId)&&profileCosmeticRuntimeByEffect.has(row.effectId),'private candidate motion registered: '+row.collection);
 ok(usesArtworkGlowAnchors(row.motionProfile)&&row.glows.length===8&&row.tracks.length===5&&row.effectPeriodMs>=10800&&row.effectPeriodMs<=13200,'standard motion budget: '+row.collection);
 const tracks=standardCosmeticTracks(row.motionProfile,row.tracks);
 ok(tracks.length===7,'two signature tracks: '+row.collection);
 for(const [w,h] of [[104,72],[260,174],[340,205],[480,270]])for(const [i,t] of tracks.entries()){
  const sample=(f:number)=>samplePresentedCosmeticTrack(row.motionProfile,t,f,w,h,i);
  ok(JSON.stringify(sample(0))===JSON.stringify(sample(1)),'candidate loop closes: '+row.collection);
  const {inputRange,samples}=standardTrackInterpolation(row.motionProfile,t,w,h,i,sample);
  ok(inputRange.every((f,j)=>j===0||f>inputRange[j-1]),'strict candidate clock: '+row.collection);
  ok(samples.every(p=>Number.isFinite(p.opacity)&&p.opacity>=0&&p.opacity<=.88&&p.scale>=.68&&p.scale<=1&&p.x>=-1e-6&&p.y>=-1e-6&&p.x+p.width<=w+1e-6&&p.y+p.height<=h+1e-6),'candidate motion within scene: '+row.collection);
 }
 for(const g of row.glows){
  const sample=(f:number)=>samplePresentedCosmeticGlow(row.motionProfile,f,g.periodMs,g.phaseMs,g.peakOpacity,g.x,g.y);
  ok(JSON.stringify(sample(0))===JSON.stringify(sample(1)),'candidate glow loop closes');
  ok(MOTION_STEPS.every(f=>{const p=sample(f);return Number.isFinite(p.opacity)&&p.opacity>=0&&p.opacity<=g.peakOpacity&&p.scale>=.82&&p.scale<=1;}),'candidate glow bounded');
 }
}
ok(localReview.includes('borderRuntime:candidateMotion??')&&localReview.includes('effectRuntime:candidateMotion??'),'native review receives both candidate layers');
console.log('PASS three distinct replacement motion previews, bounded loops, no live grants');

// Exact uploaded Nightreaver assets: real transparent PNGs, all three unique
// illustrated sources in the candidate scene, and a dedicated static fallback.
const nightDir='assets/profile-cosmetics-wave2/nightreaver/';
const nightEffectFiles=[
 ['crescent-slash.png',64,64,4656,'f34276f19ff00426c4f0bab13363914b4bc982825228a471df1e33acdc180371'],
 ['spirit-wisp.png',64,64,4634,'5960c90461080067cde74834252bd6b4da72ebc2719960b41a49497a3d99cf84'],
 ['violet-petal.png',64,64,4751,'ca38e19bcef00e7a92959e7d75e13d6f5cfe4cc7f5bf94b0099da1cb6ad83de6'],
 ['static-effect.png',768,432,6802,'6d511fe63a62234fcab69f3bca0e5b974af0625787d6fcfd11687f57c637d704'],
] as const;
const nightEffectSource=readFrameAsset('src/theme/profile-standard-replacement-effects.ts','utf8');
for(const [file,w,h,size,hash] of nightEffectFiles){
 const data=readFrameAsset(nightDir+file);
 ok(data.length===size&&frameHash('sha256').update(data).digest('hex')===hash,'Nightreaver approved exact effect bytes: '+file);
 ok(data.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&data.toString('ascii',12,16)==='IHDR'&&data.readUInt32BE(16)===w&&data.readUInt32BE(20)===h&&data[24]===8&&data[25]===6,'Nightreaver RGBA dimensions: '+file);
 ok(nightEffectSource.includes('profile-cosmetics-wave2/nightreaver/'+file),'Nightreaver exact native art source: '+file);
}
ok(nightEffectSource.includes('const sources=[slash,petal,wisp,petal,wisp]')&&nightEffectSource.includes('tracks:runtime.tracks.map'),'all three original particle sprites use the authored five paths');
ok(localReview.includes('effectArt:candidateEffect??cosmeticArtByEffect.get(set.effectId)')&&publicRenderer.includes('effectArt?<ProfileSceneEffect art={effectArt}'),'bitmap review uses actual shared native effect renderer');
const sharedMotion=readFrameAsset('src/components/ProfileCosmeticMotion.tsx','utf8');
ok(sharedMotion.includes('source={art.staticEffect}')&&sharedMotion.includes('ambientParticle(art.motionProfile,i)??t.source'),'native animated and reduced-motion bitmap paths');
ok(readFrameAsset('src/theme/profile-cosmetic-render-art.ts','utf8').includes('profile-standard-replacement-effects'),'private render registry uses shared approved art');
console.log('PASS Nightreaver exact illustrated particle sources, static overlay, and dev-only isolation');

const otherEffectFiles=[["amethyst-sanctum","crystal-shard.png",64,64,6571,"b0af9dc806cc49b22b37e6b942faf8271cb6da869680f31481e2135f705b9559"],["amethyst-sanctum","crystal-wisp.png",64,64,5323,"04da8b761008ef7035fa2b55945c8811669c5a5219260cd2bd3757009caced06"],["amethyst-sanctum","crystal-petal.png",64,64,5546,"34a72aa4feaeea4c7d3185bc1fcfcee8180dcfc200e1ce9bdbba209aeb0e400f"],["amethyst-sanctum","static-effect.png",768,432,6439,"b86a35669881956a4a5120cdb98cd9843a38dc8cd6871d1831a6ddbb497a8b09"],["sunforged-crown","solar-flare.png",64,64,5267,"5dbc686534754dc7e52db77b9c44c370a51a0dacff76ac90bdc2a8a8e29cb88b"],["sunforged-crown","solar-wisp.png",64,64,4918,"d7c39da9f406283e6dd3643932e0b8ab453e39b2003f3770aa20536e4e0a43f6"],["sunforged-crown","golden-feather.png",64,64,5940,"af3c03baa91ce24cb7fce146431778f0dcbeed8149e9cacc22c67a71498259a7"],["sunforged-crown","static-effect.png",768,432,6088,"238a339e9e3e9533fc94cb9a07305028045fabd916cbe433a2f3cb38de2f7e81"]] as const;
for(const [key,file,w,h,size,hash] of otherEffectFiles){
 const relative='profile-cosmetics-wave2/'+key+'/'+file;
 const data=readFrameAsset('assets/'+relative);
 ok(data.length===size&&frameHash('sha256').update(data).digest('hex')===hash,'approved effect bytes: '+relative);
 ok(data.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&data.toString('ascii',12,16)==='IHDR'&&data.readUInt32BE(16)===w&&data.readUInt32BE(20)===h&&data[24]===8&&data[25]===6,'RGBA dimensions: '+relative);
 ok(nightEffectSource.includes(relative),'native source: '+relative);
}
for(const key of ['amethyst-sanctum','sunforged-crown'])ok(nightEffectSource.includes("motionProfile:'"+key+"'"),'distinct effect motion: '+key);
console.log('PASS all replacement illustrated effect assets, still review-only');

import {executeGameCommand} from '../src/core/game-commands';
import {wardrobeEquipped,profileWardrobe} from '../src/core/profile-wardrobe';
import {quickSetSelection} from '../src/core/profile-quick-set-equip';
for(const row of STANDARD_REWORK_REPLACEMENTS){
 const owner={...base,account:{...base.account,entitlements:{...base.account.entitlements,profile_cosmetics_tester_v1:true},unlockedProfileBorderIds:[row.borderId],unlockedProfileEffectIds:[row.effectId],unlockedProfileIconIds:[...row.iconIds]}};
 const ordinaryOwner={...owner,account:{...owner.account,entitlements:{...owner.account.entitlements,profile_cosmetics_tester_v1:false}}};
 ok(quickCosmeticSets(ordinaryOwner).some(set=>set.id===row.setKey),'normal account grant exposes replacement set');
 const denied={...ordinaryOwner,account:{...ordinaryOwner.account,unlockedProfileBorderIds:[],unlockedProfileEffectIds:[],unlockedProfileIconIds:[]}};
 const assets={scenes:[{id:row.sceneId,name:row.sceneName}],frames:[row.borderId],effects:[{id:row.effectId,name:row.setName}]};
 ok(profileWardrobe(ordinaryOwner,assets).flatMap(r=>r.rows).filter(r=>[row.sceneId,row.borderId,row.effectId,...row.iconIds].some(id=>id===r.id)).length===5,'all five private pieces discoverable: '+row.setKey);
 ok(!profileWardrobe(denied,assets).flatMap(r=>r.rows).some(r=>[row.sceneId,row.borderId,row.effectId,...row.iconIds].some(id=>id===r.id)),'unowned pieces remain hidden: '+row.setKey);
 for(const icon of row.iconIds){
  const choice=quickSetSelection(ordinaryOwner,wardrobeEquipped(ordinaryOwner),row.setKey,icon);
  ok(choice?.scene===row.sceneId&&choice.frame===row.borderId&&choice.effect===row.effectId&&choice.icon===icon,'quick equip full matching set: '+row.setKey);
  const args={profileBackgroundId:row.sceneId,profileBorderId:row.borderId,profileEffectId:row.effectId,profileIconId:icon};
  const equipped=executeGameCommand(ordinaryOwner,{type:'profile',args},0).state;
  ok(equipped.account.profileIconId===icon&&equipped.character?.profileBackgroundId===row.sceneId&&equipped.character?.profileBorderId===row.borderId&&equipped.character?.profileEffectId===row.effectId,'authoritative owner equip: '+row.setKey);
  let rejected=false;try{executeGameCommand(denied,{type:'profile',args},0);}catch(e){rejected=String(e).includes('cosmetic_not_owned');}ok(rejected,'server rejects missing ownership');
 }
}
console.log('PASS three private replacement full sets, both portraits, authoritative equip and denial');

// Presentation cutover does not change the authoritative legacy catalog or save.
import {privateStandardReworkWardrobe,privateStandardReworkQuickSets} from '../src/components/profile/wardrobe-visual-tiers';
import type {WardrobeCategory} from '../src/core/profile-wardrobe';
// Clockwork and Stormforged standard sets were deleted outright, so their IDs can no
// longer be produced as wardrobe rows and are not part of the presentation cutover.
const cutoverIds=[DELETED_PROFILE_COSMETIC_IDS[0],'cosmetic:nightreaver:frame','frame_gloamward','ascendant-stormforged-steel-crown'];
const cutoverCategory:WardrobeCategory={kind:'frame',label:'Frames',owned:cutoverIds.length,total:cutoverIds.length,rows:cutoverIds.map(id=>({kind:'frame',id,name:id,group:'Fixture',unlocked:true,equipped:false}))};
const privateRows=privateStandardReworkWardrobe(retainedOwner,[cutoverCategory])[0];
ok(privateRows.rows.map(r=>r.id).join(',')===cutoverIds.slice(1).join(','),'private cutover hides only the deleted animated frame, preserves static reward and Luxe');
ok(privateRows.owned===3&&privateRows.total===3&&cutoverCategory.rows.length===4,'counts follow presentation without mutating input');
ok(privateStandardReworkWardrobe(base,[cutoverCategory])[0].rows.length===3,'ordinary account uses same active catalogue');
const cutoverSets=[DELETED_PROFILE_COSMETIC_SET_IDS[0],'nightreaver','ascendant-stormforged-sovereign'].map(id=>({id}));
ok(privateStandardReworkQuickSets(retainedOwner,cutoverSets).map(s=>s.id).join(',')==='nightreaver,ascendant-stormforged-sovereign','private quick sets preserve premium Stormforged');
ok(privateStandardReworkQuickSets(base,cutoverSets).length===2,'non-tester uses same active quick set catalogue');
console.log('PASS ordinary wardrobe cutover and exact legacy preservation');
