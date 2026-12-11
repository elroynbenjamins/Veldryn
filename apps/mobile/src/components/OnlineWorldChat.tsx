import {gameAlert} from '../core/game-alerts';
import {SectionHeadingV2} from './GameUiV2';
import {useSocialText} from '../i18n/social';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {ChatPlayerSheet} from './ChatPlayerSheet';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {onlineConfigured} from '../online/supabase';
import {useChatFeed} from '../online/useChatFeed';
import {postWorldMessage,worldChatCommandKey,VISIBLE_WORLD_CHANNELS,worldMessages,type WorldMessage} from '../online/social';
import {Language,ot} from '../i18n';
import {ChatComposer} from './ChatComposer';
import {CHAT_MAX_EMOTES_PER_MESSAGE,chatEmoteCount,chatUnavailableEmoteIds} from '../core/chat-emotes';
import {ChatMessageRow} from './ChatMessageRow';
import {ChatLog} from './ChatLog';
import {ChatMentionSuggestions} from './ChatMentionSuggestions';
import {visibleWorldChatIndex} from '../core/world-chat-visibility';
import {useOwnChatSocialName} from '../online/useOwnChatSocialName';
import {useLiveForgeChat} from '../online/useLiveForgeChat';
import {forgeInspectLines,mergeLiveForgeChat,type LiveForgeChatRow,type ForgeBaseStats} from '../core/live-forge-chat';
import {itemDef} from '../content/items';
import {gearStatsAtRank} from '../core/equipment-enhancement';
import {rarityMeta,rarityNameColor} from '../core/item-rarity';

export function OnlineWorldChat({playerName,language,unlockedEmoteIds=[],trayIds=[],bodyPresentation='male',onTrayChange,onManageEmotes,embedded=false,reduceMotion=false,selectedChannel,active=true}:{playerName:string;language:Language;unlockedEmoteIds?:readonly string[];trayIds?:readonly string[];bodyPresentation?:'male'|'female';onTrayChange?:(ids:string[])=>void|Promise<void>;onManageEmotes?:()=>void;embedded?:boolean;reduceMotion?:boolean;selectedChannel?:number;active?:boolean}){
 const st=useSocialText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [open,setOpen]=useState(embedded),[localChannel,setChannel]=useState(0),[drafts,setDrafts]=useState<Record<string,string>>({}),[selected,setSelected]=useState<WorldMessage|null>(null),[busy,setBusy]=useState(false);
 const channel=visibleWorldChatIndex(selectedChannel??localChannel),channelId=VISIBLE_WORLD_CHANNELS[channel].id;
 const {value:rows,error,accountId,refresh,setValue:setRows}=useChatFeed<WorldMessage[]>({key:`world:${channelId}`,read:()=>worldMessages(channelId),initial:[],active:active&&(open||embedded),channelType:'world',channelId});
 const live=useLiveForgeChat(accountId,active&&(open||embedded));
 const chatRows=useMemo(()=>mergeLiveForgeChat(rows,live.rows),[rows,live.rows]);
 const draftKey=`${accountId}:${channelId}`,text=drafts[draftKey]??'',currentAccount=useRef(accountId),sending=useRef(false),pending=useRef(new Map<string,{body:string;key:string}>());currentAccount.current=accountId;
 const chatPlayerName=useOwnChatSocialName(accountId,active&&(open||embedded))??playerName;
 const setText=(update:string|((previous:string)=>string))=>setDrafts(previous=>({...previous,[draftKey]:typeof update==='function'?update(previous[draftKey]??''):update}));
 useEffect(()=>{setDrafts({});setSelected(null);pending.current.clear();},[accountId]);
 useEffect(()=>setSelected(null),[channelId]);
 if(!onlineConfigured)return null;
 if(!open&&!embedded)return <Panel><SectionHeadingV2 domain="social">{ot(language,'chat.world')}</SectionHeadingV2><Text style={s.note}>{ot(language,'chat.closed')}</Text><GameButton title={ot(language,'chat.open')} onPress={()=>setOpen(true)}/></Panel>;
 const send=async()=>{
  const body=text.trim();if(!body||sending.current||!accountId)return;
  if(chatEmoteCount(body)>CHAT_MAX_EMOTES_PER_MESSAGE){gameAlert.alert(st("World chat"),st("Use at most 2 emotes in one message."));return}
  if(chatUnavailableEmoteIds(body,unlockedEmoteIds).length){gameAlert.alert(st("World chat"),st("One or more emotes in this message are still locked."));return}
  let request=pending.current.get(draftKey);
  if(!request||request.body!==body){request={body,key:worldChatCommandKey()};pending.current.set(draftKey,request);}
  sending.current=true;setBusy(true);
  try{
   await postWorldMessage(channelId,body,chatPlayerName,request.key);
   if(currentAccount.current!==accountId||pending.current.get(draftKey)!==request)return;
   pending.current.delete(draftKey);
   // Clear only the draft actually acknowledged by the server. Switching
   // channels or editing while sending must not erase a different draft.
   setDrafts(previous=>previous[draftKey]?.trim()===body?{...previous,[draftKey]:''}:previous);
   await refresh();
  }catch(reason){if(currentAccount.current===accountId&&pending.current.get(draftKey)===request)gameAlert.alert(st("World chat"),reason instanceof Error?reason.message:st("Unable to send message."));}
  finally{sending.current=false;setBusy(false);}
 };
 const inspectForge=(row:LiveForgeChatRow)=>{
  const heading=row.items.length===1?rarityMeta(row.forge.rarity).label+' '+row.forge.equipmentName:st('Crafted equipment ({count})',{count:row.items.length});
  const lines=[st('Crafted by {name}',{name:row.forge.characterName})];
  for(const entry of row.items){
   if(row.items.length>1)lines.push('',rarityMeta(entry.forge.rarity).label+' '+entry.forge.equipmentName);
   lines.push(st('Quality')+' '+entry.forge.quality+'/100');
   let base:ForgeBaseStats|undefined;
   if(entry.itemId)try{const item=itemDef(entry.itemId);if(item.type==='gear'&&!entry.itemId.startsWith('WB64_'))base=gearStatsAtRank(entry.itemId,0);}catch{/* Unknown catalogue item: never invent base stats. */}
   if(entry.inspection){
    if(!base)lines.push(st('Base stats unavailable for this equipment.'));
    lines.push(...forgeInspectLines(entry.inspection,base,st));
   }else lines.push(st('Detailed rolls unavailable for this announcement.'));
  }
  gameAlert.alert(heading,lines.join('\n'));
 };
 const mentionNames=[...new Map(rows.map(row=>[row.sender_name.toLocaleLowerCase(),row.sender_name])).values()];
 const content=<View style={[s.root,embedded&&s.expandedRoot]}>
  {selectedChannel===undefined&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.channels} showsVerticalScrollIndicator={false}>{VISIBLE_WORLD_CHANNELS.map((item,index)=><Pressable key={item.id} accessibilityRole="tab" accessibilityState={{selected:channel===index}} onPress={()=>setChannel(index)} style={[s.channel,channel===index&&s.channelActive]}><Text style={[s.channelText,channel===index&&s.channelTextActive]}>{item.name}</Text><Text style={s.language}>{item.language}</Text></Pressable>)}</ScrollView>}
  <Pressable accessibilityRole="switch" accessibilityState={{checked:!live.hidden,disabled:!live.ready}} disabled={!live.ready} onPress={live.toggle} style={{alignSelf:'flex-end',paddingVertical:4}}><Text style={s.note}>{st(live.hidden?'Show crafting announcements':'Hide crafting announcements')}</Text></Pressable>
  <ChatLog expanded={embedded} active={active&&(open||embedded)} channelKey={draftKey} items={chatRows} emptyText={ot(language,'chat.none')} renderItem={row=>'forge' in row?<Pressable accessibilityRole="button" accessibilityLabel={st('Inspect crafted equipment')+' '+row.forge.equipmentName} onPress={()=>inspectForge(row)} style={[s.forgeRow,{borderLeftColor:rarityMeta(row.forge.rarity).color}]}><Text style={s.note}>{st('System · Crafting')}</Text><Text style={{color:C.text,fontSize:13,lineHeight:19}}>{st('{name} crafted',{name:row.forge.characterName})} <Text style={{color:rarityNameColor(row.forge.rarity,C.dark,C.text),fontWeight:'800'}}>{rarityMeta(row.forge.rarity).label} {row.forge.equipmentName}</Text> · Q{row.forge.quality}/100{row.count>1?' '+st('+{count} more Epic+ crafts',{count:row.count-1}):''}</Text></Pressable>:<ChatMessageRow accountId={row.account_id} name={row.sender_name} body={row.body} createdAt={row.created_at} guildTag={row.guild_tag} tagColorId={row.guild_tag_color_id} nameStyle={row.player_name_style} badges={row.player_badges} mentionName={chatPlayerName} onPress={()=>setSelected(row)} reduceMotion={reduceMotion} compact={embedded} messageId={row.id}/>} />
  {!!error&&<View accessibilityRole="alert" style={s.errorCard}><Text style={s.errorLabel}>{st("CHAT UNAVAILABLE")}</Text><Text style={s.error}>{error}</Text><GameButton compact title={st("Retry")} tone="secondary" onPress={()=>refresh()}/></View>}
  <ChatMentionSuggestions value={text} names={mentionNames} currentName={chatPlayerName} onChange={setText}/>
  <ChatComposer accessibilityLabel={st("World chat message")} value={text} onChangeText={setText} onSend={()=>send()} placeholder={ot(language,'chat.placeholder')} busy={busy} disabled={!accountId} emotes={{unlockedIds:unlockedEmoteIds,trayIds,bodyPresentation,onTrayChange,onManageEmotes,onPick:token=>setText(value=>(value+token).slice(0,300))}}/>
  {!embedded&&<Pressable accessibilityRole="button" onPress={()=>setOpen(false)} style={s.closeInline}><Text style={s.closeText}>{ot(language,'chat.close')}</Text></Pressable>}
  <ChatPlayerSheet reduceMotion={reduceMotion} message={selected?{...selected,message_id:selected.id}:null} onClose={()=>setSelected(null)} onBlocked={accountId=>setRows(current=>current.filter(message=>message.account_id!==accountId))}/>
 </View>;
 return embedded?content:<Panel>{content}</Panel>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({forgeRow:{borderLeftWidth:3,paddingHorizontal:9,paddingVertical:5,marginVertical:3,backgroundColor:C.panel2,borderRadius:6,gap:2},root:{gap:spacing.sm,flexShrink:1,minHeight:0},expandedRoot:{flex:1},title:{...typography.title,color:C.text},note:{...typography.caption,color:C.muted},channels:{gap:7,paddingVertical:2},channel:{minHeight:44,minWidth:92,justifyContent:'center',paddingHorizontal:13,borderWidth:1,borderColor:C.line,borderRadius:14,backgroundColor:C.bg},channelActive:{backgroundColor:C.selection,borderColor:C.selectionLine},channelText:{...typography.bodyStrong,color:C.muted},channelTextActive:{color:C.text},language:{fontSize:9,lineHeight:12,color:C.muted},errorCard:{gap:4,padding:spacing.sm,borderWidth:1,borderColor:C.bad,borderRadius:12,backgroundColor:C.badSurface},errorLabel:{...typography.caption,color:C.bad,fontWeight:'900',letterSpacing:1},error:{...typography.caption,color:C.text},closeInline:{minHeight:44,alignItems:'center',justifyContent:'center'},closeText:{...typography.bodyStrong,color:C.muted}});}
