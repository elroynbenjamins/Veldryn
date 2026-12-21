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
 assert.deepEqual(kinds.slice(5),set.tier==='luxe'?['title','badge','name']:['name'],set.id);
 // Standard sets bring one solid name colour matched to the set; Luxe sets an animated style.
 assert.equal(set.tier==='standard'?/^#[0-9A-F]{6}$/.test(set.nameColor):set.nameColor===undefined,true,set.id);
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
// The screen previews on the real profile scene and has no purchase handler.
const ui=fs.readFileSync(path.join(src,'components/StoreCosmeticsCatalog.tsx'),'utf8');
assert(ui.includes('<PublicProfileScene profile={profile}')&&ui.includes("accessibilityState={{disabled:true}}"));
assert(!/supabase|fetch\(|onChange|purchase\(|grant/i.test(ui.replace(/Verified server grant/g,'')),'the catalogue performs no purchase, grant or network call');
const flags=fs.readFileSync(path.join(src,'core/release-flags.ts'),'utf8');
assert(flags.includes('PROFILE_COSMETICS_STORE_RELEASED=false'),'the Cosmetics tab stays hidden until release is approved');
// A set's name colour is wearable only by its owner, with or without VIP+, and the server
// migration carries exactly the same frame-to-colour list.
const colors=load('core/standard-set-name-colors'),nameStyle=load('core/player-name-style');
const sql=fs.readFileSync(path.join(__dirname,'../../../backend/supabase/migrations/20261221120000_standard_set_name_colors_v1.sql'),'utf8');
assert.deepEqual([...sql.matchAll(/\('(cosmetic:[^']+)','(#[0-9A-F]{6})'\)/g)].map(m=>m[1]+m[2]),colors.STANDARD_SET_NAME_COLORS.map(r=>r.borderId+r.color));
assert.equal(new Set(colors.STANDARD_SET_NAME_COLORS.map(r=>r.color)).size,8);
const frost=colors.STANDARD_SET_NAME_COLORS[0],solid={mode:'solid',solidColor:frost.color,animation:'none'};
const plain={account:{playerNameStyle:solid}},owner={account:{playerNameStyle:solid,unlockedProfileBorderIds:[frost.borderId]}};
assert.equal(nameStyle.effectivePlayerNameStyle(plain).mode,'default');
assert.deepEqual(nameStyle.effectivePlayerNameStyle(owner),solid);
assert.throws(()=>nameStyle.savePlayerNameStyle(plain,solid));
assert.deepEqual(nameStyle.savePlayerNameStyle(owner,solid).account.playerNameStyle,solid);
assert.throws(()=>nameStyle.savePlayerNameStyle(owner,{mode:'solid',solidColor:'#123456'}),'owning a set unlocks only that set\'s colour');
console.log('cosmetic-set-store PASS');
