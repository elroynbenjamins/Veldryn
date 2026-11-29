import {newGame} from '../src/core/game';
import {validateGameSettings} from '../src/core/game-commands';
import {DEFAULT_QUICK_NAV_DESTINATIONS} from '../src/core/quick-navigation';

function assert(ok:unknown,message:string){if(!ok)throw new Error(message)}
const state=newGame(0);
assert(state.settings.quickNavDestinations?.join(',')===DEFAULT_QUICK_NAV_DESTINATIONS.join(','),'New accounts should get five recommended shortcuts');
// The 1.0.13 client offers six destinations not present in the v76 client catalog.
const selections=[['Guild','Quests','ResourceCodex','Party','Activity'],['Forge','Pets','Collections','Events','Dungeon'],['Quests','Dungeon','Companions','Guild','Settings']];
for(const quickNavDestinations of selections){
 const saved=validateGameSettings({...state.settings,quickNavDestinations});
 assert(saved.quickNavDestinations?.join(',')===quickNavDestinations.join(','),'Full settings compatibility must preserve exact client-selected IDs and order');
}
for(const quickNavDestinations of [['Unknown'],[null],Array(9).fill('Guild')]){
 let rejected=false;try{validateGameSettings({...state.settings,quickNavDestinations})}catch{rejected=true}
 assert(rejected,'Unknown, non-string and oversized shortcut arrays remain invalid');
}
const legacy={...state.settings,retiredChatSetting:true,defaultWorldChat:2,chatDockLines:3};
const valid=validateGameSettings(legacy);
assert(valid.defaultWorldChat===2&&valid.chatDockLines===3,'Chat settings must survive legacy payload validation');
assert(!('retiredChatSetting' in valid),'Retired settings must not be persisted');
let rejected=false;
try{validateGameSettings({...legacy,defaultWorldChat:99})}catch{rejected=true}
assert(rejected,'Invalid supported chat settings must still be rejected');
console.log('PASS: legacy chat settings, strict validation, and default navigation');
