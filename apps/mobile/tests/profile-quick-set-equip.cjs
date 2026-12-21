const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map();
function load(file){
 file=path.resolve(file);
 if(cache.has(file))return cache.get(file).exports;
 const mod={exports:{}};cache.set(file,mod);
 const src=fs.readFileSync(file,'utf8');
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('exports','module','require',js)(mod.exports,mod,id=>{
  if(id==='./release-flags')return {PROFILE_ANIMATED_COSMETICS_RELEASED:false};
  if(!id.startsWith('.'))throw Error('Unexpected dependency '+id);
  return load(path.resolve(path.dirname(file),id+'.ts'));
 });return mod.exports;
}
const core=path.join(__dirname,'../src/core');
const {quickCosmeticSets,quickSetSelection,quickSetEquipped,undoQuickSet}=load(path.join(core,'profile-quick-set-equip.ts'));
const {PROFILE_COSMETIC_STORE_COLLECTIONS:standard}=load(path.join(core,'../content/profile-cosmetic-store.ts'));
const old={icon:'old-icon',scene:'old-scene',frame:'old-frame',effect:'old-effect',pet:'old-pet',title:'old-title'};
const empty={character:{id:'hero'},account:{entitlements:{profile_cosmetics_tester_v1:true}}};
assert.deepEqual(quickCosmeticSets(empty),[]);
assert.deepEqual(quickCosmeticSets({...empty,character:null}),[]);
// The deleted Gloamward set is no longer a store collection; every remaining set has a scene.
assert.deepEqual(standard.map(row=>row.id),['frostbound','amberglass','briarbound']);
for(const row of standard){
 const account={...empty.account,unlockedProfileBorderIds:[row.border.itemId],unlockedProfileEffectIds:[row.effect.itemId],unlockedProfileIconIds:row.portraits.map(p=>p.id)};
 const state={...empty,account};
 assert.equal(quickCosmeticSets(state).length,1);
 const set=quickCosmeticSets(state)[0];assert.equal(set.choices.length,2);
 assert.deepEqual(quickCosmeticSets({...state,account:{...account,entitlements:{}}}),quickCosmeticSets(state));
 for(const choice of set.choices){
  const next=quickSetSelection(state,old,set.id,choice.id);
  assert.deepEqual(next,{...old,scene:'cosmetic:'+row.id+':scene',icon:choice.id,frame:row.border.itemId,effect:row.effect.itemId});
  assert(quickSetEquipped(next,choice));assert(!quickSetEquipped(old,choice));
  assert.deepEqual(undoQuickSet(next,old,next),old);
  assert.deepEqual(undoQuickSet({...next,frame:'new-frame',pet:'new-pet'},old,next),{...old,frame:'new-frame',pet:'new-pet'});
 }
 assert.equal(quickSetSelection(state,old,set.id,'bad'),null);
 for(const key of ['unlockedProfileBorderIds','unlockedProfileEffectIds','unlockedProfileIconIds']){
  assert.deepEqual(quickCosmeticSets({...state,account:{...account,[key]:[]}}),[]);
 }
}
// Pieces of deleted sets never form a quick set, even when an account still owns them.
assert(!fs.existsSync(path.join(core,'profile-premium-cosmetics.ts')));
assert.deepEqual(standard.map(row=>row.id).filter(id=>id==='gloamward'),[]);
{const stale={...empty,account:{...empty.account,unlockedProfileBackgroundIds:['premium:celestial-sovereign:astral-sanctum','premium:abyssal-majesty:forgotten-abyss','cosmetic:gloamward:scene'],unlockedProfileBorderIds:['premium:celestial-sovereign:crown-of-cosmos','premium:abyssal-majesty:crown-of-the-depths','cosmetic:gloamward:arcane-frame'],unlockedProfileEffectIds:['premium:celestial-sovereign:celestial-alignment','premium:abyssal-majesty:call-of-the-deep','effect_gloamward_wisps'],unlockedProfileIconIds:['cosmetic:gloamward:portrait-seer','cosmetic:gloamward:portrait-magus']}};
 assert.deepEqual(quickCosmeticSets(stale),[]);}
const ui=fs.readFileSync(path.join(__dirname,'../src/components/profile/ProfileLookPanel.tsx'),'utf8');
assert(ui.includes("chip==='set'?<View")&&ui.includes('quickSets.map(set=>'));
assert(ui.includes('quickSetSelection(stateRef.current,before,setId,choiceId)'));
assert(ui.includes('accountRef.current!==next.accountId||!base.character||base.character.id!==next.characterId'));
assert(ui.includes('...next.patch'));
assert(ui.includes('undoQuickSet(current,before,next)'));
assert(ui.includes('selectionScopeRef.current!==scope'));
assert(ui.includes('await onChangeRef.current(applyWardrobeEquipped(base,rebased))'));
console.log('PASS: quick cosmetic set eligibility, exact owned IDs, per-character scope, independent pieces and targeted undo');
