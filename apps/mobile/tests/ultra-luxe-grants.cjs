const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const src=fs.readFileSync(path.join(__dirname,'../src/core/ultra-luxe-grants.ts'),'utf8');
const mod={exports:{}};new Function('exports','module',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(mod.exports,mod);
const {ultraLuxeGrantProjection,withVerifiedUltraLuxeGrants,canUsePrivateTitleText,ULTRA_LUXE_PORTRAITS_BY_COLLECTION}=mod.exports;
for(const gone of ['ULTRA_LUXE_GRANT_COLLECTIONS','ULTRA_LUXE_CANDIDATE_GRANT_COLLECTIONS','verifiedUltraLuxeTitleId'])assert.equal(mod.exports[gone],undefined,'legacy Celestial/Abyssal grant path is removed: '+gone);
const sakura='ascendant-sakura-enchantment',storm='ascendant-stormforged-sovereign',retainedIds=[sakura,storm];
const removedIds=['ascendant-draconic-dominion','ascendant-paradox-eternal','ascendant-celestial-sovereign','ascendant-abyssal-majesty'];
const retiredPetByCollection={'ascendant-celestial-sovereign':'ascendant-celestial-aetherion','ascendant-draconic-dominion':'ascendant-draconic-vharaxis','ascendant-abyssal-majesty':'ascendant-abyssal-nhalzuun','ascendant-paradox-eternal':'ascendant-paradox-aeon','ascendant-sakura-enchantment':'ascendant-sakura-spirit-fox','ascendant-stormforged-sovereign':'ascendant-stormforged-direwolf'};
const titleNames={[sakura]:'Sakura Dreamkeeper',[storm]:'Stormforged Warden'};
const row=id=>{const g=ultraLuxeGrantProjection([id],true,true);return {id,background:g.backgrounds[0],border:g.borders[0],title:g.titles[0],titleName:titleNames[id],badge:g.badges[0],nameStyle:g.nameStyles[0],icons:g.icons};};
const a=row(sakura);
assert(a.background&&a.border&&a.title&&a.badge&&a.nameStyle&&a.icons.length===2);

// Both gates must be on: no default or half-enabled mode projects any Luxe collection.
const everyId=[...retainedIds,...removedIds];
for(const modes of [[],[true],[false,true]])assert.deepEqual(ultraLuxeGrantProjection(everyId,...modes).collectionIds,[],'closed authority mode '+JSON.stringify(modes));
const full=ultraLuxeGrantProjection(everyId,true,true);
assert.deepEqual(full.collectionIds,retainedIds,'only the two retained Luxe sets project, deleted collections confer nothing');
assert.equal(full.nameStyles.length,2);assert.equal(full.icons.length,4,'four approved Luxe portraits');assert.deepEqual(full.pets,[]);
assert(![...full.backgrounds,...full.borders,...full.titles,...full.badges,...full.nameStyles,...full.icons].some(id=>/celestial|abyssal|draconic|paradox/.test(id)));

const hero={classId:'BASTION',profileBackgroundId:a.background,profileBorderId:a.border,selectedCosmeticPetId:retiredPetByCollection[a.id],profileIconId:a.icons[0],profileTitle:a.titleName,gold:123};
const base={character:hero,otherCharacters:[{character:{...hero,classId:'DAWNKEEPER'},inventory:{}}],account:{unlockedProfileBackgroundIds:['event:bg',a.background],unlockedProfileBorderIds:[a.border],unlockedCosmeticPetIds:['PET_001',retiredPetByCollection[a.id],'ascendant-unknown'],unlockedProfileIconIds:[a.icons[0]],unlockedTitleIds:[a.title],entitlements:{supporter:true}}};
const original=JSON.stringify(base);
const none=withVerifiedUltraLuxeGrants(base,null,true,true);
assert.deepEqual(none.account.unlockedProfileBackgroundIds,['event:bg']);
assert.deepEqual(none.account.unlockedCosmeticPetIds,['PET_001']);
assert.equal(none.character.profileBackgroundId,'asterfall-night');assert.equal(none.character.profileBorderId,undefined);assert.equal(none.character.selectedCosmeticPetId,undefined);assert.equal(none.character.profileIconId,'class:BASTION');assert.equal(none.character.profileTitle,'New Adventurer');
assert.equal(none.otherCharacters[0].character.profileIconId,'class:DAWNKEEPER');
assert.equal(none.character.gold,123);assert.deepEqual(none.account.entitlements,{supporter:true});
const owned=withVerifiedUltraLuxeGrants(base,[a.id,a.id,'fake'],true,true);
assert.deepEqual(owned.character,{...hero,selectedCosmeticPetId:undefined});assert.deepEqual(owned.account.unlockedProfileIconIds,a.icons);
assert.deepEqual(withVerifiedUltraLuxeGrants(owned,[a.id],true,true),owned);
assert.equal(JSON.stringify(base),original);
const both=withVerifiedUltraLuxeGrants(none,[a.id,...removedIds],true,true);
assert.deepEqual(both.account.unlockedProfileIconIds,a.icons,'a leftover grant of a deleted collection confers nothing');assert.equal(both.character.profileIconId,'class:BASTION','grant never auto-equips');
assert(!canUsePrivateTitleText(none,'  SAKURA DREAMKEEPER  '));
assert(!canUsePrivateTitleText(none,titleNames[storm]));
assert(canUsePrivateTitleText(owned,a.titleName));
assert(!canUsePrivateTitleText(owned,titleNames[storm]));
assert(canUsePrivateTitleText(none,'Custom Adventurer'));
assert(canUsePrivateTitleText(none,undefined));
const commands=fs.readFileSync(path.join(__dirname,'../src/core/game-commands.ts'),'utf8');
assert(commands.includes('!canUsePrivateTitleText(state,patch.profileTitle)'));
// Saved state that still wears pieces of a deleted collection degrades to defaults in every authority mode.
const staleLooks=[
 {background:'ascendant-draconic-dominion-of-ash',border:'ascendant-paradox-fractured-eternity',icon:'ascendant-draconic-ruby-icon',accountIcon:'ascendant-paradox-eternal-portrait-male',backgrounds:['ascendant-draconic-dominion-of-ash','ascendant-paradox-beyond-the-veil'],borders:['ascendant-draconic-throne-of-embers','ascendant-paradox-fractured-eternity'],titles:['ascendant-draconic-title','ascendant-paradox-title']},
 {background:'ascendant-celestial-astral-sanctum',border:'ascendant-abyssal-crown-of-the-depths',icon:'ascendant-celestial-crown-icon',accountIcon:'ascendant-celestial-crown-icon',backgrounds:['ascendant-celestial-astral-sanctum','ascendant-abyssal-forgotten-abyss'],borders:['ascendant-celestial-crown-of-the-cosmos','ascendant-abyssal-crown-of-the-depths'],titles:['ascendant-celestial-title','ascendant-abyssal-title']},
];
for(const look of staleLooks)for(const modes of [[false,false],[true,false],[true,true]]){
 const stale={...base,character:{...hero,profileBackgroundId:look.background,profileBorderId:look.border,profileIconId:look.icon,profileTitle:'New Adventurer'},account:{...base.account,profileIconId:look.accountIcon,unlockedProfileBackgroundIds:['event:bg',...look.backgrounds],unlockedProfileBorderIds:look.borders,unlockedProfileIconIds:[look.icon,look.accountIcon],unlockedTitleIds:look.titles}};
 const cleaned=withVerifiedUltraLuxeGrants(stale,removedIds,...modes);
 assert.deepEqual(ultraLuxeGrantProjection(removedIds,...modes).collectionIds,[]);
 assert.equal(cleaned.character.profileBackgroundId,'asterfall-night');assert.equal(cleaned.character.profileBorderId,undefined);assert.equal(cleaned.character.profileIconId,'class:BASTION');assert.equal(cleaned.account.profileIconId,'class:BASTION');
 assert.deepEqual(cleaned.account.unlockedProfileBackgroundIds,['event:bg']);
 for(const key of ['unlockedProfileBorderIds','unlockedProfileIconIds','unlockedTitleIds'])assert.deepEqual(cleaned.account[key],[]);
}
console.log('Ultra Luxe grant projection: spoofed ownership, revocation, roster cleanup, idempotency and unrelated cosmetics passed.');

const sql=fs.readFileSync(path.join(__dirname,'../../../docs/roadmap/ultra-luxe-grant-schema-candidate.sql'),'utf8');
assert(!sql.includes("else 'ascendant_dragon_sovereign'")&&!sql.includes("else 'ascendant-draconic-name'"));
assert(sql.includes("if preset is not null then delete"));
assert(sql.includes("stale_state_ultra_luxe_grants"));

assert.deepEqual(Object.keys(ULTRA_LUXE_PORTRAITS_BY_COLLECTION),retainedIds);
for(const [collection,ids] of Object.entries(ULTRA_LUXE_PORTRAITS_BY_COLLECTION)){
 assert.equal(ids.length,2);
 const granted=ultraLuxeGrantProjection([collection],true,true);
 assert(ids.every(id=>granted.icons.includes(id)));
 for(const id of ids){
  assert(!ultraLuxeGrantProjection([],true,true).icons.includes(id));
  const stale={...base,account:{...base.account,profileIconId:id,unlockedProfileIconIds:[id]},character:{...hero,profileIconId:id}};
  assert.equal(withVerifiedUltraLuxeGrants(stale,[collection],true,true).account.profileIconId,id);
  assert.equal(withVerifiedUltraLuxeGrants(stale,[],true,true).account.profileIconId,'class:BASTION');
 }
}
const sixSql=fs.readFileSync(path.join(__dirname,'../../../docs/roadmap/ultra-luxe-six-set-grant-schema-candidate.sql'),'utf8');
for(const ownId of retainedIds){
 const titleName=titleNames[ownId],g=ultraLuxeGrantProjection([ownId],true,true);
 const input={...base,character:{...hero,profileBackgroundId:g.backgrounds[0],profileBorderId:g.borders[0],selectedCosmeticPetId:retiredPetByCollection[ownId],profileTitle:titleName,profileIconId:'class:BASTION'}};
 const owned=withVerifiedUltraLuxeGrants(input,[ownId],true,true);
 assert.equal(owned.character.profileBackgroundId,g.backgrounds[0]);
 assert.equal(owned.character.profileTitle,titleName);
 assert.deepEqual(owned.account.unlockedTitleIds,g.titles);
 assert(canUsePrivateTitleText(owned,titleName));
 const revoked=withVerifiedUltraLuxeGrants(owned,[],true,true);
 assert.equal(revoked.character.profileBackgroundId,'asterfall-night');
 assert.equal(revoked.character.profileBorderId,undefined);
 assert.equal(revoked.character.selectedCosmeticPetId,undefined);
 assert.equal(revoked.character.profileTitle,'New Adventurer');
 assert(!canUsePrivateTitleText(revoked,titleName));
 for(const id of [ownId,...g.backgrounds,...g.borders,...g.pets,...g.titles,...g.badges])assert(sixSql.includes(id),id+' must agree with six-set SQL candidate');
}
console.log('PASS: Luxe authority is explicitly gated and revocation fails closed');

const alias='premium:draconic-dominion:vharaxis-eternal-flame';
const retired=withVerifiedUltraLuxeGrants({...base,character:{...hero,selectedCosmeticPetId:alias},account:{...base.account,unlockedCosmeticPetIds:['PET_001',alias,retiredPetByCollection['ascendant-draconic-dominion'],retiredPetByCollection['ascendant-celestial-sovereign'],'premium:abyssal-majesty:nhalzuun-abyssborn']}},everyId,true,true);
assert.equal(retired.character.selectedCosmeticPetId,undefined);
assert.deepEqual(retired.account.unlockedCosmeticPetIds,['PET_001']);
assert.equal(withVerifiedUltraLuxeGrants({...base,character:{...hero,selectedCosmeticPetId:'PET_001'}},everyId,true,true).character.selectedCosmeticPetId,'PET_001');
console.log('PASS: retired Deluxe pets cannot be granted or selected; ordinary pets preserved');
