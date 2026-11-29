import {newGame} from '../src/core/game';
import {validateGameSettings,validateGameCommand,validatePresentationPreferences} from '../src/core/game-commands';
import {DEFAULT_QUICK_NAV_DESTINATIONS,normalizeQuickNavDestinations,QUICK_NAV_DESTINATIONS} from '../src/core/quick-navigation';

import {defaultChatEmoteTray} from '../src/core/chat-emotes';

function assert(ok:unknown,message:string){if(!ok)throw new Error(message)}
const state=newGame(0);
assert(state.settings.quickNavDestinations?.join(',')===DEFAULT_QUICK_NAV_DESTINATIONS.join(','),'New accounts should get five recommended shortcuts');
assert(DEFAULT_QUICK_NAV_DESTINATIONS.join(',')==='Guild,Quests,ResourceCodex,Party,Activity','New More shortcut default order');
assert(normalizeQuickNavDestinations(['Quests','Dungeon','Companions','Guild','Settings']).join(',')===DEFAULT_QUICK_NAV_DESTINATIONS.join(','),'Old default moves to new default');
assert(normalizeQuickNavDestinations(['Dungeon','Character','Party','Inventory','Forge']).join(',')==='Dungeon,Guild,Party,Quests,Forge','Keep valid customization in its slots');
assert(normalizeQuickNavDestinations(['Forge','Forge','Account','Empty','Settings']).join(',')==='Forge,Guild,Quests,ResourceCodex,Settings','Replace duplicates and retired entries with unique defaults');
assert(!QUICK_NAV_DESTINATIONS.some(id=>['Home','Character','Skills','World','Inventory','More','Account','Empty'].includes(id)),'Permanent navigation and empty entries are not selectable');
assert(normalizeQuickNavDestinations(['Guild','Quests','ResourceCodex','Party','Activity']).join(',')===DEFAULT_QUICK_NAV_DESTINATIONS.join(','),'Normalization is idempotent');
const legacy={...state.settings,retiredChatSetting:true,defaultWorldChat:2,chatDockLines:3};
const valid=validateGameSettings(legacy);
assert(valid.defaultWorldChat===2&&valid.chatDockLines===3,'Chat settings must survive legacy payload validation');
assert(!('retiredChatSetting' in valid),'Retired settings must not be persisted');
let rejected=false;
try{validateGameSettings({...legacy,defaultWorldChat:99})}catch{rejected=true}
assert(rejected,'Invalid supported chat settings must still be rejected');
console.log('PASS: legacy chat settings, strict validation, and default navigation');

const tray=defaultChatEmoteTray();
const patch=validatePresentationPreferences({uiTheme:'ivory',language:'de',numberMode:'exact',chatEmoteTrayIds:tray});
assert(patch.chatEmoteTrayIds?.join(',')===tray.join(','),'Valid five-emote tray keeps its order');
assert(Object.keys(patch).length===4,'Patch never inserts unrelated settings defaults');
for(const args of [{},{language:null},{textScale:1.2},{reduceMotion:'false'},{defaultWorldChat:4},{chatEmoteTrayIds:Array(5).fill(tray[0])},{chatEmoteTrayIds:['unknown']},{favoriteItemIds:[]},{autoEatThresholdPct:80}]){
 let rejected=false;try{validateGameCommand({type:'presentation_preferences',args})}catch{rejected=true}
 assert(rejected,'Invalid presentation patch must be rejected: '+JSON.stringify(args));
}
console.log('PASS: isolated presentation settings validation and emote order');
