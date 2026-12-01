export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
const read=(path:string)=>fs.readFileSync(path,'utf8');
function ok(value:boolean,message:string){if(!value)throw new Error(message)}

import {CHAT_EMOTE_TRAY_SIZE,CHAT_MAX_EMOTES_PER_MESSAGE,availableChatEmotes,chatEmoteCount,defaultChatEmoteTray,normalizeChatEmoteTrayIds} from '../src/core/chat-emotes';

ok(CHAT_EMOTE_TRAY_SIZE===5,'Production chat tray must have exactly five quick slots');
ok(CHAT_MAX_EMOTES_PER_MESSAGE===2,'Production chat must allow at most two emotes per message');
ok(defaultChatEmoteTray('male').length===5&&defaultChatEmoteTray('female').length===5,'Both body presentations must resolve a five-emote default tray');
ok(normalizeChatEmoteTrayIds([...defaultChatEmoteTray('male'),'male_01']).length===5,'Tray normalization must de-duplicate and cap at five');
ok(chatEmoteCount(':male_01: hello :female_01:')===2,'Emote counting must recognize two valid shortcodes');
ok(availableChatEmotes([], 'male').some(row=>row.id==='female_01')&&availableChatEmotes([], 'female').some(row=>row.id==='male_01'),'Both launch emote sets must be available regardless of body presentation');

const types=read('src/core/types.ts');
ok(types.includes('chatDockLines?:1|2|3'),'Game settings must persist a 1/2/3-line collapsed chat preference');
ok(types.includes('chatEmoteTrayIds?:string[]'),'Game settings must persist the selected five-slot emote tray');
const game=read('src/core/game.ts');
ok(game.includes('chatDockLines:1'),'New saves must default to the thin one-line chat dock');
ok(game.includes('chatEmoteTrayIds:[]'),'New saves must allow the body-specific default tray until the player saves custom slots');
const normalization=read('src/core/save-normalization.ts');
ok(normalization.includes('normalizeChatEmoteTrayIds(input.settings?.chatEmoteTrayIds)'),'Legacy saves must normalize the emote tray preference');
const commands=read('src/core/game-commands.ts');
ok(commands.includes('CHAT_EMOTE_TRAY_SIZE'),'Server-owned settings validation must know the canonical tray size');
ok(commands.includes("chatEmoteTrayIds.length!==0&&chatEmoteTrayIds.length!==CHAT_EMOTE_TRAY_SIZE"),'Saved trays must be either legacy-empty or exactly five slots');

const settings=read('src/screens/SettingsScreen.tsx');
ok(settings.includes('Collapsed chat preview'),'Settings must expose collapsed chat preview size');
ok(settings.includes("([1,2,3] as const).map(lines=>"),'Settings must offer one, two and three collapsed lines');
ok(settings.includes('<ChatEmotePicker settingsMode'),'Settings must expose the production five-slot emote editor');

const dock=read('src/components/ChatDock.tsx');
ok(dock.includes('lines?:1|2|3'),'Chat dock must support the persisted 1/2/3-line preference');
ok(dock.includes('selectedChannel?:number')&&dock.includes('selectedChannel-1'),'Chat dock must load the selected default World channel rather than always showing English');
ok(dock.includes("width:'100%'"),'Collapsed chat must be a full-width strip above navigation');
ok(!dock.includes("position:'absolute'"),'Collapsed chat must participate in layout instead of floating over game controls');
ok(!dock.includes('PanResponder'),'Collapsed chat must not drift away from navigation via drag positioning');
ok(dock.includes('rows.slice(-lines)'),'Collapsed chat must show the selected number of most recent World messages');
ok(dock.includes('onPress={onOpen}'),'Tapping the collapsed strip must open full chat');

const overlay=read('src/components/ChatOverlay.tsx');
ok(overlay.includes('lines={state.settings.chatDockLines??1}')&&overlay.includes('selectedChannel={state.settings.defaultWorldChat??1}'),'Chat overlay must pass saved dock height and default channel preferences');
ok(overlay.includes('if(!chatEnabled&&visible)onClose();'),'Turning off chat must close an already-open overlay instead of leaving it hidden in the background');
ok(overlay.includes('trayIds={state.settings.chatEmoteTrayIds}'),'All overlay chat channels must receive the saved quick tray');
ok(overlay.includes('onTrayChange={onEmoteTrayChange}'),'All overlay chat channels must be able to persist edited tray choices');
ok(overlay.includes('useSafeAreaInsets')&&overlay.includes("keyboardVisible?4+(Platform.OS==='android'?keyboardOverlap:0):Math.max(insets.bottom,8)")&&overlay.includes('measureInWindow'),'Expanded chat must preserve safe-area spacing and measure actual Android keyboard occlusion');
ok(overlay.includes('keyboardVerticalOffset={0}')&&overlay.includes('paddingTop:Math.max(insets.top,8)+4'),'Full-screen modal must account for top safe area without double-offsetting the keyboard');
ok(!overlay.includes("paddingBottom:Platform.OS==='android'?76:88"),'Expanded chat must not regress to fixed device-specific bottom offsets');
ok(overlay.includes('useWindowDimensions')&&overlay.includes('compactTabs=width<360||fontScale>=1.25'),'Expanded chat must adapt channel controls on narrow phones and large text');
ok(overlay.includes('keyboard:{width:\'100%\',maxWidth:480,flex:1,justifyContent:\'flex-end\'}'),'Expanded chat must stay anchored above the keyboard while it resizes');
ok(overlay.includes("window:{width:'100%',flex:1,minHeight:0")&&overlay.includes('channelPanel:{flex:1,minHeight:0}'),'Expanded chat must fill available viewport with flex-height channel panels');
ok(overlay.includes('accessibilityRole="tablist"')&&overlay.includes('accessibilityRole="tab"')&&overlay.includes('accessibilityState={{selected,disabled}}'),'Expanded chat must expose direct accessible channel tabs');
ok(overlay.includes('languageMenuOpen')&&overlay.includes('languagePopover'),'World languages must be available from the compact header');
ok(!overlay.includes('channelMenuOpen')&&overlay.includes('<ChatTab channel="world"')&&overlay.includes('<ChatTab channel="guild"'),'Expanded chat must use direct tabs rather than a nested channel picker');
ok(overlay.includes("<SystemNoticeLog expanded state={state} active={visible&&channel==='system'}/>"),'The full-height System channel must render live notices instead of a placeholder');
ok(!overlay.includes('System notices are not available yet.'),'The System channel must not regress to the unavailable placeholder');

const systemNotices=read('src/core/system-notifications.ts');
ok(systemNotices.includes('equipmentCraftingQueue(state)')&&!systemNotices.includes('weeklyOrderPendingRewards'),'System notices must cover completed Forge jobs without presenting auto-settled Contract receipts as claimable rewards');
ok(systemNotices.includes('state.overflow.stacks')&&systemNotices.includes('eventLifecycle(state,nowMs)'),'System notices must cover storage attention and event lifecycle updates');
const systemLog=read('src/components/SystemNoticeLog.tsx');
ok(systemLog.includes('systemNotifications(state,now)')&&systemLog.includes('No system notices right now.'),'The read-only System feed must render actionable state notices and an honest empty state');
ok(systemLog.includes('worldMilestoneFeedV43(20)')&&systemLog.includes("id:'world:'+row.feed_id"),'System chat must include recent opted-in player milestones from the authenticated world feed');

const app=read('App.tsx');
ok(app.includes('onEmoteTrayChange={async ids=>{if(!await saveSettingsPatch({chatEmoteTrayIds:ids},state))'),'Global chat tray edits must persist through normal settings save flow');
ok(app.includes('onTrayChange={async ids=>{if(!await saveSettingsPatch({chatEmoteTrayIds:ids},state))'),'Direct Guild Chat tray edits must persist through normal settings save flow');

const emoteAssets=read('src/theme/chat-emote-assets.ts');
ok(emoteAssets.includes("art['emotes/'+id]"),'Live chat must resolve prepared custom emote artwork');
const picker=read('src/components/ChatEmotePicker.tsx');
ok(picker.includes('Choose your 5 emotes'),'Production picker must expose five-slot editing');
ok(picker.includes('Save 5'),'Production tray editor must save exactly five slots');
ok(picker.includes('CHAT_EMOTE_TRAY_SIZE'),'Production picker must use the canonical tray size');
ok(picker.includes('usedCount>=CHAT_MAX_EMOTES_PER_MESSAGE'),'Quick emote insertion must disable after two emotes are already in the draft');
ok(picker.includes('availableChatEmotes(unlockedIds,bodyPresentation)'),'Tray editing must show the complete starter emote catalog for every character');
ok(picker.includes('chatEmoteArtwork'),'Tray slots must show the actual emote PNGs');
ok(picker.includes('useWindowDimensions')&&picker.includes("stackControls=width<360||fontScale>=1.25"),'Emote tray controls must adapt to narrow phones and large text');
ok(picker.includes('headingRowStack')&&picker.includes('actionsStack')&&picker.includes("actionStack:{flex:0,width:'100%'}"),'Emote editing header and save actions must stack instead of squeezing');

const message=read('src/components/ChatMessageText.tsx');
ok(message.includes('chatEmoteArtwork')&&message.includes('<Image key={index}'),'Chat messages must render custom emote artwork inline');

// The requested compact composer keeps input, emote, and Send on one row.
// Actual narrow/large-text layout properties and controls are also exercised
// through the production components in validate-chat-lifecycle.cjs.
const composer=read('src/components/ChatComposer.tsx');
ok(composer.includes("flexDirection:'row',flexWrap:'nowrap'")&&composer.includes('input:{flex:1,minWidth:0}'),'Shared composer must keep its actions inline while allowing the input to shrink');
ok(composer.includes('send:{width:touchTargetPreferred,minHeight:touchTargetPreferred,flexShrink:0'),'Inline Send must retain the preferred touch target instead of shrinking with the input');
ok(picker.includes('compactToggle:{width:touchTargetPreferred,minHeight:touchTargetPreferred,flexShrink:0'),'Compact emote trigger must retain its preferred touch target');
ok(composer.includes('usedCount={chatEmoteCount(value)}')&&composer.includes('renderTrigger={row}'),'Shared composer must count draft emotes and put its trigger in the input row');
ok(picker.includes('{renderTrigger?renderTrigger(trigger):trigger}')&&picker.includes("root:{width:'100%',minWidth:0}"),'Expanded emote tray must stay in its full-width container outside the input row');

for(const path of ['src/components/OnlineWorldChat.tsx','src/components/GuildChat.tsx','src/components/OnlinePartyChat.tsx']){
 const source=read(path);
 ok(source.includes('CHAT_MAX_EMOTES_PER_MESSAGE'),'Live channel must use the canonical two-emote limit: '+path);
 ok(source.includes('Use at most 2 emotes in one message.'),'Live channel must explain the two-emote cap: '+path);
 ok(source.includes('<ChatComposer')&&source.includes('emotes={{'),'Live channels must use the shared inline composer and emote configuration: '+path);
 ok(source.includes('trayIds')&&source.includes('onTrayChange')&&source.includes('onPick:'),'Live channel must supply the persisted tray and its draft insertion callback: '+path);
 ok(!source.includes('composeStack')&&!source.includes('composeActionsStack'),'Live channels must keep Send beside the emote trigger rather than reintroducing stacked actions: '+path);
}
const offline=read('src/components/WorldChat.tsx');
ok(offline.includes('CHAT_MAX_EMOTES_PER_MESSAGE')&&offline.includes('Use at most 2 emotes in one message.'),'Offline/local chat must mirror the two-emote production rule');
ok(offline.includes('<ChatComposer')&&offline.includes('emotes={{')&&offline.includes('onPick:'),'Offline/local chat must use the same inline composer and editable tray');
ok(!offline.includes('composeStack')&&!offline.includes('composeActionsStack'),'Offline/local chat must keep the same inline action arrangement');

const migration=read('../../backend/supabase/migrations/20261018000180_chat_emote_limit_v1.sql');
ok(migration.includes('before insert or update of body on public.chat_messages'),'Server emote policy must guard every chat_messages write path');
ok(migration.includes("regexp_matches(coalesce(new.body,''), ':[a-z0-9_]+:', 'g')"),'Server must count shortcode-shaped emotes in the message body');
ok(migration.includes('if v_emote_count>2 then'),'Server must reject messages containing a third emote');
ok(migration.includes("raise exception 'CHAT_EMOTE_LIMIT'"),'Server must expose a stable emote-limit rejection');

console.log('PASS: collapsed chat, five-slot trays and the two-emote policy are aligned client/server');
