import {createCharacter,newGame} from '../src/core/game';
import {festivalPouch,festivalPouchCharges} from '../src/core/festival-pouch';
import {eventCandies} from '../src/content/live-events';
import {liveEventDef} from '../src/content/live-events';
import {executeGameCommand,validateGameCommand} from '../src/core/game-commands';
import type {GameState} from '../src/core/types';
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
const ok=(condition:unknown,message:string)=>{if(!condition)throw Error(message)};

const id='EVT_ANNUAL_012_2026',now=Date.parse('2026-12-10T12:00:00Z');
const definition=liveEventDef(id)!,candies=eventCandies(definition,now);
const fresh=createCharacter(newGame(now),'IRONWARDEN','Pouch test');
const charges:Record<string,number>={[`${id}:candy:skill`]:3,[`${id}:candy:combat`]:1,[`${id}:candy:companion`]:2};
const live:GameState={...fresh,account:{...fresh.account,liveEvent:{enabled:true,eventId:id,startsAtMs:now-86400000,endsAtMs:now+86400000,graceEndsAtMs:now+2*86400000},eventCandyChargesById:charges}};

const before=JSON.stringify(live),view=festivalPouch(live,now)!;
ok(JSON.stringify(live)===before,'Reading the festival pouch must not mutate state');
ok(view.definition.id===id&&view.live&&view.eventActive,'A live festival must own the pouch while it is running');
ok(view.charges===6&&view.rows.length===candies.length,'The pouch must count every held charge and list every authored candy');
ok(view.rows.every(row=>row.charges===(charges[row.candy.id]??0)),'Each row must report the charges actually held for its candy');

// Charges are account-wide, so the pouch must never be mistaken for slot storage.
ok(!('capacity' in view)&&!('stacks' in view),'The festival pouch must not expose slot capacity');
ok(festivalPouchCharges(live).length===3&&festivalPouchCharges(fresh).length===0,'Held charges must be read from the account, not from inventory stacks');
const emptyCarried=festivalPouch({...live,inventory:{...live.inventory,stacks:[]}},now);
ok(emptyCarried&&emptyCarried.charges===6,'Clearing the carried inventory must not remove festival charges');

// Outside the festival window held candy stays visible but cannot be activated.
const held=festivalPouch({...live,account:{...live.account,liveEvent:undefined}},now)!;
ok(held.definition.id===id&&!held.live&&!held.eventActive&&held.charges===6,'Held charges must survive between festivals and resolve their own festival');
ok(festivalPouch({...fresh,account:{...fresh.account,eventCandyChargesById:{}}},now)===null,'An account with no candy and no festival must not show a pouch');
ok(festivalPouch({...live,character:null},now)===null,'The pouch requires a loaded character');
const claiming=festivalPouch(live,live.account.liveEvent!.endsAtMs+1000)!;
ok(claiming.live&&!claiming.eventActive,'During the claim window the pouch stays open while earning has ended');

// Using candy from the bag reuses the authored event command; no new server contract.
const command={type:'event_candy' as const,args:{kind:'skill'}};
validateGameCommand(command);
const used=executeGameCommand(live,command,now).state;
ok((used.account.eventCandyChargesById?.[`${id}:candy:skill`]??0)===2,'Using candy from the bag must spend exactly one charge');
ok(festivalPouch(used,now)!.rows.find(row=>row.kind==='skill')!.activeSeconds>0,'A boost started from the bag must report its remaining time');

const screen=fs.readFileSync('src/screens/InventoryScreen.tsx','utf8'),panel=fs.readFileSync('src/components/FestivalPouchPanel.tsx','utf8');
ok(screen.includes('<FestivalPouchPanel')&&screen.includes('festivalPouch(state,Date.now())'),'The bag must render the festival pouch from live state');
ok(screen.includes('<FestivalChip')&&!screen.includes('<StorageChip wrap={storageTabsWrap} label={gl(\'Festival\')}'),'The festival pouch must not borrow the slot-capacity chip');
ok(screen.includes("gl('No slots used')")&&screen.includes("gl(charges===1?'charge held':'charges held')"),'The festival chip must state charges held and that no slots are used');
ok(screen.includes("onCommand({type:'event_candy',args:{kind,...(companionId?{companionId}:{}),...(quantity===undefined?{}:{quantity})}})"),'Bag activation must send the same authored event command as the Event Hub');
ok(screen.includes('setCandyPendingKind(kind)')&&screen.includes('pendingKind={candyPendingKind}'),'Candy activation from the bag must show per-candy pending state');
ok(screen.includes('setFestivalPouchOpen(false)')&&screen.includes('!festivalPouchOpen&&location===value'),'Opening another storage surface must close the festival pouch');
ok(panel.includes('<EventCandyPanel')&&panel.includes('pouch.live'),'The pouch must reuse the festival candy cards and their activation rules while the festival runs');
ok(panel.includes('Festival candy takes no inventory or bank slots.')&&panel.includes('Between festivals'),'The pouch must explain account scope and the between-festivals state');

console.log('PASS festival pouch: account-wide charges, slotless storage, between-festival carryover and shared activation command');
