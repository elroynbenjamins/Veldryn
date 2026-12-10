const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const src=fs.readFileSync(path.join(__dirname,'../src/core/ultra-luxe-grants.ts'),'utf8');
const mod={exports:{}};new Function('exports','module',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(mod.exports,mod);
const {ULTRA_LUXE_GRANT_COLLECTIONS:C,ultraLuxeGrantProjection,withVerifiedUltraLuxeGrants,verifiedUltraLuxeTitleId,canUsePrivateTitleText}=mod.exports;
const [a,b]=C;
const retiredPetByCollection={'ascendant-celestial-sovereign':'ascendant-celestial-aetherion','ascendant-draconic-dominion':'ascendant-draconic-vharaxis','ascendant-abyssal-majesty':'ascendant-abyssal-nhalzuun','ascendant-paradox-eternal':'ascendant-paradox-aeon','ascendant-sakura-enchantment':'ascendant-sakura-spirit-fox','ascendant-stormforged-sovereign':'ascendant-stormforged-direwolf'};

const hero={classId:'BASTION',profileBackgroundId:a.background,profileBorderId:a.border,selectedCosmeticPetId:retiredPetByCollection[a.id],profileIconId:a.icon,profileTitle:a.titleName,gold:123};
const base={character:hero,otherCharacters:[{character:{...hero,classId:'DAWNKEEPER'},inventory:{}}],account:{unlockedProfileBackgroundIds:['event:bg',a.background],unlockedProfileBorderIds:[a.border],unlockedCosmeticPetIds:['PET_001',retiredPetByCollection[a.id],'ascendant-unknown'],unlockedProfileIconIds:[a.icon],unlockedTitleIds:[a.title],entitlements:{supporter:true}}};
const original=JSON.stringify(base);
const none=withVerifiedUltraLuxeGrants(base,null);
assert.deepEqual(none.account.unlockedProfileBackgroundIds,['event:bg']);
assert.deepEqual(none.account.unlockedCosmeticPetIds,['PET_001']);
assert.equal(none.character.profileBackgroundId,'asterfall-night');assert.equal(none.character.profileBorderId,undefined);assert.equal(none.character.selectedCosmeticPetId,undefined);assert.equal(none.character.profileIconId,'class:BASTION');assert.equal(none.character.profileTitle,'New Adventurer');
assert.equal(none.otherCharacters[0].character.profileIconId,'class:DAWNKEEPER');
assert.equal(none.character.gold,123);assert.deepEqual(none.account.entitlements,{supporter:true});
const owned=withVerifiedUltraLuxeGrants(base,[a.id,a.id,'fake']);
assert.deepEqual(owned.character,{...hero,selectedCosmeticPetId:undefined});assert.deepEqual(owned.account.unlockedProfileIconIds,[a.icon]);
assert.deepEqual(withVerifiedUltraLuxeGrants(owned,[a.id]),owned);
assert.equal(JSON.stringify(base),original);
const both=withVerifiedUltraLuxeGrants(none,[a.id,b.id]);
assert.deepEqual(both.account.unlockedProfileIconIds,[a.icon,b.icon]);assert.equal(both.character.profileIconId,'class:BASTION','grant never auto-equips');
assert.deepEqual(ultraLuxeGrantProjection([b.id]).badges,[b.badge]);assert.deepEqual(ultraLuxeGrantProjection([b.id]).nameStyles,[b.nameStyle]);
assert.equal(verifiedUltraLuxeTitleId(a.titleName,[]),undefined);assert.equal(verifiedUltraLuxeTitleId(a.titleName,[a.id]),a.title);
assert.equal(verifiedUltraLuxeTitleId(a.titleName,[b.id]),undefined);
assert(!canUsePrivateTitleText(none,'  SOVEREIGN OF THE STARS  '));
assert(!canUsePrivateTitleText(none,b.titleName));
assert(canUsePrivateTitleText(owned,a.titleName));
assert(!canUsePrivateTitleText(owned,b.titleName));
assert(canUsePrivateTitleText(none,'Custom Adventurer'));
assert(canUsePrivateTitleText(none,undefined));
const commands=fs.readFileSync(path.join(__dirname,'../src/core/game-commands.ts'),'utf8');
assert(commands.includes('!canUsePrivateTitleText(state,patch.profileTitle)'));
console.log('Ultra Luxe grant projection: spoofed ownership, revocation, roster cleanup, idempotency and unrelated cosmetics passed.');

const {ULTRA_LUXE_CANDIDATE_GRANT_COLLECTIONS:N}=mod.exports;
assert.equal(N.length,2);
for(const row of N){
 assert.deepEqual(ultraLuxeGrantProjection([row.id]).collectionIds,[]);
 const g=ultraLuxeGrantProjection([row.id],true);
 assert.deepEqual(g.collectionIds,[row.id]);
 assert.deepEqual(g.backgrounds,[row.background]);assert.deepEqual(g.borders,[row.border]);assert.deepEqual(g.pets,[]);
 assert.deepEqual(g.titles,[row.title]);assert.deepEqual(g.badges,[row.badge]);
 assert.deepEqual(g.icons,[]);assert.deepEqual(g.nameStyles,[]);
 const input={...base,character:{...hero,profileBackgroundId:row.background,profileBorderId:row.border,selectedCosmeticPetId:retiredPetByCollection[row.id],profileTitle:row.titleName,profileIconId:'class:BASTION'},account:{...base.account,unlockedProfileBackgroundIds:[row.background],unlockedProfileBorderIds:[row.border],unlockedCosmeticPetIds:[retiredPetByCollection[row.id]],unlockedTitleIds:[row.title]}};
 const owned=withVerifiedUltraLuxeGrants(input,[row.id],true);
 assert.equal(owned.character.profileBackgroundId,row.background);
 assert.equal(owned.character.profileBorderId,row.border);
 assert.equal(owned.character.selectedCosmeticPetId,undefined);
 assert.equal(owned.character.profileTitle,row.titleName);
 assert.equal(owned.character.profileIconId,'class:BASTION');
 assert.equal(verifiedUltraLuxeTitleId(row.titleName,[row.id],true),row.title);
 assert.equal(verifiedUltraLuxeTitleId(row.titleName,[row.id]),undefined);
 const revoked=withVerifiedUltraLuxeGrants(owned,[],true);
 assert.equal(revoked.character.profileBackgroundId,'asterfall-night');
 assert.equal(revoked.character.profileBorderId,undefined);
 assert.equal(revoked.character.selectedCosmeticPetId,undefined);
 assert.equal(revoked.character.profileTitle,'New Adventurer');
 assert(!canUsePrivateTitleText(revoked,row.titleName.toUpperCase()));
 assert(canUsePrivateTitleText(owned,row.titleName));
 assert.deepEqual(withVerifiedUltraLuxeGrants(owned,[row.id],true),owned);
}
assert.equal(ultraLuxeGrantProjection([...C,...N].map(r=>r.id),true).collectionIds.length,4);
const sql=fs.readFileSync(path.join(__dirname,'../../../docs/roadmap/ultra-luxe-grant-schema-candidate.sql'),'utf8');
for(const row of [...C,...N])for(const field of ['id','background','border','title','titleName','badge'])assert(sql.includes(row[field]),field+' '+row.id);
assert(!sql.includes("else 'ascendant_dragon_sovereign'")&&!sql.includes("else 'ascendant-draconic-name'"));
assert(sql.includes("if preset is not null then delete"));
assert(sql.includes("stale_state_ultra_luxe_grants"));
console.log('PASS: gated four-collection projection, revocation, exact SQL mapping and no invented icon/name preset');

const sixIds=[...C,...N].map(row=>row.id).concat('ascendant-sakura-enchantment','ascendant-stormforged-sovereign');
assert.equal(ultraLuxeGrantProjection(sixIds).collectionIds.length,2,'Default authority unchanged');
assert.equal(ultraLuxeGrantProjection(sixIds,true).collectionIds.length,4,'Four-set authority unchanged');
assert.equal(ultraLuxeGrantProjection(sixIds,false,true).collectionIds.length,2,'Six-set mode requires candidate grant authority');
const six=ultraLuxeGrantProjection(sixIds,true,true);
assert.deepEqual(six.collectionIds,sixIds);
assert.equal(six.nameStyles.length,6);
assert.equal(six.icons.length,10,'Two preserved crests plus eight approved Luxe portraits');
for(const [collection,ids] of Object.entries(mod.exports.ULTRA_LUXE_PORTRAITS_BY_COLLECTION)){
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
for(const [i,titleName] of [[4,'Sakura Dreamkeeper'],[5,'Stormforged Warden']]){
 const ownId=sixIds[i],row=ultraLuxeGrantProjection([ownId],true,true);
 const input={...base,character:{...hero,profileBackgroundId:row.backgrounds[0],profileBorderId:row.borders[0],selectedCosmeticPetId:retiredPetByCollection[ownId],profileTitle:titleName,profileIconId:'class:BASTION'}};
 const owned=withVerifiedUltraLuxeGrants(input,[ownId],true,true);
 assert.equal(owned.character.profileBackgroundId,row.backgrounds[0]);
 assert.equal(owned.character.profileTitle,titleName);
 assert.deepEqual(owned.account.unlockedTitleIds,row.titles);
 assert(canUsePrivateTitleText(owned,titleName));
 const revoked=withVerifiedUltraLuxeGrants(owned,[],true,true);
 assert.equal(revoked.character.profileBackgroundId,'asterfall-night');
 assert.equal(revoked.character.profileBorderId,undefined);
 assert.equal(revoked.character.selectedCosmeticPetId,undefined);
 assert.equal(revoked.character.profileTitle,'New Adventurer');
 assert(!canUsePrivateTitleText(revoked,titleName));
 for(const id of [ownId,...row.backgrounds,...row.borders,...row.pets,...row.titles,...row.badges])assert(sixSql.includes(id),id+' must agree with six-set SQL candidate');
}
console.log('PASS: six-set authority is explicitly gated, revocation fails closed and legacy authority remains unchanged');


assert.deepEqual(ultraLuxeGrantProjection(sixIds,true,true).pets,[]);
const alias='premium:draconic-dominion:vharaxis-eternal-flame';
const retired=withVerifiedUltraLuxeGrants({...base,character:{...hero,selectedCosmeticPetId:alias},account:{...base.account,unlockedCosmeticPetIds:['PET_001',alias,retiredPetByCollection[b.id]]}},sixIds,true,true);
assert.equal(retired.character.selectedCosmeticPetId,undefined);
assert.deepEqual(retired.account.unlockedCosmeticPetIds,['PET_001']);
assert.equal(withVerifiedUltraLuxeGrants({...base,character:{...hero,selectedCosmeticPetId:'PET_001'}},sixIds,true,true).character.selectedCosmeticPetId,'PET_001');
console.log('PASS: retired Deluxe pets cannot be granted or selected; ordinary pets preserved');
