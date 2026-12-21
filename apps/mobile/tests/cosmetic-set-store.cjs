const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript');
const src=path.join(__dirname,'../src');
const cache=new Map();
function load(file){
 const full=path.join(src,file+'.ts');if(cache.has(full))return cache.get(full);
 const mod={exports:{}};cache.set(full,mod.exports);
 const out=ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('exports','module','require',out)(mod.exports,mod,r=>load(path.posix.join(path.posix.dirname(file),r)));
 cache.set(full,mod.exports);return mod.exports;
}
const store=load('content/cosmetic-set-store'),sets=store.COSMETIC_STORE_SETS;
// The release lineup: two Luxe sets first, then the eight standard sets. Nothing else.
assert.deepEqual(sets.map(s=>s.id),['ascendant-sakura-enchantment','ascendant-stormforged-sovereign','frostbound','tideborne','briarbound','amberglass','crimson-oath','nightreaver','amethyst-sanctum','sunforged-crown']);
assert.deepEqual(sets.map(s=>s.tier),['luxe','luxe',...Array(8).fill('standard')]);
assert(!JSON.stringify(sets).match(/draconic|paradox|gloamward|celestial|abyssal/i),'no retired or deleted set is listed');
assert.equal(new Set(sets.map(s=>s.sku)).size,10);
for(const set of sets){
 assert(set.name&&set.tagline&&/^#[0-9a-f]{6}$/i.test(set.accent),set.id);
 // No price exists yet, so nothing is on sale.
 assert.equal(set.price,null);
 const kinds=set.pieces.map(p=>p.kind);
 assert.deepEqual(kinds.slice(0,5),['frame','background','effect','portrait','portrait'],set.id);
 // Standard sets grant a name colour alongside their five pieces; only Luxe adds a title and badge.
 assert.deepEqual(kinds.slice(5),set.tier==='luxe'?['title','badge','name']:['name'],set.id);
 assert.equal(new Set(set.pieces.map(p=>p.id)).size,set.pieces.length);
 assert(set.pieces.every(p=>p.name&&p.id));
 assert.equal(set.pieces[0].id,set.borderId);assert.equal(set.pieces[1].id,set.backgroundId);assert.equal(set.pieces[2].id,set.effectId);
 assert.deepEqual(set.pieces.filter(p=>p.kind==='portrait').map(p=>p.id),[...set.portraitIds]);
 // Ownership shown in the Store follows the account's real unlock lists.
 const none={account:{}};assert.equal(store.cosmeticStoreOwnedPieces(none,set).size,0);
 const all={account:{unlockedProfileBorderIds:[set.borderId],unlockedProfileBackgroundIds:[set.backgroundId],unlockedProfileEffectIds:[set.effectId],unlockedProfileIconIds:[...set.portraitIds],unlockedTitleIds:set.titleId?[set.titleId]:[]}};
 assert.equal(store.cosmeticStoreOwnedPieces(all,set).size,set.pieces.length,set.id);
 const frameOnly={account:{unlockedProfileBorderIds:[set.borderId]}};
 assert(!store.cosmeticStoreOwnedPieces(frameOnly,set).has(set.portraitIds[0]));
}
assert.equal(store.COSMETIC_STORE_CHECKOUT_OPEN,false);
// The screen previews on the real profile scene. It now previews the picked set through one
// memoised scene rather than one per set, and buys only through the handler it is given.
const ui=fs.readFileSync(path.join(src,'components/StoreCosmeticsCatalog.tsx'),'utf8');
assert(ui.includes('<PublicProfileScene profile={profile}')&&ui.includes("accessibilityState={{disabled:true}}"));
assert(ui.includes('onPress={canBuy?()=>onBuy!(set.sku):undefined}'),'purchases go through the injected handler, never a call of its own');
assert(!/supabase|fetch\(|onChange|purchase\(|grant/i.test(ui.replace(/Verified server grant/g,'')),'the catalogue performs no purchase, grant or network call');
const flags=fs.readFileSync(path.join(src,'core/release-flags.ts'),'utf8');
assert(flags.includes('PROFILE_COSMETICS_STORE_RELEASED=true'),'the Cosmetics tab is released and must stay bound to an explicit flag');
console.log('cosmetic-set-store PASS');
