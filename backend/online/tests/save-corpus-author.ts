/** Writes the synthetic saves read by save-corpus.ts. No player data: every state is built here from a
 * new game. The files are add-only. When a release changes a stored shape, add a case for it, run this
 * with the new release name and commit the new files next to the old ones, which must keep loading.
 *   node backend/dist/online/backend/online/tests/save-corpus-author.js 2026-12-24 */
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {characterTotalXpAtLevel,gatheringTotalXpAtLevel,totalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {createCharacter,effectiveStats,newGame,startCombat} from '../../../apps/mobile/src/core/game';
import {executeGameCommand} from '../../../apps/mobile/src/core/game-commands';
import {ITEMS} from '../../../apps/mobile/src/content/items';
import {isReleasedEquipmentItemId} from '../../../apps/mobile/src/content/equipment-release';
import {equipmentClassCompatible} from '../../../apps/mobile/src/core/equipment-class-compatibility';
import {WORLD_BOSS_GATHERING_PIECES_V64,WORLD_BOSS_GATHERING_SLOTS} from '../../../apps/mobile/src/content/world-boss-gathering-catalog-review';
import {worldBossGatheringBonusRange,worldBossGatheringInnateSpeedBps} from '../../../apps/mobile/src/core/world-boss-gathering-gear';
import type {ClassId,CraftedGearInstance,GameState,GearSlot} from '../../../apps/mobile/src/core/types';
import {compileGameplayCompactSkillsV2} from '../gameplay-tree-authority-v2';

export interface SavedCase{
 name:string;why:string;savedAtMs:number;state:GameState;
 /** Skill profile a story boss attempt receives from the server for this save. */
 storyBossSkills?:unknown;
 /** Database rows and the phone's unfinished action behind the scouting board. */
 scouting?:{accountId:string;migratedAt:string;sourceCharacterIds:string[];legacyXp:number;completedRouteIds:string[];createdAt:Record<string,string>;pending:Record<string,unknown>};
}
const NOW=Date.UTC(2026,11,24,9),ACCOUNT='00000000-0000-4000-8000-00000000c0de',SLOTS:readonly GearSlot[]=['weapon','offhand','helmet','chest','legs','gloves','boots','cape','amulet','ring'];
const hero=(index:number)=>`00000000-0000-4000-8000-${String(index).padStart(12,'0')}`;
const run=(state:GameState,type:string,args?:Record<string,unknown>,now=NOW)=>executeGameCommand(state,args?{type,args}:{type},now,{accountId:ACCOUNT,characterId:hero(1),randomRoll:.5}).state;

/** A Level 40 character with released gear, food, materials and trained professions. */
function veteran(classId:ClassId,index=1,level=40):GameState{
 let state=createCharacter(newGame(NOW-86400000),classId,'Corpus Hero');
 const wear:Partial<Record<GearSlot,string>>={},instanceIds:Partial<Record<GearSlot,string>>={},copies:CraftedGearInstance[]=[];
 for(const slot of SLOTS){
  const item=ITEMS.filter(row=>row.type==='gear'&&row.slot===slot&&(row.requiredLevel??1)<=level&&isReleasedEquipmentItemId(row.id)&&equipmentClassCompatible(row,classId))
   .sort((a,b)=>(b.requiredLevel??1)-(a.requiredLevel??1)||a.id.localeCompare(b.id))[0];
  if(!item)continue;
  const id=`corpus:${index}:${slot}`;wear[slot]=item.id;instanceIds[slot]=id;
  copies.push({id,itemId:item.id,ownerCharacterId:hero(index),rarity:'rare',quality:60,locked:false,acquireSource:'craft',sourceReceiptKey:id,createdAtMs:NOW-86400000,enhancement:{rank:2,failures:0,gemIds:[]}} as CraftedGearInstance);
 }
 state={...state,currentRegionId:'GREENFIELDS',
  skills:state.skills.map(row=>({...row,level:60,xp:(['mining','woodcutting','fishing','herbalism'].includes(row.skillId)?gatheringTotalXpAtLevel:totalXpAtLevel)(60)})),
  inventory:{...state.inventory,stacks:[{itemId:'COOKED_MEADOW_PERCH',quantity:900},{itemId:'RIVERHEART_DRAUGHT',quantity:4}].filter(row=>ITEMS.some(item=>item.id===row.itemId))},
  bank:{...state.bank,stacks:['DEWLEAF','GREENWOOD_LOG','COPPER_ORE','MEADOW_PERCH','CAVE_LOACH','CROWNWOOD_LOG','MOSS_FIBER','TEMPERING_DUST'].map(itemId=>({itemId,quantity:900}))},
  account:{...state.account,longTermAccountScopeId:ACCOUNT,craftedGearInstances:copies},
  character:{...state.character!,id:hero(index),level,xp:characterTotalXpAtLevel(level),gold:50000,equipment:wear,equipmentInstanceIds:instanceIds}};
 const food=ITEMS.filter(item=>item.type==='food'&&(item.heal??0)>0).map(item=>item.id);
 state.inventory.stacks=[...state.inventory.stacks.filter(row=>!food.includes(row.itemId)),...food.slice(0,3).map(itemId=>({itemId,quantity:400}))];
 state.character!.equippedFoodId=food[0];state.character!.foodQueueIds=food.slice(1,3);
 state.character!.currentHp=effectiveStats(state).hp;
 return state;
}
const wayfinderSkills=()=>compileGameplayCompactSkillsV2('WAYFINDER',40,{
 specializationId:'v2:spec:wayfinder:deadeye',capstoneId:null,
 activeSkills:[{skillId:'v2:skill:wayfinder:perfect_quarry',variantId:'v2:skill:wayfinder:perfect_quarry:sniper'},
  {skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'},
  {skillId:'v2:skill:wayfinder:hunter_mark',variantId:'v2:skill:wayfinder:hunter_mark:weak_point'}],
 talentRanks:{'v2:passive:wayfinder:quick_nock':3},signaturePassiveIds:[]});
const hunt=(state:GameState)=>startCombat(state,'MOSS_RAT',NOW,'balanced','open',{activeFromMs:1,
 projection:{accountId:ACCOUNT,characterId:state.character!.id,gameRevision:1,buildRevision:1,effects:{},effectFamilies:[],compactSkills:wayfinderSkills()}});

function cases():SavedCase[]{
 const list:SavedCase[]=[];
 const add=(name:string,why:string,state:GameState,extra:Partial<SavedCase>={})=>list.push({name,why,savedAtMs:NOW,state,...extra});

 let state=hunt(veteran('WAYFINDER'));
 state.character!.foodQueueIds=[state.character!.equippedFoodId!,'CORPUS_RETIRED_BREAD',...state.character!.foodQueueIds!,'COOKED_CAVE_LOACH','COOKED_CROWN_CARP','COOKED_SILVERFIN'];
 add('hunt-with-unreadable-food-queue','A stored food queue with a removed food, the equipped food twice and too many backups stopped every combat preview (1ee183366).',state);

 state=hunt(veteran('WAYFINDER'));
 Object.assign((state.activity as any).soloHuntTreeV2.compactSkills,{version:99});
 add('hunt-frozen-by-another-version','A hunt keeps the skill profile it started with; a reader with newer rules refused it (1ae9245ce, 8dd3c8593).',state);

 state=hunt(veteran('WAYFINDER'));
 Object.assign((state.activity as any).soloHuntTreeV2.compactSkills,{unresolved:['effect2_unknown_cause'],statBonus:{hp:9,attack:9,defense:9,healing:9,accuracy:9,speed:9,critChance:9,critMultiplier:9}});
 state=run(state,'queue_add',{kind:'gathering',id:'GREENWOOD_TREE'});
 add('hunt-frozen-with-unsupported-effect','A frozen effect the current engine does not support, and a stat bonus outside its bounds (86c926181).',state);

 state=run(veteran('DAWNKEEPER'),'alchemy_start',{id:'BREW_DEWLEAF_DRAUGHT',batches:20,batchMode:'selected'});
 state.activity!.brew!.inputsPerBatch=[{itemId:'DEWLEAF',quantity:10}];
 add('brew-paid-before-rebalance','A brew paid with the old amount could not be loaded after the recipe changed (7f7c482c3).',state);

 state=run(veteran('STONECALLER'),'processing_start',{id:'COOK_CAVE_LOACH',batches:30,batchMode:'selected'});
 state.activity!.processing!.inputsPerBatch=[{itemId:'CAVE_LOACH',quantity:3}];
 state=run(state,'queue_add',{kind:'gathering',id:'GREENWOOD_TREE'});
 add('meal-paid-before-firewood','Meals cooked before firewood was added reserved only fish.',state);

 state=veteran('IRONWARDEN');
 const [weapon,offhand,helmet]=state.account.craftedGearInstances!;
 weapon.enhancement={rank:3,failures:0,gemIds:['RENEWAL_SIGIL'],statGemId:'RENEWAL_SIGIL'};
 offhand.enhancement={rank:3,failures:0,gemIds:['CORPUS_RETIRED_GEM'],effectGemId:'CORPUS_RETIRED_GEM'};
 helmet.enhancement={rank:1,failures:0,gemIds:['CORPUS_RETIRED_GEM'],statGemId:'CORPUS_RETIRED_GEM',statGemRollPercent:110};
 state=run(run(state,'loadout_save',{index:0,name:'Worn set'}),'loadout_save',{index:1,name:'Old set'});
 Object.assign(state.character!.savedLoadouts![1],{foodId:'CORPUS_RETIRED_BREAD',companionId:'UNIT_999',petId:'corpus-retired-pet',
  equipment:{...state.character!.savedLoadouts![1].equipment,cape:'CORPUS_RETIRED_CAPE'},equipmentInstanceIds:{...state.character!.savedLoadouts![1].equipmentInstanceIds,cape:'corpus:gone'}});
 state=run(state,'start',{kind:'gathering',id:'GREENFIELDS_COPPER_OUTCROP'});
 add('retired-gems-in-worn-and-saved-gear','The loadout screen crashed on a removed gem or item in worn or saved gear (50d006f18).',state);

 state=veteran('BASTION');
 for(const slot of WORLD_BOSS_GATHERING_SLOTS){
  const piece=WORLD_BOSS_GATHERING_PIECES_V64.find(row=>row.slot===slot&&row.skill==='woodcutting')!,id=`wbgear:corpus-${slot}`;
  state.character!.equipment[slot]=piece.itemId;state.character!.equipmentInstanceIds![slot]=id;
  state.account.craftedGearInstances!.push({id,itemId:piece.itemId,ownerCharacterId:hero(1),rarity:'rare',quality:50,locked:false,acquireSource:'world_boss_chest',sourceReceiptKey:'corpus-'+slot,createdAtMs:NOW-3600000,
   enhancement:{rank:0,failures:0,gemIds:[]},gatheringRoll:{rollVersion:96,skill:'woodcutting',gatheringSpeedBasisPoints:worldBossGatheringInnateSpeedBps('rare',50),
    bonusStats:[{stat:'skill_xp',skill:'woodcutting',bonusBasisPoints:worldBossGatheringBonusRange('skill_xp','rare')[0]}]}} as CraftedGearInstance);
 }
 // The set replaced the crafted copies, which went back to the bank.
 state.bank.stacks.push(...state.account.craftedGearInstances!.filter(row=>row.id.startsWith('corpus:')).map(row=>({itemId:row.itemId,quantity:1,instanceId:row.id})));
 state=run(state,'start',{kind:'gathering',id:'GREENWOOD_TREE'});
 add('world-boss-gathering-set-worn','Ten World Boss gathering pieces (WB64) with a rolled bonus each, worn during the activity they speed up.',state);

 state=veteran('WAYFINDER');
 const storyBossSkills=structuredClone(wayfinderSkills()) as any;storyBossSkills.unresolved=['effect2_unknown_cause'];
 add('story-boss-with-unsupported-effect','A story boss refused to start when one selected effect was not supported there (9f66a58f0).',state,{storyBossSkills});

 state=veteran('RAVAGER');
 state=run(state,'start',{kind:'gathering',id:'GREENWOOD_TREE'});
 const forged=ITEMS.find(row=>row.id==='basic_sword')??ITEMS.find(row=>row.type==='gear')!;
 state.account.equipmentCraftingQueue=[
  {id:'corpus-ready',recipeId:'CORPUS_RETIRED_RECIPE',ownerCharacterId:hero(1),startedAtMs:NOW-7200000,completesAtMs:NOW-3600000,reservedGold:100,reservedInputs:[{itemId:'COPPER_ORE',quantity:4}]},
  {id:'corpus-running',recipeId:'CRAFT_'+forged.id,ownerCharacterId:hero(1),startedAtMs:NOW-600000,completesAtMs:NOW+86400000,reservedGold:100,reservedInputs:[{itemId:'COPPER_ORE',quantity:4}]}];
 add('forge-queue-with-retired-recipe','Forge jobs for recipes that are no longer in the catalogue keep what was paid.',state);

 const alt=hunt(veteran('WAYFINDER',2,12));state=veteran('DREADGUARD');
 const {character,inventory,overflow,activity,skills,quests,currentRegionId,unlockedMonsterIds,exploredRouteIds,defeatedBossIds}=alt;
 state={...state,exploredRouteIds:['SCOUT_KINGS_ROAD'],otherCharacters:[{character:character!,inventory,overflow,activity,skills,quests,currentRegionId,unlockedMonsterIds,exploredRouteIds,defeatedBossIds}]};
 state.account.craftedGearInstances!.push(...alt.account.craftedGearInstances!);
 state=run(state,'start',{kind:'gathering',id:'DEWLEAF_PATCH'});
 const legacyXp=state.skills.find(row=>row.skillId==='exploration')?.xp??0;
 state.account.explorationProgress={version:1,accountId:ACCOUNT,xp:legacyXp,retainedSlots:1} as GameState['account']['explorationProgress'];
 add('scouting-with-second-character','A character made after the scouting migration, and an unfinished scouting action of the other character, blocked the board (bbe14b54b, b985caa5c).',state,
  {scouting:{accountId:ACCOUNT,migratedAt:'2026-12-10T10:00:00Z',sourceCharacterIds:[hero(1)],legacyXp,completedRouteIds:['SCOUT_KINGS_ROAD'],createdAt:{[hero(1)]:'2026-12-01T00:00:00Z',[hero(2)]:'2026-12-18T00:00:00Z'},
   pending:{accountId:ACCOUNT,characterId:hero(2),version:1,requestId:'corpus-pending-001',action:{kind:'dispatch',command:{kind:'route',routeId:'scout2:SCOUT_GREENFIELDS',companionIds:[]}}}}});
 return list;
}

if(require.main===module){
 const release=process.argv[2]??'';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(release))throw new Error('Name the release, for example 2026-12-24.');
 const folder=join(process.cwd().replace(/[\\/]backend$/,''),'backend/online/tests/fixtures/saves');mkdirSync(folder,{recursive:true});
 const indexFile=join(folder,'index.json'),index:Record<string,string>=existsSync(indexFile)?JSON.parse(readFileSync(indexFile,'utf8')):{};
 let written=0;
 for(const row of cases()){
  const file=`${release}-${row.name}.json`;
  if(existsSync(join(folder,file)))continue;
  const text=JSON.stringify(row)+'\n';writeFileSync(join(folder,file),text);index[file]=createHash('sha256').update(text).digest('hex');written++;
 }
 writeFileSync(indexFile,JSON.stringify(index,null,1)+'\n');
 console.log(`${written} new saves written, ${Object.keys(index).length} in the corpus`);
}
