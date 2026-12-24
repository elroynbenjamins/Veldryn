/** Every save ever written to fixtures/saves must still open, show and settle.
 *
 * A stored save outlives the release that wrote it. The read paths below are the ones a player hits:
 * load, stats, hunt preview, loadouts, Forge and queue views, the gameplay request, claim, stop and
 * applying a saved build. None may throw, and no step may lose or invent an item.
 * New states come from save-corpus-author.ts; existing files are never edited (see index.json). */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {migrateSave} from '../../../apps/mobile/src/core/save-migrations';
import {activeCombatHitProjection,effectiveStats,previewActivityReward,previewFallenKnightBattle,soloHuntEffectiveStats} from '../../../apps/mobile/src/core/game';
import {combatPowerRating} from '../../../apps/mobile/src/core/combat-power';
import {projectCharacter} from '../../../apps/mobile/src/core/account-roster';
import {characterLoadoutPreviewState,normalizeCharacterLoadouts} from '../../../apps/mobile/src/core/character-loadouts';
import {projectSavedLoadoutNativeStatGemsV2,projectWornNativeStatGemsV2} from '../../../apps/mobile/src/core/native-gem-stat-preview-v2';
import {equipmentCraftQueueModel} from '../../../apps/mobile/src/core/equipment-crafting-queue';
import {activityQueueHandoffStatus,currentQueueProgressLabel} from '../../../apps/mobile/src/core/activity-queue';
import {alchemyRecipeDef,savedAlchemyRecipeDef} from '../../../apps/mobile/src/content/alchemy';
import {normalizeAlchemyBatch} from '../../../apps/mobile/src/core/alchemy';
import {normalizeProcessingBatch,processingRecipeDef} from '../../../apps/mobile/src/core/processing';
import {createScoutActionQueue,type ScoutActionTransport} from '../../../apps/mobile/src/core/scouting-action-queue-review';
import type {ScoutingSnapshotProjection} from '../../src/server/exploration/scouting-types';
import type {StarterSqlTransaction} from '../../src/server/equipment/equipment-crafting-v2-starter-material-sql-adapter';
import type {CharacterLoadoutPreset,GameState,ItemStack,RewardBundle} from '../../../apps/mobile/src/core/types';
import {gameplayHandler,type GameplayServices} from '../gameplay';
import {migrateCanonicalScoutingReview} from '../scouting-canonical-migration-review';
import type {SavedCase} from './save-corpus-author';

const fixtures=join(process.cwd().replace(/[\\/]backend$/,''),'backend/online/tests/fixtures'),folder=join(fixtures,'saves');
const quiet=console.warn;console.warn=()=>{};

type Totals=Map<string,number>;
const count=(totals:Totals,rows:readonly ItemStack[]|undefined,times=1)=>{for(const row of rows??[])totals.set(row.itemId,(totals.get(row.itemId)??0)+row.quantity*times);return totals;};
/** Every copy an account holds: stored, worn, socketed, or paid into work that is still running. */
function holdings(state:GameState):Totals{
 const totals:Totals=new Map();
 count(totals,state.bank.stacks);count(totals,state.account.gemPouch?.stacks);
 for(const job of state.account.equipmentCraftingQueue??[])count(totals,job.reservedInputs);
 for(const {enhancement} of state.account.craftedGearInstances??[])if(enhancement){
  const {gemIds=[],statGemId,effectGemId}=enhancement;
  count(totals,[...gemIds,...[statGemId,effectGemId].filter((id):id is string=>!!id&&!gemIds.includes(id))].filter(Boolean).map(itemId=>({itemId,quantity:1})));
 }
 for(const row of [state,...(state.otherCharacters??[])]){
  count(totals,row.inventory.stacks);count(totals,row.overflow.stacks);count(totals,row.character?.equipmentPouch?.stacks);
  count(totals,Object.values(row.character?.equipment??{}).filter((id):id is string=>!!id).map(itemId=>({itemId,quantity:1})));
  const work=row.activity?.brew??row.activity?.processing;
  if(work)count(totals,work.inputsPerBatch,work.remainingBatches);
 }
 return totals;
}
const listed=(totals:Totals)=>Object.fromEntries([...totals].filter(([,quantity])=>quantity!==0).sort(([a],[b])=>a<b?-1:1));

function read(state:GameState,at:number){
 effectiveStats(state);soloHuntEffectiveStats(state);projectWornNativeStatGemsV2(state);combatPowerRating(state);
 previewActivityReward(state,at);
 if(state.activity?.kind==='combat')assert.ok(activeCombatHitProjection(state,at),'a running hunt must be drawable');
 equipmentCraftQueueModel(state,at);activityQueueHandoffStatus(state,at);currentQueueProgressLabel(state,at);
 // The loadout screen shows the stored preset as well as the cleaned one.
 const stored=(state.character!.savedLoadouts??[]) as CharacterLoadoutPreset[];
 for(const preset of [...stored,...normalizeCharacterLoadouts(stored,state.character!.classId)]){
  const preview=characterLoadoutPreviewState(state,preset);
  effectiveStats(preview);combatPowerRating(preview);projectSavedLoadoutNativeStatGemsV2(state,state.character!.classId,preview.character!.equipment,preview.character!.equipmentInstanceIds);
 }
}

async function settle(row:SavedCase,at:number){
 let state=structuredClone(row.state),version=1;
 const accountId=state.account.longTermAccountScopeId!;
 const services:GameplayServices={authenticate:async()=>accountId,randomId:()=>'corpus-id',randomRoll:()=>.5,rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
  if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:at,characterId:state.character!.id,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
  if(name==='commit_online_game_guild_pve_v1'){const response=args.p_response as {state:GameState;version:number};state=JSON.parse(JSON.stringify(response.state));version=response.version;return response as T;}
  return null as T;
 }};
 const handle=gameplayHandler(services),headers={Authorization:'Bearer corpus'};
 const snapshot=await handle(new Request('https://example.invalid/gameplay',{headers}));
 assert.equal(snapshot.status,200,'the save must be readable by the server');
 assert.deepEqual(listed(holdings((await snapshot.json()).state)),listed(holdings(row.state)),'reading changes no item');
 let request=0;
 const command=async(type:string,args?:Record<string,unknown>)=>{
  const before=holdings(state),work=state.activity?.brew??state.activity?.processing;
  const response=await handle(new Request('https://example.invalid/gameplay',{method:'POST',headers,body:JSON.stringify({command:args?{type,args}:{type},requestId:`corpus-request-${++request}`,expectedVersion:version})}));
  const body=await response.json() as {error?:string;reward?:RewardBundle};
  assert.equal(response.status,200,`${type}: ${body.error}`);
  const reward=body.reward,segments=reward?.activityResults?.map(segment=>segment.reward)??(reward?[reward]:[]);
  for(const part of segments){
   count(before,part.items);count(before,part.foodConsumedById,-1);
   if(work&&part===segments[0])count(before,work.inputsPerBatch,-(part.craftingActions??0));
  }
  assert.deepEqual(listed(holdings(state)),listed(before),`${type} must keep the item totals`);
 };
 await command('claim');
 if(state.activity)await command('stop');
 for(const preset of normalizeCharacterLoadouts(state.character!.savedLoadouts,state.character!.classId))await command('loadout_apply',{id:preset.id});
}

/** The scouting board loads for every character, and an unfinished action of another one never blocks it. */
async function scoutingBoard({scouting,state}:SavedCase){
 if(!scouting)return;
 const main=state.character!.id,roster=[main,...(state.otherCharacters??[]).map(entry=>entry.character.id)];let created=false;
 const access=(id:string,routes:string[])=>({character_id:id,retained_region_ids:['GREENFIELDS'],retained_area_ids:[],retained_regular_encounter_ids:[],prerequisite_route_ids:[],completed_route_ids:routes});
 const sql={query:async(text:string,args:unknown[]=[])=>{
  if(text.includes('pg_advisory_xact_lock'))return {rows:[]};
  if(text.startsWith('select state,character_id,revision'))return {rows:[{state,character_id:main,revision:'1'}]};
  if(text.startsWith('select id,created_at::text'))return {rows:[{id:args[1],created_at:scouting.createdAt[String(args[1])]}]};
  if(text.includes('extract(epoch from clock_timestamp())'))return {rows:[{ms:String(Date.UTC(2026,11,24,10))}]};
  if(text.startsWith('select xp::text,level,retained_slots'))return {rows:[{xp:String(scouting.legacyXp),level:1,retained_slots:1,source_character_ids:scouting.sourceCharacterIds,credited_discovery_ids:scouting.completedRouteIds,migrated_at:scouting.migratedAt}]};
  if(text.startsWith('select character_id,retained_region_ids'))return {rows:[access(main,scouting.completedRouteIds),...(created?roster.slice(1).map(id=>access(id,[])):[])]};
  if(text.startsWith('insert into public.character_scouting_access_v1')){created=true;return {rows:[{character_id:args[1]}]};}
  if(text.startsWith('update public.online_game_states set revision=revision+1'))return {rows:[{revision:'2'}]};
  throw new Error('unexpected query: '+text);
 }} as unknown as StarterSqlTransaction;
 assert.equal((await migrateCanonicalScoutingReview(sql,scouting.accountId)).characters,roster.length);

 const stored=new Map([['scouting.pending.v1:'+scouting.accountId,JSON.stringify(scouting.pending)]]),resolved:string[]=[];
 const board=(characterId:string)=>({account:{accountId:scouting.accountId,xp:0,level:1,creditedDiscoveryIds:[],retainedSlots:1},character:{characterId,retainedRegionIds:['GREENFIELDS'],retainedAreaIds:[],discoveredRouteIds:[]},assignments:[],camp:{level:0,capacity:0}}) as unknown as ScoutingSnapshotProjection;
 const transport={
  dispatch:async()=>{throw new Error('not used');},
  claim:async(characterId:string,assignmentId:string,requestId:string)=>({requestId,assignmentId,idempotentReplay:false,explorationXpAwarded:1,reward:null,snapshot:board(characterId)}),
  resolve:async(characterId:string,command:{requestId:string;operation:string})=>{resolved.push(command.requestId);return {requestId:command.requestId,operation:command.operation,outcome:'cancelled',snapshot:board(characterId)};},
 } as unknown as ScoutActionTransport;
 const queue=createScoutActionQueue({getItem:async key=>stored.get(key)??null,setItem:async(key,value)=>{stored.set(key,value);},removeItem:async key=>{stored.delete(key);}},transport,()=>'corpus-request-01');
 await queue.run({accountId:scouting.accountId,characterId:main},{kind:'claim',assignmentId:'corpus-assignment'});
 assert.deepEqual(resolved,[scouting.pending.requestId],'the other character\'s action is settled first');
}

/** Recipes removed for good, with the pre-launch equipment they made; saves were moved to a fresh start then. */
const REMOVED_RECIPES=new Set(['ENCHANT_OATHGLASS_CAPE','ENCHANT_THORN_RING','ENCHANT_WISP_CHARM','TAILOR_BOARHIDE_BOOTS','TAILOR_HIDE_VEST','TAILOR_MOSSWRAP_GLOVES','TAILOR_TROLLGUARD_HELM']);
/** A brew or craft started under any released ingredient list must load with exactly what was paid. */
function releasedRecipes(){
 const released=JSON.parse(readFileSync(join(fixtures,'released-recipes.json'),'utf8')) as Record<string,string[]>;let lists=0;
 for(const [id,versions] of Object.entries(released)){
  const brew=savedAlchemyRecipeDef(id),recipe=brew??processingRecipeDef(id);
  assert.equal(!recipe,REMOVED_RECIPES.has(id),`${id}: a released recipe disappeared; keep it readable or explain it in REMOVED_RECIPES`);
  if(!recipe)continue;
  for(const version of versions){
   const inputs=version.split(',').map(part=>{const [itemId,quantity]=part.split(':');return {itemId,quantity:Number(quantity)};});
   const saved={version:1,recipeId:id,skillId:recipe.skillId,totalBatches:3,remainingBatches:2,inputsPerBatch:inputs,goldPerBatch:recipe.gold,outputPerBatch:recipe.output,cycleSeconds:recipe.seconds,xpPerBatch:recipe.xp};
   let loaded;
   try{loaded=(brew?normalizeAlchemyBatch:normalizeProcessingBatch)(saved,id);}catch{assert.fail(`${id}: work started with ${version} can no longer be loaded. Record the old list in core/${brew?'alchemy':'processing'}.ts.`);}
   assert.deepEqual(loaded.inputsPerBatch,inputs);lists++;
  }
  const current=recipe.inputs.map(row=>row.itemId+':'+row.quantity).sort().join(',');
  if(id==='BREW_VERDANT_BINDING_RESIN_BULK')assert.equal(alchemyRecipeDef(id),undefined,'a retired recipe cannot be started');
  assert.ok(versions.includes(current),`${id} changed. Run node tools/released-recipes.mjs so its new ingredients are recorded.`);
 }
 return lists;
}

async function main(){
 const index=JSON.parse(readFileSync(join(folder,'index.json'),'utf8')) as Record<string,string>;
 assert.deepEqual(readdirSync(folder).filter(file=>file!=='index.json').sort(),Object.keys(index).sort(),'saves are only ever added, together with their line in index.json');
 const failures:string[]=[];
 for(const [file,hash] of Object.entries(index)){
  const text=readFileSync(join(folder,file),'utf8');
  try{
   assert.equal(createHash('sha256').update(text).digest('hex'),hash,'a recorded save was edited; add a new one instead');
   const row=JSON.parse(text) as SavedCase,at=row.savedAtMs+40*60000;
   read(row.state,at);
   for(const entry of row.state.otherCharacters??[])read(projectCharacter(row.state,entry.character.id),at);
   const migrated=migrateSave(structuredClone(row.state));
   assert.deepEqual(listed(holdings(migrated)),listed(holdings(row.state)),'loading changes no item');read(migrated,at);
   // The first load may add fields a newer version keeps; from the second on, a save must be stable.
   const stored=(value:GameState)=>JSON.parse(JSON.stringify(value)) as GameState,second=stored(migrateSave(stored(migrated)));
   assert.deepEqual(listed(holdings(second)),listed(holdings(row.state)),'loading again changes no item');
   assert.deepEqual(stored(migrateSave(structuredClone(second))),second,'a loaded save stays the same when it is loaded again');
   if(row.storyBossSkills)assert.ok(previewFallenKnightBattle(row.state,at,'story',undefined,undefined,row.storyBossSkills as never));
   await settle(row,at);await scoutingBoard(row);
  }catch(error){failures.push(`${file}: ${error instanceof Error?error.stack:error}`);}
 }
 const lists=releasedRecipes();
 console.warn=quiet;
 assert.deepEqual(failures,[],failures.join('\n\n'));
 console.log(`${Object.keys(index).length} saves open, show and settle; ${lists} released ingredient lists load`);
}
void main().catch(error=>{console.error(error);process.exit(1);});
