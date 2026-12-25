import {ITEMS} from '../content/items';
 import {LEGACY_GEM_ITEM_IDS} from '../content/gem-reward-identities-v2';
 import {GEM_TRANSITION_ENABLED_V2} from '../content/gem-transition-v2';
import {GEM_ITEMS_V1,RAW_GEM_ITEMS_V1} from '../content/gems-v1';
import {GATHERING,RECIPES} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import {MINING_ESSENCE_BY_ZONE} from '../content/mining-essence';
import {MONSTERS,monsterRewardDisplayV2} from '../content/monsters';
import {COMBAT_COMPANIONS,COMPANION_SANCTUARY_CONFIG,PARTY_SIGIL_COMPANIONS_DISCOVERABLE} from '../content/combat-companions';
import {PARTY_EVENT_COMPANION_IDS} from '../content/party-event-companions-v1';
import {COMPANION_MISSIONS,COMPANION_WEEKLY_CHALLENGES,COMPANION_MONTHLY_COMPLETION_REWARD} from '../../../../backend/src/server/companions/content';
import {seasonalQuestRewardOptions} from './seasonal-quests';
import {workingTowardItemSourceEntries} from './working-toward';
import {itemRarity,type ItemRarity} from './item-rarity';
import type {GameState} from './types';
import type {WorkingTowardDestination} from './working-toward';

export type ResourceCategory='All'|'Companions'|'Mining'|'Woodcutting'|'Fishing'|'Herbalism'|'Hunting'|'Gems'|'Combat'|'Crafting'|'Other';
export const RESOURCE_CATEGORIES:ResourceCategory[]=['All','Companions','Mining','Woodcutting','Fishing','Herbalism','Hunting','Gems','Combat','Crafting','Other'];
export type ResourceCodexEntry={id:string;name:string;category:Exclude<ResourceCategory,'All'>;rarity:ItemRarity;virtual:boolean;companionRelated:boolean};
export type ResourceCodexSource={title:string;detail:string;kind:'item'|'companion';destination?:WorkingTowardDestination;available?:boolean;status?:'ready'|'travel'|'locked'|'info';availabilityDetail?:string};
const SPECIAL_RESOURCES:ResourceCodexEntry[]=[
 {id:'essence',name:'Companion Essence',category:'Companions',rarity:'rare',virtual:true,companionRelated:true},
 {id:'bondstones',name:'Bondstones',category:'Companions',rarity:'epic',virtual:true,companionRelated:true},
 {id:'TRIAL_SANCTUARY_MATERIAL',name:'Sanctuary Material',category:'Companions',rarity:'rare',virtual:true,companionRelated:true},
];
const resourceNames=new Map(ITEMS.map(item=>[item.id,item.name]));
const knownIds=new Set(resourceNames.keys());
const companionMaterialIds=(()=>{
 const ids=new Set<string>(['EVENT_BONDBLOOM','TRIAL_SANCTUARY_MATERIAL']);
 for(const companion of COMBAT_COMPANIONS){
  if(companion.ascensionMaterialId)ids.add(companion.ascensionMaterialId);
  for(const cost of companion.ascensionMaterialCosts??[])ids.add(cost.itemId);
 }
 for(const config of Object.values(COMPANION_SANCTUARY_CONFIG))if(config.materialId)ids.add(config.materialId);
 for(const mission of COMPANION_MISSIONS){
  for(const source of [mission.costs?.materials,mission.baseRewards?.materials,mission.bonusRewards?.materials]){
   for(const id of Object.keys(source??{}))ids.add(id);
  }
 }
 for(const challenge of COMPANION_WEEKLY_CHALLENGES)for(const id of Object.keys(challenge.rewards.materials??{}))ids.add(id);
 for(const id of Object.keys(COMPANION_MONTHLY_COMPLETION_REWARD.materials))ids.add(id);
 return ids;
})();
const gatheringSkill=new Map<string,string>();
for(const node of [...GATHERING,...HERB_NODES])if(!gatheringSkill.has(node.itemId))gatheringSkill.set(node.itemId,node.skillId);
for(const essence of Object.values(MINING_ESSENCE_BY_ZONE))gatheringSkill.set(essence.itemId,'mining');
const monsterItems=new Set(MONSTERS.flatMap(monster=>monsterRewardDisplayV2(monster).map(drop=>drop.itemId)));
const craftItems=new Set(RECIPES.map(recipe=>recipe.output.itemId));
const recipeIngredientIds=new Set(RECIPES.flatMap(recipe=>recipe.inputs.map(input=>input.itemId)));
function categoryFor(id:string,type:string):ResourceCodexEntry['category']{
 if(type==='gem')return 'Gems';
 const skill=gatheringSkill.get(id);
 if(skill==='mining'||skill==='woodcutting'||skill==='fishing'||skill==='herbalism'||skill==='hunting')return skill[0].toUpperCase()+skill.slice(1) as ResourceCodexEntry['category'];
 if(monsterItems.has(id))return 'Combat';
 if(craftItems.has(id))return 'Crafting';
 return 'Other';
}
const titleFromId=(id:string)=>id.toLowerCase().split('_').map(part=>part?part[0].toUpperCase()+part.slice(1):part).join(' ');
/** Build the immutable catalog once. Gameplay updates never need to rebuild its names or categories. */
const V1_GEM_IDS:ReadonlySet<string>=new Set([...GEM_ITEMS_V1,...RAW_GEM_ITEMS_V1].map(item=>item.id));
const CATALOG:readonly ResourceCodexEntry[]=(()=>{
 const entries:ResourceCodexEntry[]=ITEMS.filter(item=>(item.type==='material'||item.type==='gem')&&!(GEM_TRANSITION_ENABLED_V2&&(LEGACY_GEM_ITEM_IDS.has(item.id)||V1_GEM_IDS.has(item.id)))).map(item=>({
  id:item.id,name:item.name,category:categoryFor(item.id,item.type),rarity:itemRarity(item),virtual:false,companionRelated:companionMaterialIds.has(item.id),
 }));
 for(const special of SPECIAL_RESOURCES)entries.push(special);
 // Backend companion reward materials may not yet be regular Inventory items.
 for(const id of companionMaterialIds)if(!knownIds.has(id)&&!SPECIAL_RESOURCES.some(row=>row.id===id))
  entries.push({id,name:titleFromId(id),category:'Companions',rarity:'common',virtual:true,companionRelated:true});
 return Object.freeze(entries.sort((a,b)=>a.name.localeCompare(b.name)).map(entry=>Object.freeze(entry)));
})();
const ENTRY_BY_ID=new Map(CATALOG.map(entry=>[entry.id,entry]));
export function resourceCodexEntries():readonly ResourceCodexEntry[]{return CATALOG;}
export function resourceCodexEntryById(id:string){return ENTRY_BY_ID.get(id);}
/** Companion materials stay discoverable in their natural type and the companion filter. */
export function resourceCodexMatchesCategory(entry:ResourceCodexEntry,category:ResourceCategory){
 return category==='All'||category==='Companions'&&entry.companionRelated||entry.category===category;
}
const ENTRIES_BY_CATEGORY=new Map<ResourceCategory,readonly ResourceCodexEntry[]>(RESOURCE_CATEGORIES.map(category=>[category,Object.freeze(CATALOG.filter(entry=>resourceCodexMatchesCategory(entry,category)))]));
export function resourceCodexCategoryEntries(category:ResourceCategory):readonly ResourceCodexEntry[]{return ENTRIES_BY_CATEGORY.get(category)??CATALOG;}
export function resourceCodexQuantity(state:GameState,entry:ResourceCodexEntry){
 if(entry.id==='essence')return state.account.companionEssence??0;
 if(entry.id==='bondstones')return state.account.bondstones??0;
 const inventory=[...state.inventory.stacks,...state.bank.stacks].reduce((count,stack)=>count+(stack.itemId===entry.id?stack.quantity:0),0);
 return inventory+(state.account.companionMaterials?.[entry.id]??0);
}
/** Source-of-truth companion uses, computed once alongside the Codex catalog. */
const companionUses=new Map<string,Set<string>>();
const recordUse=(id:string,description:string)=>{
 const uses=companionUses.get(id)??new Set<string>();
 uses.add(description);
 companionUses.set(id,uses);
};
for(const companion of COMBAT_COMPANIONS){
 // The companion of a closed shop is not announced on the materials everybody owns.
 if(!PARTY_SIGIL_COMPANIONS_DISCOVERABLE&&PARTY_EVENT_COMPANION_IDS.has(companion.id))continue;
 if(companion.ascensionMaterialId)recordUse(companion.ascensionMaterialId,companion.name+' ascensions');
 for(const cost of companion.ascensionMaterialCosts??[])
  recordUse(cost.itemId,companion.name+(cost.tier==='mastery'?' Mastery':' Ascension '+cost.tier));
}
for(const [upgrade,config] of Object.entries(COMPANION_SANCTUARY_CONFIG)){
 if(config.materialId)recordUse(config.materialId,titleFromId(upgrade.replace(/([a-z])([A-Z])/g,'$1_$2'))+' upgrade');
}
for(const mission of COMPANION_MISSIONS){
 for(const id of Object.keys(mission.costs?.materials??{}))
  recordUse(id,'Sanctuary Expedition provisions');
}
/** Exact known companion consumers only; never substitute the Codex's generic fallback. */
export function companionMaterialUseLabels(itemId:string):readonly string[]{
 return [...(companionUses.get(itemId)??[])];
}
export function resourceCodexUse(entry:ResourceCodexEntry){
 if(entry.id==='essence')return 'Companion training, ascension, techniques and Sanctuary upgrades.';
 if(entry.id==='bondstones')return 'Companion ascensions and Prestige Mastery.';
 if(entry.id==='TRIAL_SANCTUARY_MATERIAL')return 'Higher-tier companion ascensions and Sanctuary progression.';
 if(entry.companionRelated){
  const uses=companionMaterialUseLabels(entry.id);
  return uses.length?uses.slice(0,5).join(' · ')+(uses.length>5?` · +${uses.length-5} more`:''):'Companion ascensions, Sanctuary upgrades or expedition provisions. Check the companion screen for exact costs.';
 }
 if(entry.id==='ASTERFALL_MINERAL_ESSENCE')return 'Rare Mining find used for +1 to +4 enchanting improvements on Tier 1 and Tier 2 equipment. Verdant Binding Resin is reserved for forging the equipment.';
 if(entry.category==='Gems')return 'Equipment gem sockets and gem progression.';
 return recipeIngredientIds.has(entry.id)?'Crafting recipes.':'No specific use is listed in the Codex.';
}
function computeCompanionSources(id:string):ResourceCodexSource[]{
 const sources:ResourceCodexSource[]=[];
 const add=(title:string,detail:string)=>{if(!sources.some(row=>row.title===title))sources.push({title,detail,kind:'companion'});};
 if(id==='essence'){
  add('Exploration','Complete scouting assignments for Companion Essence rewards.');
  add('Sanctuary Essence Basin','Claim the Essence generated by an upgraded Essence Basin.');
  add('Duplicate Companions','Duplicate companion rewards can convert to Essence.');
 }
 if(id==='bondstones'){
  add('Exploration','Complete qualifying scouting assignments of at least two hours. Two guaranteed per account per week, with up to one additional rare reward.');
  add('Fallen Knight weekly rematch','A limited weekly Bondstone reward for eligible Fallen Knight rematch clears.');
 }
 if(id==='TRIAL_SANCTUARY_MATERIAL'){
  add('Exploration','Earn Sanctuary Materials through qualifying guaranteed Bondstone rewards.');
 }
 for(const mission of COMPANION_MISSIONS){
  const base=mission.baseRewards?.materials?.[id]??0,bonus=mission.bonusRewards?.materials?.[id]??0;
  if(base>0||bonus>0)add(mission.name,base>0?'Exploration assignment reward.':'Bonus Exploration assignment reward (chance-based).');
 }

 return sources;
}
const companionSourcesCache=new Map<string,readonly ResourceCodexSource[]>();
/** Cache static reward metadata only, never player-dependent unlocks or balances. */
function companionSourcesFor(id:string):readonly ResourceCodexSource[]{
 const cached=companionSourcesCache.get(id);
 if(cached)return cached;
 const entries=Object.freeze(computeCompanionSources(id).map(source=>Object.freeze(source)));
 companionSourcesCache.set(id,entries);
 return entries;
}
const SOURCE_ORDER={ready:0,travel:1,locked:2,info:3} as const;
/** Source availability is recomputed for the selected resource from the latest state.
 * Unlike full Inventory inspection this does not run costly acquisition projections. */
export function resourceCodexSources(state:GameState,entry:ResourceCodexEntry):ResourceCodexSource[]{
 const sources:ResourceCodexSource[]=[];
 if(!entry.virtual){
  for(const source of workingTowardItemSourceEntries(state,entry.id)){
   sources.push({title:source.title,detail:source.destination.detail,kind:'item',destination:source.destination,
    available:source.availability.canNavigate,status:source.availability.status,availabilityDetail:source.availability.status==='ready'?undefined:source.availability.detail});
  }
 }
 // Quest reward choices come from the same authoritative option builder as claims.
 if(!entry.virtual&&state.character){
  // Match the rarity bands that rarityFor actually generates, not every possible cache argument.
  const bands=[['daily',['common','uncommon','rare']],['weekly',['uncommon','rare','epic']],['monthly',['rare','epic','legendary']]] as const;
  for(const [period,rarities] of bands)for(const rarity of rarities){
   const reward=seasonalQuestRewardOptions(state,period,rarity).find(option=>option.rewardItemId===entry.id);
   if(reward){const detail='Possible reward option · '+reward.rewardItemQty+' per claim.';sources.push({kind:'item',title:titleFromId(rarity)+' '+period+' quest',detail,status:'info',available:true,destination:{kind:'contracts',button:'Open quests',detail}});}
  }
  if(entry.id==='RUNEBOUND_CORE'&&state.character.level<20)sources.push({kind:'item',title:'Rare monthly quest',detail:'Possible reward option · 3 per claim.',status:'locked',available:false,availabilityDetail:'Requires Level 20.'});
 }
 sources.push(...companionSourcesFor(entry.id));
 const seen=new Set<string>();
 return sources.filter(source=>{const key=source.kind+':'+source.title+':'+source.detail;if(seen.has(key))return false;seen.add(key);return true;})
  .sort((a,b)=>SOURCE_ORDER[a.status??'ready']-SOURCE_ORDER[b.status??'ready']);
}
