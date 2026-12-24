import {newGame} from '../src/core/game';
import {playerFacingGameplayError} from '../src/core/feature-unlocks';
import {executeGameCommand,PATCHABLE_SETTINGS,settingsPatchBetween,settingsPatchMatches,settingsForOnlineCommand,validateGameSettings,validateSettingsPatch} from '../src/core/game-commands';
import {DEFAULT_QUICK_NAV_DESTINATIONS,normalizeQuickNavDestinations,QUICK_NAV_DESTINATIONS} from '../src/core/quick-navigation';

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
assert(validateGameSettings({...legacy,defaultWorldChat:5}).defaultWorldChat===5,'Indonesian is a valid default channel');
assert(settingsForOnlineCommand({...state.settings,defaultWorldChat:5}).defaultWorldChat===5&&settingsForOnlineCommand({...state.settings,defaultWorldChat:6 as unknown as 5}).defaultWorldChat===1,'Full settings keep a known channel and replace an unknown one');
const cases=[
 {language:'nl'},{uiTheme:'ember'},{numberMode:'exact'},{reduceMotion:true},{textScale:1.15},
 {autoEatThresholdPct:80},{stopCombatWhenOutOfFood:false},{autoTravelQueuedActivities:false},{autoJoinWorldChat:false},
 {defaultWorldChat:5},{chatDockLines:3},{chatEmoteTrayIds:['male_01','male_02','male_03','male_04','male_05']},
 {quickNavDestinations:['Forge','Pets','Collections','Events','ResourceCodex']}
];
assert(cases.length===PATCHABLE_SETTINGS.length,'Every synced preference has a regression');
for(const input of cases){
 const patch=validateSettingsPatch(input);
 const legacyState={...state,settings:{...state.settings,defaultWorldChat:99 as unknown as 1,seenItemIds:Array(1001).fill('legacy')}};
 const result=executeGameCommand(legacyState,{type:'settings_patch',args:{patch}},0).state;
 assert(settingsPatchMatches(result.settings,patch),'Patch must be reflected in the saved state');
 assert(JSON.stringify(result.settings)===JSON.stringify({...legacyState.settings,...patch}),'Unrelated preference values remain untouched');
 assert(settingsPatchMatches({...state.settings,...patch},settingsPatchBetween(state.settings,{...state.settings,...patch})),'Patch diff matches candidate');
}
for(const patch of [null,[],{}, {gold:100},{favoriteItemIds:[]},{language:'xx'},{uiTheme:'invalid'},{numberMode:'invalid'},{textScale:9},{reduceMotion:1},{autoEatThresholdPct:99},{autoTravelQueuedActivities:'true'},{stopCombatWhenOutOfFood:0},{autoJoinWorldChat:'true'},{defaultWorldChat:0},{defaultWorldChat:6},{defaultWorldChat:'5'},{chatDockLines:4},{chatEmoteTrayIds:['fake']},{quickNavDestinations:['Guild']},{reduceMotion:true,gold:100}]){
 let rejected=false;try{validateSettingsPatch(patch)}catch{rejected=true}
 assert(rejected,'Malformed setting or forbidden field must be rejected');
}
for(const message of ['invalid_settings','invalid_command','invalid_setting_chatDockLines','invalid_session','network timeout','pending_action','stale_state','Database error: internal constraint details','Unexpected server response']){
 const friendly=playerFacingGameplayError(message,'settings_patch');
 assert(friendly!==message&&!friendly.includes('constraint details'),'Settings failures should not expose technical details: '+message);
}
assert(playerFacingGameplayError('auto_travel_premium_required','settings_patch').includes('VIP'),'Premium requirement remains actionable');
assert(playerFacingGameplayError('unrelated gameplay error','start')==='unrelated gameplay error','Unrelated error handling is unchanged');
const orderedTray=['male_05','male_03','male_01','male_04','male_02'];
assert(JSON.stringify(validateSettingsPatch({chatEmoteTrayIds:orderedTray}).chatEmoteTrayIds)===JSON.stringify(orderedTray),'Valid emote order survives patch validation');
for(const patch of [{language:null},{textScale:1.2},{reduceMotion:'false'},{defaultWorldChat:99},{chatEmoteTrayIds:Array(5).fill('male_01')},{chatEmoteTrayIds:null},{lockedItemIds:[]}]){
 let denied=false;try{validateSettingsPatch(patch)}catch{denied=true}
 assert(denied,'Invalid isolated preference rejected: '+JSON.stringify(patch));
}
console.log('PASS: legacy settings, all 13 field-level preferences, malformed input, friendly errors, and default navigation');
