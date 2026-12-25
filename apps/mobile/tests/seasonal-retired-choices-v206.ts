import {createCharacter,newGame} from '../src/core/game';
import {executeGameCommand} from '../src/core/game-commands';
import {itemDef} from '../src/content/items';
import {recordSeasonalActivity,retiredSeasonalQuestRewardOptions,seasonalQuestBoard,seasonalQuestRewardOptions,SEASONAL_ACTIVITY_TAGS,type QuestRarity,type SeasonalPeriod} from '../src/core/seasonal-quests';
import type {GameState} from '../src/core/types';

/** App 2.0.6 keeps its own reward table and preselects the first entry. Everything it can
 * send must stay claimable for as long as that app is allowed to play (#2739 broke this). */
const check=(ok:boolean,message:string)=>{if(!ok)throw new Error(message)};
type Row=readonly [SeasonalPeriod,QuestRarity,number,readonly (readonly [string,number])[]];
// Written out from the 2.0.6 release (45a6a81e4), so a later rebalance cannot change it along.
const SHOWN_BY_206:readonly Row[]=[
 ['daily','common',12,[['essence',5]]],['daily','uncommon',12,[['essence',8]]],
 ...[1,12,17,30].map((level):Row=>['daily','rare',level,[['TEMPERING_DUST',8],['GEM_DUST',5],['essence',5]]]),
 ...[1,12,17,30].map((level):Row=>['weekly','uncommon',level,[['essence',15],['GEM_DUST',6],['ASTERFALL_BOTANICAL_ESSENCE',1]]]),
 ['weekly','rare',15,[['TEMPERING_CORE',1],['GEM_DUST',10],['ASTERFALL_BOTANICAL_ESSENCE',1]]],
 ['weekly','rare',16,[['TEMPERING_CORE',1],['GEM_DUST',10],['ECHO_QUARTZ',2]]],
 ['weekly','epic',19,[['ASTERFALL_MINERAL_ESSENCE',1],['ASTERFALL_BOTANICAL_ESSENCE',2],['GEM_DUST',15]]],
 ['weekly','epic',20,[['ASTERFALL_MINERAL_ESSENCE',1],['ASTERFALL_BOTANICAL_ESSENCE',2],['OATHGLASS_FRAGMENT',2]]],
 ['monthly','rare',15,[['essence',35],['ASTERFALL_BOTANICAL_ESSENCE',2],['GEM_DUST',15]]],
 ['monthly','rare',16,[['essence',35],['ECHO_QUARTZ',3],['GEM_DUST',15]]],
 ['monthly','rare',20,[['essence',35],['ECHO_QUARTZ',3],['RUNEBOUND_CORE',3]]],
 ['monthly','epic',19,[['TEMPERING_CORE',2],['GEM_DUST',20],['ASTERFALL_BOTANICAL_ESSENCE',2]]],
 ['monthly','epic',20,[['TEMPERING_CORE',2],['OATHGLASS_FRAGMENT',3],['ASTERFALL_BOTANICAL_ESSENCE',2]]],
 ['monthly','legendary',12,[['TEMPERING_CORE',4],['bondstones',1],['GEM_DUST',15]]],
];
const fresh=createCharacter(newGame(0),'BASTION','Tester');
const atLevel=(level:number):GameState=>({...fresh,character:{...fresh.character!,level}});
const held=(state:GameState,itemId:string)=>[...state.inventory.stacks,...state.bank.stacks].reduce((sum,row)=>sum+(row.itemId===itemId?row.quantity:0),0);

/** A period in which the board really shows this rarity, found by scanning dates. */
function boardWith(state:GameState,period:SeasonalPeriod,rarity:QuestRarity){
 for(let day=0;day<900;day++){
  const at=Date.UTC(2026,11,23,12)+day*86400_000;
  const quest=seasonalQuestBoard(state,period,new Date(at)).find(row=>row.rarity===rarity);
  if(quest)return {at,id:quest.id};
 }
 throw new Error(`No ${rarity} ${period} quest found`);
}
for(const [period,rarity,level,shown] of SHOWN_BY_206){
 const base=atLevel(level),{at,id}=boardWith(base,period,rarity);
 const ready=SEASONAL_ACTIVITY_TAGS.reduce((state,tag)=>recordSeasonalActivity(state,tag,500,at),base);
 const offered=new Set(seasonalQuestRewardOptions(ready,period,rarity).map(row=>row.id));
 for(const [name,quantity] of shown){
  const choiceId=name==='essence'||name==='bondstones'?name:'item:'+name,label=`${period} ${rarity} level ${level}: ${choiceId}`;
  let claimed:GameState;
  try{claimed=executeGameCommand(ready,{type:'seasonal',args:{period,id,choiceId}},at).state}
  catch(error){throw new Error(`${label} is refused: ${error instanceof Error?error.message:error}`)}
  check(claimed.character!.personalSeasonal?.rewardChoices?.[id]===choiceId,label+' must be recorded as chosen');
  if(!offered.has(choiceId)){
   check(itemDef(name).type==='material',label+' must be a known material');
   check(held(claimed,name)-held(ready,name)===quantity,label+' must pay exactly what 2.0.6 shows');
  }
  let twice=false;try{executeGameCommand(claimed,{type:'seasonal',args:{period,id,choiceId}},at)}catch{twice=true}
  check(twice,label+' must be claimable once');
 }
 for(const row of retiredSeasonalQuestRewardOptions(ready,period,rarity)){
  check(shown.some(([name])=>'item:'+name===row.id),`${period} ${rarity} level ${level}: ${row.id} was never shown by 2.0.6`);
 }
 let invented=false;try{executeGameCommand(ready,{type:'seasonal',args:{period,id,choiceId:'item:RADIANT_CATALYST'}},at)}catch{invented=true}
 check(invented,`${period} ${rarity}: a choice no version showed must stay refused`);
}
console.log('Quest reward choices of app 2.0.6 stay claimable');
