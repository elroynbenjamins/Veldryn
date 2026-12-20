const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.join(__dirname,'../src'),cache=new Map();
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
 const mod={exports:{}};cache.set(file,mod);
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('exports','module','require',js)(mod.exports,mod,id=>{if(!id.startsWith('.'))throw Error('Unexpected '+id);return load(path.resolve(path.dirname(file),id+'.ts'));});return mod.exports;
}
const {ULTRA_LUXE_REVIEW_COLLECTIONS:rows,eligibleReviewCollections,reviewQuickSetChoices,reviewQuickSetSelection,reviewEquippedTier}=load(path.join(root,'core/ultra-luxe-review-integration.ts'));
const {ultraLuxeGrantProjection,ULTRA_LUXE_GRANT_COLLECTIONS}=load(path.join(root,'core/ultra-luxe-grants.ts'));
assert.deepEqual(rows.map(c=>c.id),['ascendant-celestial-sovereign','ascendant-abyssal-majesty']);assert.equal(ULTRA_LUXE_GRANT_COLLECTIONS.length,1);
assert.equal(new Set(rows.map(c=>c.id)).size,2);
for(const key of ['background','border','title','badge','effect'])assert.equal(new Set(rows.map(c=>c[key])).size,2,key);
const retiredPetByCollection={'ascendant-celestial-sovereign':'ascendant-celestial-aetherion','ascendant-draconic-dominion':'ascendant-draconic-vharaxis','ascendant-abyssal-majesty':'ascendant-abyssal-nhalzuun','ascendant-paradox-eternal':'ascendant-paradox-aeon','ascendant-sakura-enchantment':'ascendant-sakura-spirit-fox','ascendant-stormforged-sovereign':'ascendant-stormforged-direwolf'};
const scope={accountId:'a',characterId:'hero1'},other={accountId:'b',characterId:'hero1'},otherHero={...scope,characterId:'hero2'};
const before={icon:'existing-icon',scene:'old-scene',frame:'old-frame',pet:'old-pet',title:'old-title',effect:'old-effect'};
const full={accountId:'a',collectionIds:rows.map(c=>c.id)};
assert.deepEqual(eligibleReviewCollections(false,scope,full),[]);
assert.deepEqual(eligibleReviewCollections(true,scope,undefined),[]);
assert.deepEqual(eligibleReviewCollections(true,other,full),[]);
assert.deepEqual(eligibleReviewCollections(true,{accountId:'a',characterId:''},full),[]);
assert.deepEqual(reviewQuickSetChoices(true,scope,{accountId:'a',collectionIds:['bogus']}),[]);
assert.equal(reviewQuickSetChoices(true,scope,full).length,2);
assert.deepEqual(reviewQuickSetChoices(true,scope,{accountId:'a',collectionIds:['ascendant-draconic-dominion','ascendant-paradox-eternal']}),[],'deleted collections are never review choices');
assert.equal(ultraLuxeGrantProjection(full.collectionIds).collectionIds.length,1,'candidate grants remain closed in production projection');
for(const row of rows){
 const grant={accountId:'a',collectionIds:[row.id]};
 const choice=reviewQuickSetChoices(true,scope,grant)[0];
 assert.equal(choice.id,row.id);
 assert(!('icon' in choice.patch));assert(!('badge' in choice.patch));assert(!('nameStyle' in choice.patch));
 const after=reviewQuickSetSelection(true,scope,scope,grant,before,row.id);
 assert.deepEqual(after,{...before,scene:row.background,frame:row.border,effect:''});
 assert.equal(reviewQuickSetSelection(false,scope,scope,grant,before,row.id),null);
 assert.equal(reviewQuickSetSelection(true,scope,other,grant,before,row.id),null);
 assert.equal(reviewQuickSetSelection(true,scope,otherHero,grant,before,row.id),null);
 assert.equal(reviewQuickSetSelection(true,scope,scope,{accountId:'a',collectionIds:[]},before,row.id),null);
 assert.equal(reviewQuickSetSelection(true,scope,scope,grant,before,'missing'),null);
 const actual={background:row.background,border:row.border,pet:retiredPetByCollection[row.id],effect:'',verifiedTitleId:row.title,displayedBadges:[row.badge]};
 assert.deepEqual(reviewEquippedTier(true,scope,grant,actual),{id:row.id,tier:'ascendant'});
 assert.equal(reviewEquippedTier(true,scope,grant,{...actual,pet:null}).tier,'ascendant');
 assert.equal(reviewEquippedTier(true,scope,grant,{...actual,verifiedTitleId:null}).tier,'ascendant');
 assert.equal(reviewEquippedTier(true,scope,grant,{...actual,displayedBadges:[]}).tier,'ascendant');
 assert.equal(reviewEquippedTier(true,scope,grant,{...actual,effect:'unrelated-effect'}),null);
 assert.equal(reviewEquippedTier(true,scope,grant,{...actual,border:rows.find(c=>c.id!==row.id).border}),null);
 assert.equal(reviewEquippedTier(true,other,grant,actual),null);
 assert.equal(reviewEquippedTier(false,scope,grant,actual),null);
}
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const review=read('components/profile/UltraLuxeFourSetReview.tsx');
for(const name of ['CelestialSovereignPreview','AbyssalReviewScene'])assert(review.includes('<'+name));
for(const name of ['DraconicDominionPreview','ParadoxReviewScene'])assert(!review.includes(name));
assert(review.includes('reviewEnabled=false')&&review.includes('reviewEquippedTier('));
assert(!read('components/PlayerBadges.tsx').includes('Animated.'));
for(const f of ['components/PublicProfileScene.tsx','components/ProfileScenePreview.tsx','components/profile/ProfileStage.tsx','components/profile/ProfileLookPanel.tsx','core/profile-quick-set-equip.ts'])assert(!read(f).includes('UltraLuxeFourSetReview'));
console.log('PASS: retained two-set isolated projection, scoped quick equip, mixed pieces, revocation, static badges and production isolation');

const wardrobe=load(path.join(root,'core/ultra-luxe-owned-wardrobe.ts'));
assert.deepEqual(wardrobe.NEW_ULTRA_LUXE_WARDROBE.map(c=>c.id),['ascendant-abyssal-majesty','ascendant-sakura-enchantment','ascendant-stormforged-sovereign']);
assert.equal(wardrobe.LEGACY_PUBLIC_LUXE_WARDROBE.length,1);
const blank=['icon','scene','frame','effect','pet','title'].map(kind=>({kind,label:kind,owned:0,total:0,rows:[]}));
for(const row of wardrobe.NEW_ULTRA_LUXE_WARDROBE){
 const state={character:{id:scope.characterId},account:{unlockedProfileBackgroundIds:[row.ids.background],unlockedProfileBorderIds:[row.ids.border],unlockedCosmeticPetIds:[retiredPetByCollection[row.id]],unlockedTitleIds:[row.titleId]}};
 const grant={accountId:scope.accountId,collectionIds:[row.id]};
 assert(wardrobe.newUltraLuxeHint(state));
 assert.deepEqual(wardrobe.appendOwnedUltraLuxeWardrobe(blank,state,scope,undefined),blank);
 assert.deepEqual(wardrobe.appendOwnedUltraLuxeWardrobe(blank,state,other,grant),blank);
 const result=wardrobe.appendOwnedUltraLuxeWardrobe(blank,state,scope,grant);
 assert.equal(result.reduce((n,c)=>n+c.owned,0),3);
 assert.equal(result.reduce((n,c)=>n+c.total,0),3);
 assert(result.flatMap(c=>c.rows).every(r=>r.unlocked&&wardrobe.isNewUltraLuxeWardrobePiece(r)));
 assert.deepEqual(wardrobe.appendOwnedUltraLuxeWardrobe(result,state,scope,grant),result);
 const next=wardrobe.newUltraLuxeQuickSelection(state,scope,grant,before,row.id,row.id);
 const retired=row.id==='ascendant-abyssal-majesty';
 assert.deepEqual(next,retired?null:{...before,scene:row.ids.background,frame:row.ids.border,effect:''});
 assert.equal(wardrobe.newUltraLuxeQuickSelection(state,scope,undefined,before,row.id,row.id),null);
 assert.equal(wardrobe.newUltraLuxeQuickSelection(state,otherHero,grant,before,row.id,row.id),null);
 assert(!wardrobe.newUltraLuxePatchAllowed(state,scope,undefined,{title:' '+row.titleName.toUpperCase()+' '}));
 assert(!wardrobe.newUltraLuxePatchAllowed(state,scope,{...grant,collectionIds:[]},{frame:row.ids.border}));
 assert(!wardrobe.newUltraLuxePatchAllowed(state,scope,grant,{pet:retiredPetByCollection[row.id]}));
 assert(wardrobe.newUltraLuxePatchAllowed(state,scope,undefined,{pet:'PET_001'}));
 for(const key of ['unlockedProfileBackgroundIds','unlockedProfileBorderIds']){
  const partial={...state,account:{...state.account,[key]:[]}};
  assert.deepEqual(wardrobe.ownedNewUltraLuxeQuickSets(partial,scope,grant),[]);
 }
 const noExtras={...state,account:{...state.account,unlockedCosmeticPetIds:[],unlockedTitleIds:[]}};
 assert.equal(wardrobe.ownedNewUltraLuxeQuickSets(noExtras,scope,grant).length,retired?0:1);
 assert.equal(wardrobe.newUltraLuxeQuickSelection(noExtras,scope,grant,before,row.id,row.id)?.pet,retired?undefined:before.pet);
}
const panel=read('components/profile/ProfileLookPanel.tsx');
const customize=read('screens/ProfileCustomizeScreen.tsx');
assert(customize.includes('useUltraLuxeCollectionProjection(!!state.character,true)')&&panel.includes('reviewGrantAllowsFullSet(verifiedRef.current'));
assert(panel.includes('reviewGrantAllowsFullSet(verifiedCollections,scope,def[0])'));
assert(customize.includes('appendOwnedUltraLuxeWardrobe(privateStandardReworkWardrobe(state,profileWardrobe(state,WARDROBE_ASSETS)),state,grantScope,verifiedCollections)'));
assert(customize.includes('verifiedCollections={verifiedCollections} categories={categories}')&&!panel.includes('useUltraLuxeCollectionProjection('));
assert(panel.includes('newUltraLuxePatchAllowed(base,{accountId:next.accountId,characterId:next.characterId},verifiedRef.current,next.patch)'));
assert(panel.includes('newUltraLuxeQuickSelection(stateRef.current'));
const hook=read('online/useUltraLuxeCollectionProjection.ts');
assert(hook.includes("rpc('ultra_luxe_collection_self_v1')")&&hook.includes('scopeRef.current!==key')&&hook.includes('serial.current!==request'));
console.log('PASS: actual wardrobe candidate rows, independent readback, quick equip and queued grant revalidation');

for(const row of wardrobe.NEW_ULTRA_LUXE_WARDROBE){
 const selection={background:row.ids.background,border:row.ids.border,pet:retiredPetByCollection[row.id],verifiedTitleId:row.titleId,displayedBadges:[row.ids.badge]};
 const otherRow=wardrobe.NEW_ULTRA_LUXE_WARDROBE.find(c=>c.id!==row.id);
 assert(wardrobe.candidateAppearanceHint(selection));
 assert.deepEqual(wardrobe.candidateAppearanceIds(selection,[row.id]),{...selection,pet:undefined});
 const denied=wardrobe.candidateAppearanceIds(selection,[]);
 assert.equal(denied.background,'asterfall-night');assert.equal(denied.border,undefined);assert.equal(denied.pet,undefined);
 assert.equal(wardrobe.candidateShowcase(selection,[]),undefined);
 assert.equal(wardrobe.candidateShowcase(selection,[otherRow.id]),undefined);
 assert.deepEqual(wardrobe.candidateShowcase(selection,[row.id]),{id:row.id,fullSet:true});
 for(const patch of [{pet:retiredPetByCollection[otherRow.id]},{pet:null},{verifiedTitleId:null},{displayedBadges:[]}]){
  assert.deepEqual(wardrobe.candidateShowcase({...selection,...patch},[row.id]),{id:row.id,fullSet:true});
 }
 assert.equal(wardrobe.candidateShowcase({...selection,border:otherRow.ids.border},[row.id,otherRow.id]),undefined);
 assert.equal(wardrobe.candidateShowcase({...selection,effect:'unrelated-effect'},[row.id]),undefined);
 assert.equal(wardrobe.candidateVerifiedTitle(row.titleName,row.titleId,[row.id]).id,row.id);
 assert.equal(wardrobe.candidateVerifiedTitle(row.titleName,row.titleId,[]),undefined);
 assert.equal(wardrobe.candidateVerifiedTitle('Ordinary title',row.titleId,[row.id]),undefined);
}
const self=read('components/ProfileScenePreview.tsx'),pub=read('components/PublicProfileScene.tsx'),stage=read('components/profile/ProfileStage.tsx');
for(const route of [self,pub]){
 assert(route.includes('candidateAppearanceIds(')&&route.includes('candidateShowcase(')&&route.includes('<VerifiedCandidateShowcase'));
 assert(route.includes('VerifiedCandidateBorderEffects'));
}
assert(self.includes('ownedNewUltraLuxeCollections(state,{accountId,characterId:character.id},projection)'));
assert(pub.includes('verifiedPublicCandidateCollections(profile.ultraLuxeAppearanceVerified,profile.ultraLuxeAppearanceVersion)'));
assert.equal(wardrobe.verifiedPublicCandidateCollections(true,2).length,3);
for(const version of [undefined,1,3,'2',null])assert.equal(wardrobe.verifiedPublicCandidateCollections(true,version).length,1);
for(const verified of [false,undefined,'true',1])assert.deepEqual(wardrobe.verifiedPublicCandidateCollections(verified,2),[]);
assert(self.includes('candidateAppearanceHint(raw),sixLuxeNamesEnabled)'));
assert(stage.includes('collapsed&&candidate,sixLuxeNamesEnabled)'));
for(const row of wardrobe.NEW_ULTRA_LUXE_WARDROBE.slice(1)){
 const selection={background:row.ids.background,border:row.ids.border,pet:retiredPetByCollection[row.id],displayedBadges:[]};
 const oldPublic=wardrobe.LEGACY_PUBLIC_LUXE_WARDROBE.map(c=>c.id);
 assert.equal(wardrobe.candidateAppearanceIds(selection,oldPublic).border,undefined);
 assert.equal(wardrobe.candidateShowcase(selection,oldPublic),undefined);
}
const {NEXT_PREMIUM_SETS}=load(path.join(root,'core/next-premium-set-review.ts'));
for(const set of NEXT_PREMIUM_SETS){
 assert(!wardrobe.newUltraLuxePatchAllowed({character:{id:'hero1'},account:{}},scope,undefined,{icon:set.icon}));
 assert(!wardrobe.newUltraLuxePatchAllowed({character:{id:'hero1'},account:{}},scope,undefined,{effect:set.showcase}));
}
assert(stage.includes('return <View style={s.dedicatedRoot}>')&&!stage.includes('if(dedicated||candidate)'));
const badgesArt=read('components/player-badge-artwork.ts');
assert(badgesArt.includes("ascendant_monarch_of_deep:require(")&&!badgesArt.includes("ascendant_beyond_existence")&&!badgesArt.includes("ascendant_dragon_sovereign"));
assert(!read('components/PlayerBadges.tsx').includes('Animated.'));
const tiers=read('components/profile/wardrobe-visual-tiers.ts');
assert(tiers.includes('isNewUltraLuxeWardrobePiece(row)')&&tiers.includes('candidate?.name'));
console.log('PASS: private self appearance, sanitized public appearance, mixed-piece fallback, exact pair, premium tier and static badge art');

const {normalizeReviewGrantSnapshot,reviewGrantAllowsFullSet}=load(path.join(root,'core/ultra-luxe-review-integration.ts'));
const all=load(path.join(root,'core/ultra-luxe-full-set-command.ts')).ULTRA_LUXE_FULL_SET_DEFINITIONS.map(d=>d[0]);
const raw={accountId:'a',collectionIds:[...all.slice().reverse(),all[0],'unknown',null,7]};
assert.deepEqual(normalizeReviewGrantSnapshot(raw,'a',true),{accountId:'a',collectionIds:all});
assert.equal(all.length,4);
assert.deepEqual(normalizeReviewGrantSnapshot(raw,'a'),{accountId:'a',collectionIds:all.slice(0,2)});
assert.deepEqual(normalizeReviewGrantSnapshot({accountId:'a',collectionIds:['ascendant-draconic-dominion','ascendant-paradox-eternal']},'a',true),{accountId:'a',collectionIds:[]},'deleted collections are dropped from the verified snapshot');
assert.equal(normalizeReviewGrantSnapshot(raw,'b',true),undefined);
assert.equal(normalizeReviewGrantSnapshot({accountId:'a',collectionIds:'all'},'a',true),undefined);
for(const id of all){
 const verified=normalizeReviewGrantSnapshot({accountId:'a',collectionIds:[id]},'a',true);
 assert(reviewGrantAllowsFullSet(verified,scope,id));
 assert(reviewGrantAllowsFullSet(verified,scope,id.slice('ascendant-'.length)));
 assert(!reviewGrantAllowsFullSet(verified,other,id));
 assert(!reviewGrantAllowsFullSet(verified,{...scope,characterId:''},id));
 assert(!reviewGrantAllowsFullSet(undefined,scope,id));
 assert(!reviewGrantAllowsFullSet({accountId:'a',collectionIds:[]},scope,id));
 assert(!reviewGrantAllowsFullSet(verified,scope,'unknown'));
}
console.log('PASS: gated full self projection, exact canonical IDs, cross-account rejection and revoked/missing collection guards');

 // Local audience projection must sanitize candidate pieces before the broad
 // public version marker is attached. It must not mint grants or accept the
 // selected hero from a different account/character scope.
for(const row of wardrobe.NEW_ULTRA_LUXE_WARDROBE){
 const state={character:{id:scope.characterId},account:{unlockedProfileBackgroundIds:[row.ids.background],unlockedProfileBorderIds:[row.ids.border],unlockedCosmeticPetIds:[retiredPetByCollection[row.id]],unlockedTitleIds:[row.titleId]}};
 const grant={accountId:scope.accountId,collectionIds:[row.id]};
 const selection={background:row.ids.background,border:row.ids.border,pet:retiredPetByCollection[row.id],displayedBadges:[]};
 const denied=wardrobe.verifiedLocalLuxeAppearance(state,scope,undefined,selection,row.titleName,true);
 assert.equal(denied.ultraLuxeAppearanceVerified,false);assert.equal(denied.backgroundId,'asterfall-night');assert.equal(denied.borderId,null);assert.equal(denied.petId,null);assert.equal(denied.ultraLuxeTitleId,undefined);
 const allowed=wardrobe.verifiedLocalLuxeAppearance(state,scope,grant,selection,row.titleName,true);
 assert.deepEqual(allowed,{backgroundId:row.ids.background,borderId:row.ids.border,petId:null,ultraLuxeAppearanceVerified:true,ultraLuxeAppearanceVersion:2,ultraLuxeTitleId:row.titleId});
 assert.deepEqual(wardrobe.verifiedLocalLuxeAppearance(state,other,grant,selection,row.titleName,true),denied);
 assert.deepEqual(wardrobe.verifiedLocalLuxeAppearance(state,otherHero,grant,selection,row.titleName,true),denied);
 const mixed=wardrobe.NEW_ULTRA_LUXE_WARDROBE.find(c=>c.id!==row.id);
 const partial=wardrobe.verifiedLocalLuxeAppearance(state,scope,grant,{...selection,border:mixed.ids.border},mixed.titleName,true);
 assert.equal(partial.backgroundId,row.ids.background);assert.equal(partial.borderId,null);assert.equal(partial.ultraLuxeTitleId,undefined);
 const old=wardrobe.verifiedLocalLuxeAppearance(state,scope,grant,selection,row.titleName,false);
 const legacy=wardrobe.LEGACY_PUBLIC_LUXE_WARDROBE.some(c=>c.id===row.id);
 assert.equal(old.ultraLuxeAppearanceVerified,legacy);assert.equal(old.ultraLuxeAppearanceVersion,legacy?1:undefined);
}
const audience=read('components/ProfileAudiencePreviewModal.tsx');
assert(audience.includes('verifiedLocalLuxeAppearance({...state,character}')&&audience.includes('useUltraLuxeCollectionProjection(visible&&candidateAppearanceHint(raw),sixLuxeNamesEnabled)'));
assert(audience.includes('nameStyle:privateName??effectivePlayerNameStyle(state)')&&audience.includes('cosmeticsPreview:profileAnimatedCosmeticsEnabled(state)'));
assert(self.includes("sixLuxeNamesEnabled&&!!state.account.unlockedTitleIds?.some(id=>id.startsWith('ascendant-'))"));
for(const [stem,background,border,pet,asset] of [
 ['abyssal-majesty','forgotten-abyss','crown-of-the-depths','nhalzuun-abyssborn','getAbyssalReviewAssets']
]){
 const bg='premium:'+stem+':'+background,frame='premium:'+stem+':'+border,p='premium:'+stem+':'+pet;
 assert(read('theme/profile-background-assets.ts').split('\n').some(line=>line.includes(bg)&&line.includes(asset+'().scene.background')));
 assert(read('theme/card-background-assets.ts').split('\n').some(line=>line.includes(bg)&&line.includes(asset+'().backgroundSquare')));
 assert(read('theme/profile-border-assets.ts').split('\n').some(line=>line.includes(frame)&&line.includes(asset+'().standardBorder')));
 const pets=read('theme/pet-art.ts').split('\n');
 assert(!pets.some(line=>line.includes(p)));
}
console.log('PASS: verified audience preview, private name readback, mixed-piece fail-closed handling and dedicated legacy artwork');


for(const row of wardrobe.NEW_ULTRA_LUXE_WARDROBE){
 const state={character:{id:scope.characterId},account:{unlockedCosmeticPetIds:[retiredPetByCollection[row.id]]}};
 const grant={accountId:scope.accountId,collectionIds:[row.id]};
 assert(!wardrobe.newUltraLuxePatchAllowed(state,scope,grant,{pet:retiredPetByCollection[row.id]}));
 assert.equal(wardrobe.candidateAppearanceIds({pet:retiredPetByCollection[row.id],displayedBadges:[]},[row.id]).pet,undefined);
 assert.equal(wardrobe.appendOwnedUltraLuxeWardrobe(blank,state,scope,grant).find(c=>c.kind==='pet').rows.length,0);
}
console.log('PASS: retired pets hidden even with stale collection ownership');

// Explicit alias groups count one visible item while leaving the actual equipped ID and entitlement untouched.
for(const [kind,legacy,canonical] of [
 ['frame','premium:abyssal-majesty:crown-of-the-depths',wardrobe.LEGACY_PUBLIC_LUXE_WARDROBE[0].ids.border],
 ['scene','premium:abyssal-majesty:forgotten-abyss',wardrobe.LEGACY_PUBLIC_LUXE_WARDROBE[0].ids.background],
]){
 const row=(id,unlocked,equipped=false)=>({id,kind,name:'Same name',group:'Premium',unlocked,equipped});
 const a=row(legacy,true),b=row(canonical,true),unrelated=row('unrelated',true);
 const category=rows=>({kind,label:kind,rows,owned:rows.filter(r=>r.unlocked).length,total:rows.length});
 const merge=rows=>wardrobe.consolidateLuxeWardrobe([category(rows)])[0];
 assert.deepEqual(merge([a,b,unrelated]).rows,[b,unrelated]);
 assert.equal(merge([a,b,unrelated]).total,2);
 assert.equal(merge([a,b,unrelated]).owned,2);
 assert.deepEqual(merge([a,row(canonical,false)]).rows,[a]);
 assert.deepEqual(merge([row(legacy,true,true),b]).rows,[row(legacy,true,true)]);
 assert.deepEqual(merge([a]).rows,[a]);
 assert.deepEqual(merge([row(legacy,false),row(canonical,false)]).rows,[row(canonical,false)]);
 assert.equal(merge([row(legacy,false),row(canonical,false)]).owned,0);
}
