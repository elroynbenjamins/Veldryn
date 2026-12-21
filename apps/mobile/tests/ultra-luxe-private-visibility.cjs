const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');

const source=fs.readFileSync(path.join(__dirname,'../src/core/ultra-luxe-cosmetics.ts'),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const mod={exports:{}};new Function('exports','module','require',js)(mod.exports,mod,require);
const {isUltraLuxeProfileCosmetic,ownsUltraLuxeProfileCosmetic,ultraLuxeProfileCosmeticVisible,isUltraLuxeBadge}=mod.exports;

// No scene, frame or pet is registered here any more: the two retained Luxe sets are
// discovered through their verified collection grant, and deleted set IDs are ordinary unknown IDs.
const deleted={background:'ascendant-celestial-astral-sanctum',border:'ascendant-celestial-crown-of-the-cosmos',pet:'ascendant-celestial-aetherion'};
const owned={account:{unlockedProfileBackgroundIds:[deleted.background],unlockedProfileBorderIds:[deleted.border],unlockedCosmeticPetIds:[deleted.pet]}};
for(const kind of ['background','border','pet']){
 const id=deleted[kind];
 assert.equal(isUltraLuxeProfileCosmetic(kind,id),false,kind+' of a deleted set is not registered');
 assert.equal(ownsUltraLuxeProfileCosmetic(owned,kind,id),false,kind+' of a deleted set is never owned as ultra-luxe');
 assert.equal(ultraLuxeProfileCosmeticVisible(owned,kind,id),kind!=='pet',kind+': retired pet stays hidden');
}
for(const badge of ['ascendant_sakura_blossom_crest','ascendant_stormforged_wolf_crest'])assert(isUltraLuxeBadge(badge),'retained Luxe badge is private ultra-luxe');
for(const badge of ['ascendant_sovereign_of_stars','ascendant_monarch_of_deep'])assert(!isUltraLuxeBadge(badge),'deleted Luxe badge is gone');

const cosmetics=fs.readFileSync(path.join(__dirname,'../src/core/profile-cosmetics.ts'),'utf8');
assert(cosmetics.includes("if(isUltraLuxeProfileCosmetic(kind,id))return canUseProfileCosmetic(state,kind,id)"),
 'scene/frame release discovery must reduce to ownership for ultra-luxe items');
assert(!fs.existsSync(path.join(__dirname,'../src/core/ascendant-cosmetics.ts')),'the Celestial id registry is deleted');
const flags=fs.readFileSync(path.join(__dirname,'../src/core/release-flags.ts'),'utf8');
assert(!flags.includes('ASCENDANT_CELESTIAL_VISUALS_RELEASED'),'ultra-luxe visuals must have no public release flag');
console.log('Ultra-luxe visibility: deleted set IDs are unregistered, retained badges private, never a public locked/released entry.');
