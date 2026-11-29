import {newGame} from '../src/core/game';
import {executeGameCommand,settingsForOnlineCommand,validateGameSettings} from '../src/core/game-commands';
import {DEFAULT_QUICK_NAV_DESTINATIONS,normalizeQuickNavDestinations,QUICK_NAV_DESTINATIONS} from '../src/core/quick-navigation';

function assert(ok:unknown,message:string){if(!ok)throw new Error(message)}
const state=newGame(0);
assert(state.settings.quickNavDestinations?.join(',')===DEFAULT_QUICK_NAV_DESTINATIONS.join(','),'New accounts should get five recommended shortcuts');
assert(DEFAULT_QUICK_NAV_DESTINATIONS.join(',')==='Guild,Quests,ResourceCodex,Party,Activity','New More shortcut default order');
assert(normalizeQuickNavDestinations(['Quests','Dungeon','Companions','Guild','Settings']).join(',')==='Quests,Dungeon,Companions,Guild,Settings','A valid explicitly selected old default stays intact');
assert(normalizeQuickNavDestinations(['Dungeon','Character','Party','Inventory','Forge']).join(',')==='Dungeon,Guild,Party,Quests,Forge','Keep valid customization in its slots');
assert(normalizeQuickNavDestinations(['Forge','Forge','Account','Empty','Settings']).join(',')==='Forge,Guild,Quests,ResourceCodex,Settings','Replace duplicates and retired entries with unique defaults');
assert(!QUICK_NAV_DESTINATIONS.some(id=>['Home','Character','Skills','World','Inventory','More','Account','Empty'].includes(id)),'Permanent navigation and empty entries are not selectable');
assert(normalizeQuickNavDestinations(['Guild','Quests','ResourceCodex','Party','Activity']).join(',')===DEFAULT_QUICK_NAV_DESTINATIONS.join(','),'Normalization is idempotent');
// Exercise every selectable ID in both the older full-settings path and the dedicated command.
for(const destination of QUICK_NAV_DESTINATIONS){
 const choices=[destination,...QUICK_NAV_DESTINATIONS.filter(id=>id!==destination)].slice(0,5);
 const settings=settingsForOnlineCommand({...state.settings,quickNavDestinations:choices});
 const saved=executeGameCommand(state,{type:'settings',args:{settings}},0).state.settings;
 assert(saved.quickNavDestinations?.join(',')===choices.join(','),'Settings command must preserve the selected order for '+destination);
 const isolated=executeGameCommand({...state,settings:{...state.settings,defaultWorldChat:99 as unknown as 1}},{type:'quick_nav_destinations',args:{destinations:choices}},0).state.settings;
 assert(isolated.quickNavDestinations?.join(',')===choices.join(','),'Dedicated shortcut command preserves selection for '+destination);
 assert(isolated.defaultWorldChat===99 as unknown as 1,'Unrelated legacy preference does not block or change shortcut save');
}
for(const destinations of [[],['Guild','Guild','Party','Forge','Events'],['Guild','Party','Forge','Events','Unknown'],['Guild','Party','Forge','Events','Empty'],null,'Guild']){
 let rejected=false;try{executeGameCommand(state,{type:'quick_nav_destinations',args:{destinations}},0)}catch{rejected=true}
 assert(rejected,'Dedicated shortcut command rejects malformed or obsolete selections');
}
let unknownRejected=false;
try{validateGameSettings({...state.settings,quickNavDestinations:['not_a_destination']})}catch{unknownRejected=true}
assert(unknownRejected,'Unknown shortcut IDs must still be rejected');
const legacy={...state.settings,retiredChatSetting:true,defaultWorldChat:2,chatDockLines:3};
const valid=validateGameSettings(legacy);
assert(valid.defaultWorldChat===2&&valid.chatDockLines===3,'Chat settings must survive legacy payload validation');
assert(!('retiredChatSetting' in valid),'Retired settings must not be persisted');
let rejected=false;
try{validateGameSettings({...legacy,defaultWorldChat:99})}catch{rejected=true}
assert(rejected,'Invalid supported chat settings must still be rejected');
console.log('PASS: legacy chat settings, strict validation, and default navigation');
