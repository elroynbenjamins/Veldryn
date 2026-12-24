/** Visibility: English, Spanish, French, Indonesian and World; all five channels visible. */
import {assert} from './test-assert';
import {
 VISIBLE_WORLD_CHAT_CHANNEL_IDS,isVisibleWorldChatChannel,
 defaultVisibleWorldChatIndex,isWorldChatPreference,visibleWorldChatIndex,
} from '../src/core/world-chat-visibility';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
import {socialLabel} from '../src/i18n/social';
import {gameErrorText} from '../src/i18n/game-error-text';
import {newGame} from '../src/core/game';
import {normalizeSave} from '../src/core/save-normalization';
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
const read=(path:string)=>fs.readFileSync(path,'utf8');

assert.deepEqual([...VISIBLE_WORLD_CHAT_CHANNEL_IDS],['world-1','world-2','world-3','world-4','world-5']);
assert.equal(isVisibleWorldChatChannel('world-1'),true);
assert.equal(isVisibleWorldChatChannel('world-2'),true);
assert.equal(isVisibleWorldChatChannel('world-3'),true);
assert.equal(isVisibleWorldChatChannel('world-4'),true);
assert.equal(isVisibleWorldChatChannel('world-5'),true);
assert.equal(isVisibleWorldChatChannel('anything-else'),false);
for(const [preference,expected] of [[undefined,0],[0,0],[1,0],[2,1],[3,2],[4,3],[5,4],[-1,0],[999,0],[NaN,0]] as const){
 assert.equal(defaultVisibleWorldChatIndex(preference),expected,'legacy chat preference must never open a hidden channel: '+preference);
}
// The setting and the channel list are one contract: every number that can be saved opens the channel with that ID.
for(const [index,id] of VISIBLE_WORLD_CHAT_CHANNEL_IDS.entries()){
 assert.ok(isWorldChatPreference(index+1),id+' can be saved as the default');
 assert.equal(VISIBLE_WORLD_CHAT_CHANNEL_IDS[defaultVisibleWorldChatIndex(index+1)],id,'the saved number opens '+id);
}
for(const value of [undefined,null,0,6,1.5,'5',NaN])assert.equal(isWorldChatPreference(value),false,'not a channel: '+value);
for(const [preference,saved] of [[5,5],[4,4],[6,1],[undefined,1]] as const){
 const state=newGame(0);assert.equal(normalizeSave({...state,settings:{...state.settings,defaultWorldChat:preference as 5}}).settings.defaultWorldChat,saved,'loading a save keeps a known channel and replaces an unknown one: '+preference);
}
const inEnglish=['English','Spanish','French','World','Indonesian'];
for(const language of SUPPORTED_LANGUAGES.filter(id=>id!=='en')){
 const names=inEnglish.map(name=>socialLabel(language,name));
 assert.equal(new Set(names).size,5,language+' names every channel differently');
 for(const [index,name] of names.entries())assert.ok(name!==inEnglish[index],language+' translates the channel name '+inEnglish[index]);
 assert.ok(gameErrorText(language,new Error('INVALID_WORLD_CHANNEL'),'Unable to send message.')!=='INVALID_WORLD_CHANNEL',language+': an older server that does not know a channel gives a readable error');
}
for(const [index,expected] of [[undefined,0],[-1,0],[0,0],[1,1],[2,2],[3,3],[4,4],[5,0],[999,0],[NaN,0]] as const){
 assert.equal(visibleWorldChatIndex(index),expected,'invalid picker index must never open hidden channels: '+index);
}

const social=read('src/online/social.ts');
assert.ok(social.includes("id:'world-1',name:'English'"),'English retains its existing database ID');
assert.ok(social.includes("id:'world-2',name:'Spanish'"),'Spanish retains its existing database ID');
assert.ok(social.includes("id:'world-3',name:'French'"),'French retains its existing database ID');
assert.ok(social.includes("id:'world-4',name:'World'"),'World retains its existing database ID: the 2.0.6 app still uses it');
assert.ok(social.includes("id:'world-5',name:'Indonesian'"),'Indonesian gets a new database ID');
assert.ok(social.includes('VISIBLE_WORLD_CHANNELS=WORLD_CHANNELS.slice(0,5)'),
 'visible UI channels must derive from a single allowlist rather than deleting chat data');

const overlay=read('src/components/ChatOverlay.tsx');
const online=read('src/components/OnlineWorldChat.tsx');
const dock=read('src/components/ChatDock.tsx');
const demo=read('src/components/WorldChat.tsx');
const settings=read('src/screens/SettingsScreen.tsx');
assert.ok(overlay.includes('VISIBLE_WORLD_CHANNELS.map((item,index)'),
 'expanded World selector must expose only visible channels');
assert.ok(online.includes('VISIBLE_WORLD_CHANNELS.map((item,index)'),
 'standalone live World Chat must expose only visible channels');
assert.ok(overlay.includes('defaultVisibleWorldChatIndex(state.settings.defaultWorldChat)'),
 'saved default must be normalized when opening expanded chat');
assert.ok(dock.includes('visibleWorldChatIndex(selectedChannel-1)')&&dock.includes('VISIBLE_WORLD_CHANNELS[channelIndex].id'),
 'collapsed chat preview must ignore hidden saved channels');
assert.ok(online.includes('visibleWorldChatIndex(selectedChannel??localChannel)'),
 'standalone chat must ignore hidden selected channel indices');
assert.ok(demo.includes("const channels=[['English','English'],['Spanish','Spanish'],['French','French'],['World','Global'],['Indonesian','Indonesian']];"),
 'local demo must have five selectable channels');
assert.ok(demo.includes('visibleWorldChatIndex(selectedChannel??localChannel)'),
 'local demo should not display old channels via saved defaults');
assert.ok(settings.includes("([{id:1,label:'English'},{id:2,label:'Spanish'},{id:3,label:'French'},{id:4,label:'World'},{id:5,label:'Indonesian'}]"),
 'Settings offers English, Spanish, French, Indonesian and World');
assert.ok(!settings.includes("label:'Global 1'")&&!settings.includes("label:'Global 2'"),
 'Settings must not re-enable hidden World Chat choices');
assert.ok(settings.includes('defaultVisibleWorldChatIndex(state.settings.defaultWorldChat)+1===channel.id'),
 'old preferences show correct default selected setting');
assert.ok((overlay.match(/socialLabel\(state\.settings\.language,(?:VISIBLE_WORLD_CHANNELS\[worldChannel\]|item)\.name\)/g)??[]).length===3&&settings.includes('label={socialLabel(language,channel.label)}'),
 'the picker and Settings show the translated channel names');
const optionsHeight=Number(/languageOptions:\{maxHeight:(\d+)/.exec(overlay)?.[1]),optionHeight=Number(/languageOption:\{minHeight:(\d+)/.exec(overlay)?.[1]);
assert.ok(optionsHeight>=optionHeight*VISIBLE_WORLD_CHAT_CHANNEL_IDS.length,'every channel fits in the picker without scrolling');
console.log('PASS: English, Spanish, French, Indonesian and World Chat visible; all five channels exposed');
