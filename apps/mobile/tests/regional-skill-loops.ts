import {GATHERING,RECIPES} from '../src/content/skills';
import {HERB_NODES} from '../src/content/herbalism';
import {EXPLORATION_ROUTES} from '../src/content/exploration';
import {HOLY_WATER_SOURCES} from '../src/content/faith';
import {MONSTERS} from '../src/content/monsters';
import {itemDef} from '../src/content/items';
import {processingRecipeDef} from '../src/core/processing';
import {worldChapterForRegionId,SUNSCAR_CHAPTER_ZONE_NAMES,FROSTMARCH_CHAPTER_ZONE_NAMES} from '../src/content/world-chapters';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}
const gather=(id:string)=>GATHERING.find(row=>row.id===id);
const recipe=(id:string)=>RECIPES.find(row=>row.id===id);
// SUNSCAR and FROSTMARCH name chapters whose sub-areas were promoted to independent
// regions, so a node's zoneId is now a member region (THAWGATE, SAFFRON_GATE, ...) rather
// than the chapter. Accept either, so a row reads the same whether its label is a region
// (GREENFIELDS) or a chapter: what each loop must prove is locality, not a literal ID.
const inRegionGroup=(zoneId:string|undefined,label:string)=>!!zoneId&&(zoneId===label||worldChapterForRegionId(zoneId)?.id===label);

for(const [region,mine,wood,smelt] of [
 ['SUNSCAR','SUNSTONE_OUTCROP','DUNEWOOD_TREE','SMELT_SUNSTONE_INGOT'],
 ['FROSTMARCH','FROSTIRON_VEIN','WHITEPINE_TREE','SMELT_FROSTIRON_INGOT'],
 ['ASHLANDS','BLACKGLASS_VEIN','CINDERWOOD_TREE','SMELT_BLACKGLASS_INGOT'],
] as const){
 ok(inRegionGroup(gather(mine)?.zoneId,region),region+' must have regional Mining');
 ok(inRegionGroup(gather(wood)?.zoneId,region),region+' must have regional Woodcutting');
 const r=recipe(smelt);ok(r?.repeatableTraining&&r.inputs.length>=2,region+' metal processing must be repeatable and cross-skill');
 const mineItem=gather(mine)!.itemId,woodItem=gather(wood)!.itemId;
 ok(r!.inputs.some(x=>x.itemId===mineItem)&&r!.inputs.some(x=>x.itemId===woodItem),region+' smelting must consume its ore and wood fuel');
}
ok(gather('GREENFIELDS_COPPER_OUTCROP')?.zoneId==='GREENFIELDS'&&gather('GREENFIELDS_COPPER_OUTCROP')?.unlockLevel===1,'Starting region must provide accessible Mining before Old Mines unlocks');
ok(inRegionGroup(gather('OASIS_CARP_POOL')?.zoneId,'SUNSCAR')&&inRegionGroup(gather('GLASSFIN_POOL')?.zoneId,'SUNSCAR'),'Sunscar Fishing must have regional progression');
ok(inRegionGroup(gather('ICEFISH_POOL')?.zoneId,'FROSTMARCH'),'Frostmarch Fishing must have regional progression');
ok(recipe('COOK_OASIS_CARP')?.inputs.some(x=>x.itemId==='OASIS_CARP'),'Sunscar Fishing must feed Cooking');
ok(recipe('COOK_GLASSFIN_FEAST')?.inputs.some(x=>x.itemId==='GLASSFIN'),'Sunscar advanced Fishing must feed Cooking');
ok(recipe('COOK_ICEFISH')?.inputs.some(x=>x.itemId==='ICEFIN')&&recipe('COOK_ICEFISH')?.inputs.some(x=>x.itemId==='WINTERMINT'),'Frostmarch Cooking must combine Fishing and Herbalism');
for(const [region,fish,cook,fuel] of [
 ['GREENFIELDS','MEADOW_PERCH','COOK_MEADOW_PERCH','GREENWOOD_LOG'],
 ['SILVERBROOK','SILVERFIN','COOK_SILVERFIN','GREENWOOD_LOG'],
 ['IRONWOOD','ROOTSTREAM_TROUT','COOK_ROOTSTREAM_TROUT','IRONWOOD_LOG'],
 ['OLD_MINES','CAVE_LOACH','COOK_CAVE_LOACH','CROWNWOOD_LOG'],
 ['KINGS_ROAD','CROWN_CARP','COOK_CROWN_CARP','CROWNWOOD_LOG'],
 ['SUNSCAR','OASIS_CARP','COOK_OASIS_CARP','DUNEWOOD'],
 ['FROSTMARCH','ICEFIN','COOK_ICEFISH','WHITEPINE_LOG'],
 ['ASHLANDS','EMBERFIN','COOK_EMBERFIN','CINDERWOOD_LOG'],
] as const){
 ok(GATHERING.some(x=>x.skillId==='fishing'&&inRegionGroup(x.zoneId,region)&&x.itemId===fish),region+' must have a local Fishing sustain source');
 const cooking=recipe(cook);
 ok(cooking?.inputs.some(x=>x.itemId===fish),region+' local fish must feed Cooking');
 ok(cooking?.inputs.some(x=>x.itemId===fuel),region+' Cooking must consume appropriate Woodcutting fuel');
 ok(cooking?.repeatableTraining,region+' fish recipe must be repeatable timed Cooking');
 ok(itemDef(cooking!.output.itemId).type==='food',region+' fish recipe must output equippable combat food');
 ok(processingRecipeDef(cook)?.skillId==='cooking',region+' fish recipe must be executable through timed Cooking processing');
}
ok(HERB_NODES.some(x=>x.id==='WINTERMINT_PATCH'&&inRegionGroup(x.zoneId,'FROSTMARCH')),'Wintermint must have a Frostmarch Herbalism source');

for(const region of ['SUNSCAR','FROSTMARCH','ASHLANDS'])ok(EXPLORATION_ROUTES.some(x=>inRegionGroup(x.zoneId,region)),region+' must have Exploration progression');
for(const monsterId of HOLY_WATER_SOURCES.map(x=>x.monsterId))ok(MONSTERS.some(x=>x.id===monsterId),'Faith Holy Water source must resolve');
// A monster's zone is a display name, and the promoted regions carry their own
// (Scorchwind Flats, Whitepine Reach, ...) instead of the chapter's. Match the chapter's
// zone-name set so a source anywhere in the chapter still satisfies the loop.
ok(HOLY_WATER_SOURCES.some(x=>SUNSCAR_CHAPTER_ZONE_NAMES.has(MONSTERS.find(m=>m.id===x.monsterId)?.zone??'')),'Faith must have a Sunscar source');
ok(HOLY_WATER_SOURCES.some(x=>FROSTMARCH_CHAPTER_ZONE_NAMES.has(MONSTERS.find(m=>m.id===x.monsterId)?.zone??'')),'Faith must have a Frostmarch source');
ok(HOLY_WATER_SOURCES.some(x=>MONSTERS.find(m=>m.id===x.monsterId)?.zone==='Ashlands'),'Faith must have an Ashlands source');
ok(MONSTERS.some(x=>SUNSCAR_CHAPTER_ZONE_NAMES.has(x.zone))&&MONSTERS.some(x=>FROSTMARCH_CHAPTER_ZONE_NAMES.has(x.zone))&&MONSTERS.some(x=>x.zone==='Ashlands'),'Combat must retain targets through every released late region');

console.log(JSON.stringify({status:'PASS',regionalGathering:GATHERING.length,herbalismNodes:HERB_NODES.length,recipes:RECIPES.length,explorationRoutes:EXPLORATION_ROUTES.length,faithSources:HOLY_WATER_SOURCES.length},null,2));
