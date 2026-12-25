import {createCharacter,newGame} from '../src/core/game';
import {executeGameCommand} from '../src/core/game-commands';
import {candyChargeCount,candySourceEventId,consumeEventCandy,eventCandyStatus,setLocalEventEnabled} from '../src/core/live-events';

const ok=(condition:unknown,message:string)=>{if(!condition)throw Error(message);};
const start=Date.UTC(2026,9,21),old='EVT_ANNUAL_010_2026',next='EVT_ANNUAL_012_2026';
let state=setLocalEventEnabled(createCharacter(newGame(start),'IRONWARDEN','CandyKeeper'),true,start,old);
state={...state,account:{...state.account,eventCandyChargesById:{[old+':candy:skill']:2,[next+':candy:skill']:3,[old+':candy:pet']:1}}};
const late=state.account.liveEvent!.endsAtMs+90*86400_000;

const kept=executeGameCommand(state,{type:'gear_autosell',args:{enabled:false}},late).state;
ok(candyChargeCount(kept,'skill',late)===5&&candyChargeCount(kept,'pet',late)===1,'Candy stays long after its festival');
ok((kept.account.companionEssence??0)===(state.account.companionEssence??0),'Kept candy is never converted to Essence');

const quiet={...kept,account:{...kept.account,liveEvent:undefined}};
const used=consumeEventCandy(quiet,late,'skill',undefined,4);
ok(candyChargeCount(used,'skill',late)===1,'One use can spend across festivals');
ok(eventCandyStatus(used,late,'skill').remainingSeconds===8*3600,'Candy works with no festival running');
const rolled=setLocalEventEnabled(state,true,late,next);
ok(candySourceEventId(rolled,'skill',late)===next,'The running festival spends its own candy first');
ok(consumeEventCandy(rolled,late,'skill').account.eventCandyChargesById?.[old+':candy:skill']===2,'Older candy is spent after the running festival\'s own');
let rejected=false;try{consumeEventCandy(quiet,late,'combat');}catch{rejected=true;}
ok(rejected,'An empty candy type cannot be used');
console.log('PASS permanent event candy: kept after the festival, pooled by type, usable any time');
