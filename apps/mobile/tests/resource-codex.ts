import {createCharacter,newGame} from '../src/core/game';
import {resourceCodexEntries,resourceCodexCategoryEntries,resourceCodexMatchesCategory,resourceCodexQuantity,resourceCodexSources,resourceCodexUse,companionMaterialUseLabels,RESOURCE_CATEGORIES} from '../src/core/resource-codex';
import {COMPANION_MISSIONS} from '../../../backend/src/server/companions/content';
import {recipeCodexUsesIngredient} from '../src/core/recipe-codex';
import {COMBAT_COMPANIONS} from '../src/content/combat-companions';

function assert(condition:unknown,message:string):asserts condition{if(!condition)throw new Error(message)}
const entries=resourceCodexEntries();
assert(entries.length>40,'Codex should include the full materials catalog');
assert(entries===resourceCodexEntries(),'Catalog should be created just once, not rebuilt on every screen entry');
assert(resourceCodexCategoryEntries('All')===resourceCodexCategoryEntries('All'),'Cached category should remain referentially stable');
assert(entries.every(row=>Boolean(row.id)&&Boolean(row.name)),'Codex entries must have IDs and names');
assert(new Set(entries.map(row=>row.id)).size===entries.length,'Codex IDs must not duplicate');
assert(RESOURCE_CATEGORIES.includes('Companions'),'Companion filter must exist');
const byId=(id:string)=>entries.find(row=>row.id===id);
for(const id of ['essence','bondstones','TRIAL_SANCTUARY_MATERIAL','COPPER_ORE','IRONWOOD_LOG']){
 assert(byId(id),'Required codex entry missing: '+id);
}
const companionMaterials=new Set(COMBAT_COMPANIONS.flatMap(def=>[def.ascensionMaterialId,...(def.ascensionMaterialCosts??[]).map(row=>row.itemId)].filter((id):id is string=>!!id)));
for(const id of companionMaterials)assert(!!byId(id)&&resourceCodexMatchesCategory(byId(id)!,'Companions'),'Ascension material not in companion filter: '+id);
assert(resourceCodexCategoryEntries('Companions').every(row=>row.companionRelated),'Companion category must contain only related materials');
assert(resourceCodexCategoryEntries('Mining').every(row=>row.category==='Mining'),'Mining filter must not pick unrelated resources');
assert(resourceCodexCategoryEntries('All').length===entries.length,'All filter should retain entire catalog');
for(const mission of COMPANION_MISSIONS){
 for(const id of Object.keys(mission.baseRewards.materials??{}))assert(byId(id)?.companionRelated,'Expedition reward material missing: '+id);
}
const state=createCharacter(newGame(Date.UTC(2026,9,30)),'IRONWARDEN','Codex Tester');
const bondstones=byId('bondstones')!;
const bondSources=resourceCodexSources(state,bondstones);
assert(bondSources.some(source=>source.title==='Exploration'),'Bondstones must list Exploration');
assert(bondSources.some(source=>source.title==='Fallen Knight weekly rematch'),'Bondstones must list weekly boss rematch');
assert(!bondSources.some(source=>/Trial/.test(source.title)),'Bondstones must not advertise retired Trials');
assert(bondSources.every(source=>source.kind==='companion'),'Companion currency sources should not navigate to inventory');
assert(resourceCodexQuantity(state,bondstones)===(state.account.bondstones??0),'Bondstones quantity should use account wallet');
assert(resourceCodexSources(state,byId('TRIAL_SANCTUARY_MATERIAL')!).some(source=>source.title==='Exploration'),'Sanctuary Material should show the replacement source');
const dust=byId('GEM_DUST')!;
const dustCodexSources=resourceCodexSources(state,dust);
assert(dustCodexSources.some(source=>source.title==='Gem Pouch · Dismantle Gems'&&source.destination?.kind==='inventory'&&source.destination.section==='gem_pouch'),
 'Gem Dust Codex must explain dismantling and offer direct Gem Pouch navigation');
const mineral=byId('ASTERFALL_MINERAL_ESSENCE')!;
assert(mineral?.category==='Mining'&&mineral.rarity==='rare','New mineral essence must appear in the Mining Codex with Rare rarity');
assert(resourceCodexSources(state,mineral).some(source=>source.title==='Copper Outcrop'&&source.status==='ready'),'Mining Essence source must navigate to immediately accessible Copper Outcrop');
const oreSources=resourceCodexSources(state,byId('COPPER_ORE')!);
assert(oreSources.some(source=>source.kind==='item'&&source.destination?.kind==='skills'),'Gathering materials should link to an actual gathering source');
assert(oreSources.every(source=>!source.availabilityDetail||source.status!=='ready'),'Availability copy should not display for ready sources');
const updatedState={...state,account:{...state.account,bondstones:5}};
assert(resourceCodexQuantity(updatedState,bondstones)===5,'Live wallet balances must not be cached across state updates');
assert(resourceCodexCategoryEntries('Companions').includes(bondstones),'Bondstones must appear under companion filter');
assert(resourceCodexUse(byId('RUNEBOUND_CORE')!).includes('Expedition Pens'),'Sanctuary upgrade material should show its exact use');
assert(resourceCodexUse(byId('AMBERGLASS')!).includes('Ascension'),'Regional ascension materials should show relevant companion uses');
assert(companionMaterialUseLabels('RUNEBOUND_CORE').includes('Runebound Sentry ascensions'),'Runebound Core inspector must identify its ascension consumer');
assert(companionMaterialUseLabels('RUNEBOUND_CORE').includes('Expedition Pens upgrade'),'Runebound Core inspector must identify Sanctuary consumer');
assert(companionMaterialUseLabels('ECHO_BAT_WING').length===0,'No generic companion use may be invented for an unresolved item');
console.log('PASS: Account Resource Codex cached catalog, companion categories, responsive sources and live balances');

const coreEntry=byId('RUNEBOUND_CORE')!;
const coreSources=resourceCodexSources(state,coreEntry);
assert(coreSources.some(source=>source.title==='Runebound Miner'&&source.detail.includes('3.8%')),'Core must expose normalized Miner odds');
assert(coreSources.some(source=>source.title==='Fallen Sentinel'&&source.detail.includes('5.7%')),'Core must expose normalized Sentinel odds');
assert(coreSources.some(source=>source.title==='Rare monthly quest'&&source.status==='locked'),'Core quest option must explain level gate');
const highState={...state,character:{...state.character!,level:20}};
assert(resourceCodexSources(highState,coreEntry).some(source=>source.title==='Rare monthly quest'&&source.detail.includes('3 per claim')&&source.status==='info'&&source.destination?.kind==='contracts'),'Core quest option must match eligible reward');
assert(recipeCodexUsesIngredient('RUNEBOUND_CORE').some(entry=>entry.outputId.startsWith('EQ2_')&&entry.recipe.inputs.some(input=>input.itemId==='RUNEBOUND_CORE'&&input.quantity===1)),'Live EQ2 recipes must appear in Core usage');

assert(!resourceCodexSources(highState,coreEntry).some(source=>source.title==='Legendary weekly quest'),'Unrolled quest rarities must not be advertised');
for(const entry of entries){const sources=resourceCodexSources(highState,entry);assert(sources.every(source=>!!source.title&&!!source.detail),'Incomplete source row: '+entry.id);assert(new Set(sources.map(source=>source.kind+':'+source.title+':'+source.detail)).size===sources.length,'Duplicate source row: '+entry.id);}

const uncatalogued=entries.filter(entry=>!resourceCodexSources(highState,entry).length).map(entry=>entry.id);
const unspecified=entries.filter(entry=>resourceCodexUse(entry)==='No specific use is listed in the Codex.').map(entry=>entry.id);
console.log('Resource source audit (level 20 fixture): '+JSON.stringify({entries:entries.length,noListedSource:uncatalogued,noSpecificUse:unspecified}));
