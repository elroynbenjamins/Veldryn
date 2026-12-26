import {createCharacter,newGame} from '../src/core/game';
import {executeGameCommand} from '../src/core/game-commands';
import {eventCandies} from '../src/content/live-events';
import {EXPIRED_EVENT_CANDY_ESSENCE,settleExpiredEventCandies,setLocalEventEnabled} from '../src/core/live-events';

const ok=(condition:boolean,message:string)=>{if(!condition)throw Error(message);};
const start=Date.UTC(2026,9,21),id='EVT_ANNUAL_010_2026';
const candies=eventCandies({id,name:'The Veilbreak',visualKey:'veilbreak'});
const charges=Object.fromEntries(candies.map(row=>[row.id,row.kind==='companion'?5:row.kind==='skill'?2:row.kind==='pet'?1:0]));
let state=setLocalEventEnabled(createCharacter(newGame(start),'IRONWARDEN','CandySettlement'),true,start,id);
state={...state,account:{...state.account,eventCandyChargesById:charges,eventShopPurchaseCounts:{[id+':candy:companion_material']:5}}};
const before=JSON.stringify(state),finish=state.account.liveEvent!.endsAtMs+7*86400_000;
ok(settleExpiredEventCandies(state,finish-1)===state,'Candy is protected throughout the entire claim window');
ok(JSON.stringify(state)===before,'Preview must not mutate or consume previously earned candy');
ok(EXPIRED_EVENT_CANDY_ESSENCE===10,'Each unused candy earns a small fixed Essence consolation');
const invalid=()=>executeGameCommand(state,{type:'gear_autosell',args:{enabled:'invalid'}},finish+1);
let rejected=false;try{invalid()}catch{rejected=true}
ok(rejected&&JSON.stringify(state)===before,'Rejected commands cannot consume candy or apply an Essence settlement');
// Live gameplay keeps every unused candy after the claim window, with the ended event still in the save, without an
// event and after the next event takes over.
const essence=state.account.companionEssence??0;
const keeps=(source:typeof state,at:number,label:string)=>{
 let next=source;
 for(let i=0;i<3;i++)next=executeGameCommand(next,{type:'gear_autosell',args:{enabled:false}},at+i*86400_000).state;
 ok(Object.keys(charges).every(key=>(next.account.eventCandyChargesById?.[key]??0)===charges[key]),label+': every candy is kept');
 ok((next.account.companionEssence??0)===essence,label+': no Essence is paid');
 ok(next.account.eventShopPurchaseCounts?.[id+':candy:expired_to_essence_v1']===undefined,label+': no conversion receipt');
};
keeps(state,finish+1,'Ended event');
keeps({...state,account:{...state.account,liveEvent:undefined}},finish+1,'No event');
keeps(setLocalEventEnabled(state,true,finish+5*86400_000,'EVT_ANNUAL_011_2026'),finish+5*86400_000+1,'Next event');
// The old conversion itself is unchanged but no longer called by any command.
const first=settleExpiredEventCandies(state,finish+1);
ok((first.account.companionEssence??0)===essence+8*EXPIRED_EVENT_CANDY_ESSENCE,'All eight unused candies convert to an exact Essence amount');
ok(first.account.eventShopPurchaseCounts?.[id+':candy:expired_to_essence_v1']===1,'Durable once-per-event settlement receipt is recorded');
ok(first.account.eventShopPurchaseCounts?.[id+':candy:companion_material']===5,'Historic Bondbloom rewards remain untouched');
console.log('PASS expired event candy: commands keep unused candy after the claim window, without an event and across a rollover');
