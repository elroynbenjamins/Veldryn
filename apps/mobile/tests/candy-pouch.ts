import {createCharacter,newGame} from '../src/core/game';
import {candyPouch} from '../src/core/candy-pouch';
import {eventCandies} from '../src/content/live-events';
import {liveEventDef} from '../src/content/live-events';
import {executeGameCommand,validateGameCommand} from '../src/core/game-commands';
import type {GameState} from '../src/core/types';
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
const ok=(condition:unknown,message:string)=>{if(!condition)throw Error(message)};

const id='EVT_ANNUAL_012_2026',now=Date.parse('2026-12-10T12:00:00Z');
const definition=liveEventDef(id)!,candies=eventCandies(definition,now);
const fresh=createCharacter(newGame(now),'IRONWARDEN','Candy test');
const charges:Record<string,number>={[`${id}:candy:skill`]:3,[`${id}:candy:combat`]:1,[`${id}:candy:companion`]:2};
const live:GameState={...fresh,account:{...fresh.account,liveEvent:{enabled:true,eventId:id,startsAtMs:now-86400000,endsAtMs:now+86400000,graceEndsAtMs:now+2*86400000},eventCandyChargesById:charges}};

const before=JSON.stringify(live),view=candyPouch(live,now)!;
ok(JSON.stringify(live)===before,'Reading the candy inventory must not mutate state');
ok(view.charges===6&&view.rows.length===candies.length,'Every held charge is counted and every candy type listed');
ok(view.rows.every(row=>row.charges===(charges[id+':candy:'+row.kind]??0)),'Each type reports the charges held');
ok(!('capacity' in view)&&!('stacks' in view),'Candy must not expose slot capacity');
ok(candyPouch({...live,inventory:{...live.inventory,stacks:[]}},now)!.charges===6,'Carried inventory does not hold candy');
ok(candyPouch({...live,account:{...live.account,liveEvent:undefined}},now)!.charges===6,'Candy stays between festivals');
ok(candyPouch({...fresh,account:{...fresh.account,eventCandyChargesById:{}}},now)!.charges===0,'An empty candy inventory is still shown');
ok(candyPouch({...live,character:null},now)===null,'Candy requires a loaded character');

const command={type:'event_candy' as const,args:{kind:'skill'}};
validateGameCommand(command);
const used=executeGameCommand(live,command,now).state;
ok(used.account.eventCandyChargesById?.[id+':candy:skill']===2,'Using candy spends exactly one charge');
ok(candyPouch(used,now)!.rows.find(row=>row.kind==='skill')!.activeSeconds>0,'A started boost reports its remaining time');

const screen=fs.readFileSync('src/screens/InventoryScreen.tsx','utf8'),panel=fs.readFileSync('src/components/CandyPouchPanel.tsx','utf8');
ok(screen.includes('<CandyPouchPanel')&&screen.includes('candyPouch(state,Date.now())'),'The bag renders candy from live state');
ok((screen.match(/<CandyChip /g)||[]).length===4&&screen.includes("label={gl('Candy')}"),'Every storage view shows the Candy tab');
ok(screen.includes("onCommand({type:'event_candy',args:{kind,...(companionId?{companionId}:{}),...(quantity===undefined?{}:{quantity})}})"),'Bag activation sends the same command as the Event Hub');
ok(screen.includes('setCandyPendingKind(kind)')&&screen.includes('pendingKind={candyPendingKind}'),'Candy activation shows per-candy pending state');
ok(screen.includes('setCandyPouchOpen(false)')&&screen.includes('!candyPouchOpen&&location===value'),'Opening another storage surface closes Candy');
ok(panel.includes('<CandyCard')&&panel.includes('<GameModalSurface'),'Candy tiles open the shared candy card');

console.log('PASS candy inventory: account-wide, slotless, permanent and shared activation command');
