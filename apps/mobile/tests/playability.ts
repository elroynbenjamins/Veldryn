import {createCharacter,newGame,startCombat,startGathering,previewActivityReward,craftRecipe,offlineCapSeconds} from '../src/core/game';
import {transitionActivity,recipeAvailability} from '../src/core/playability';
import {executeGameCommand} from '../src/core/game-commands';
import {encounterUnlocked,nextRegionUnlock,regionEncounters} from '../src/core/world-navigation';
import {MONSTERS} from '../src/content/monsters';
import {WORLD_ZONES,worldZoneInDevelopment} from '../src/content/world-map';
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const initial=createCharacter(newGame(1000),'IRONWARDEN');
const combat=startCombat(initial,'MOSS_RAT',1000);
const expected=previewActivityReward(combat,61000);
const stopped=transitionActivity(combat,61000);
ok(stopped.state.activity===null,'Stop clears activity');
ok(stopped.state.character!.xp===expected.xp,'Stop preserves XP');
ok(stopped.state.character!.gold===initial.character!.gold+expected.gold,'Stop preserves gold');
ok(transitionActivity(stopped.state,61000).reward.kills===0,'Stop cannot duplicate rewards');
// Use a gathering activity in the current zone; v15 now requires travel before changing regions.
const switched=transitionActivity(combat,61000,{kind:'gathering',id:'GREENWOOD_TREE'});
ok(switched.state.character!.xp===expected.xp,'Switch preserves combat XP');
ok(switched.state.activity?.targetId==='GREENWOOD_TREE','Switch changes activity');
ok(previewActivityReward(switched.state,61000).kills===0,'New activity clock resets');
const gathering=startGathering(initial,'GREENWOOD_TREE',1000),gatherPreview=previewActivityReward(gathering,61000);
const gathered=transitionActivity(gathering,61000,{kind:'combat',id:'MOSS_RAT'});
ok(gathered.state.skills.find(sk=>sk.skillId==='woodcutting')!.xp===gatherPreview.xp&&gatherPreview.xp>0,'Gathering XP preserved at current action time');
ok(gathered.state.inventory.stacks.some(s=>s.itemId==='GREENWOOD_LOG'&&s.quantity===gatherPreview.items[0].quantity),'Gathered items preserved');
// Explicit queue is independent of the primary start command.
const waiting=executeGameCommand(gathering,{type:'queue_add',args:{kind:'combat',id:'MOSS_RAT',keepCurrentRunning:true}},1000).state;
ok(waiting.activity?.targetId==='GREENWOOD_TREE','Queue leaves current gathering running');
ok(waiting.character?.activityQueue?.[0]?.targetId==='MOSS_RAT','Queue records the requested future hunt');
const immediate=executeGameCommand(waiting,{type:'start',args:{kind:'gathering',id:'GREENFIELDS_COPPER_OUTCROP'}},61000).state;
ok(immediate.activity?.targetId==='GREENFIELDS_COPPER_OUTCROP','Primary start switches immediately even with queued work');
ok(immediate.character?.activityQueue?.[0]?.targetId==='MOSS_RAT','Manual switch preserves waiting queue');
ok(immediate.skills.find(sk=>sk.skillId==='woodcutting')!.xp===gatherPreview.xp,'Manual switch credits completed gathering');
const snapshot=JSON.stringify(combat);
let rejected=false;
try{transitionActivity(combat,61000,{kind:'gathering',id:'invalid'})}catch{rejected=true}
ok(rejected,'Invalid transition rejects');
ok(JSON.stringify(combat)===snapshot,'Invalid switch leaves input untouched');
const staleBinding={...initial,character:{...initial.character!,activityLoadoutAutoSwitch:true,
 activityLoadoutBindings:[{category:'combat' as const,presetId:'deleted-preset',slotIndex:0}]}};
let staleError='';
try{transitionActivity(staleBinding,1000,{kind:'combat',id:'MOSS_RAT'});}
catch(error){staleError=error instanceof Error?error.message:'';}
ok(staleError.includes('missing'),'A missing assigned loadout blocks start with an explicit error');
ok(staleBinding.activity===null,'Rejected loadout switch leaves original state idle');
for(const item of expected.items){
  const before=initial.inventory.stacks.find(s=>s.itemId===item.itemId)?.quantity??0;
  const after=stopped.state.inventory.stacks.find(s=>s.itemId===item.itemId)?.quantity??0;
  ok(after===before+item.quantity,'Stop preserves loot');
}
const capped=transitionActivity(combat,30*3600*1000);
ok(capped.reward.elapsedSeconds===offlineCapSeconds(combat),'Transition respects the account offline cap');
ok(!recipeAvailability(initial,'SMELT_COPPER_INGOT').ready,'Missing materials disables recipe');
const supplied={...initial,bank:{...initial.bank,stacks:[{itemId:'COPPER_ORE',quantity:10},{itemId:'GREENWOOD_LOG',quantity:2}]}};
ok(recipeAvailability(supplied,'SMELT_COPPER_INGOT').ready,'Bank-only materials work');
ok(recipeAvailability(supplied,'SMELT_COPPER_INGOT').inputs[0].bank===10,'Bank breakdown');
ok(craftRecipe(supplied,'SMELT_COPPER_INGOT').inventory.stacks.some(s=>s.itemId==='COPPER_INGOT'),'Craft availability matches operation');
ok(!recipeAvailability({...supplied,character:{...supplied.character!,gold:0}},'SMELT_COPPER_INGOT').ready,'Gold gate');
ok(!recipeAvailability({...supplied,inventory:{stacks:[],capacity:0},bank:{stacks:[{itemId:'COPPER_ORE',quantity:20}],capacity:1}},'SMELT_COPPER_INGOT').ready,'Output storage gate');
ok(nextRegionUnlock(1)?.id==='SILVERBROOK','Next region sorted by level');
const highestReleasedRegionLevel=Math.max(...WORLD_ZONES.filter(zone=>!worldZoneInDevelopment(zone)).map(zone=>zone.minLevel));
ok(nextRegionUnlock(highestReleasedRegionLevel)===undefined,'No level unlock remains after the highest released region');
ok(regionEncounters(initial,'Greenfields',' MOSS ',true).length===1,'Search trims and ignores case');
ok(regionEncounters(initial,'Greenfields','impossible',false).length===0,'Empty search results');
const boss=MONSTERS.find(m=>m.boss)!;
ok(!encounterUnlocked(initial,boss),'Boss level gate');
const veteran={...initial,character:{...initial.character!,level:25}};
ok(!encounterUnlocked(veteran,boss),'Boss quest gate');
ok(encounterUnlocked({...veteran,quests:veteran.quests.map(q=>q.questId==='QST_014'?{...q,status:'active'}:q)},boss),'Boss accessible without idle-monster unlock ID');
console.log('PASS: activity settlement, no duplicate claim, bank-aware recipes and world navigation');
