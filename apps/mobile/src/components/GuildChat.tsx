import {gameErrorText} from '../i18n/game-error-text';
import {gameAlert} from '../core/game-alerts';
import {useChatViewportStyle} from './ChatViewport';
import {useSocialText} from '../i18n/social';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {GuildFocusPanel} from './GuildFocusPanel';
import type {GameState} from '../core/types';
import {AppState,StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {ChatComposer} from './ChatComposer';
import {ChatMessageRow} from './ChatMessageRow';
import {ChatRowErrorBoundary} from './ChatRowErrorBoundary';
import {normalizeGuildChatMessages} from '../core/guild-chat-message-safety';
import {ChatPlayerSheet} from './ChatPlayerSheet';
import {GuildTaggedPlayerName} from './GuildTaggedPlayerName';
import {ChatLog} from './ChatLog';
import {ChatMentionSuggestions} from './ChatMentionSuggestions';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {Language,ot} from '../i18n';
import {onlineConfigured} from '../online/supabase';
import {useChatFeed} from '../online/useChatFeed';
import {CHAT_MAX_EMOTES_PER_MESSAGE,chatEmoteCount,chatUnavailableEmoteIds} from '../core/chat-emotes';
import {guildChatCommandKey,guildChatState,guildRoster,markSocialChatRead,sendGuildChat,type GuildChatMessage,type GuildChatState} from '../online/social';
import {chatMentionQueryAtEnd} from '../core/chat-mentions';

export function GuildChat({playerState,language,currentPlayerName,unlockedEmoteIds=[],trayIds=[],bodyPresentation='male',onTrayChange,onManageEmotes,firstUnreadMessageId,onRead,reduceMotion=false,active=true,embedded=false,onTitleChange}:{playerState?:GameState;language:Language;currentPlayerName?:string;unlockedEmoteIds?:readonly string[];trayIds?:readonly string[];bodyPresentation?:'male'|'female';onTrayChange?:(ids:string[])=>void|Promise<void>;onManageEmotes?:()=>void;firstUnreadMessageId?:string;onRead?:()=>void;reduceMotion?:boolean;active?:boolean;embedded?:boolean;onTitleChange?:(title:string)=>void}){
 const st=useSocialText(),viewportStyle=useChatViewportStyle();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {value:snapshot,error:loadError,accountId,refresh:load,setValue:setSnapshot}=useChatFeed<GuildChatState|null>({key:'guild:current',read:()=>guildChatState(),initial:null,active,channelType:'guild',channelIdFromValue:value=>value?.guild?.id});
 const [selected,setSelected]=useState<GuildChatMessage|null>(null),[body,setBody]=useState(''),[mentionRoster,setMentionRoster]=useState<{scope:string;names:string[]}|null>(null),[busy,setBusy]=useState(false),[sendError,setError]=useState('');
 const mentionFlight=useRef<{scope:string;promise:Promise<string[]>}|null>(null),mentionCache=useRef<{scope:string;names:string[];loadedAt:number}|null>(null);
 const pending=useRef<{body:string;key:string}|null>(null),sending=useRef(false),activeRef=useRef(active),onReadRef=useRef(onRead);activeRef.current=active;onReadRef.current=onRead;
 const guild=snapshot?.guild??null,messages=snapshot?.messages??[],error=sendError||loadError,scope=`${accountId}:${guild?.id??''}`,currentScope=useRef(scope);currentScope.current=scope;
 useEffect(()=>{onTitleChange?.(guild?`${guild.tag?'['+guild.tag+'] ':''}${guild.name}`:'');},[guild?.name,guild?.tag,onTitleChange]);
 useEffect(()=>{setSelected(null);setBody('');setError('');pending.current=null;},[scope]);
 // A roster is required only for an actual mention query, not for reading chat.
 const wantsMention=chatMentionQueryAtEnd(body)!==null;
 const mentionNames=mentionRoster?.scope===scope?mentionRoster.names:[];
 useEffect(()=>{mentionCache.current=null;mentionFlight.current=null;setMentionRoster(null);},[scope]);
 useEffect(()=>{
  const guildId=guild?.id;if(!guildId||!accountId||!active||!wantsMention)return;
  let alive=true;
  const loadRoster=async()=>{
   if(!alive||currentScope.current!==scope||(AppState.currentState!=='active'&&AppState.currentState!==null))return;
   const cached=mentionCache.current;
   if(cached?.scope===scope&&Date.now()-cached.loadedAt<60_000){setMentionRoster(cached);return;}
   let flight=mentionFlight.current;
   if(flight?.scope!==scope){
    const promise=guildRoster(guildId).then(rows=>rows.map(row=>row.display_name));
    const request={scope,promise};flight=request;mentionFlight.current=request;
    // Cache once for all waiters; a prior guild/account must never publish.
    void promise.then(names=>{
     if(currentScope.current===scope&&mentionFlight.current===request)mentionCache.current={scope,names,loadedAt:Date.now()};
    }).finally(()=>{if(mentionFlight.current===request)mentionFlight.current=null;}).catch(()=>{});
   }
   try{
    await flight.promise;
    const next=mentionCache.current;
    if(alive&&currentScope.current===scope&&next?.scope===scope)setMentionRoster(next);
   }catch{/* Mention suggestions are optional; retain confirmed names on error. */}
  };
  void loadRoster();
  const foreground=AppState.addEventListener('change',next=>{if(next==='active')void loadRoster();});
  return()=>{alive=false;foreground.remove();};
 },[guild?.id,accountId,scope,active,wantsMention]);

 if(!onlineConfigured)return <View style={s.unavailable}><Text style={s.title}>{ot(language,'chat.guild')}</Text><Text style={s.note}>{st("Guild Chat requires online services. No simulated chat is shown.")}</Text></View>;
 const send=async()=>{
  const clean=body.trim();if(!clean||sending.current||!guild)return;
  if(chatEmoteCount(clean)>CHAT_MAX_EMOTES_PER_MESSAGE){gameAlert.alert(st("Guild chat"),st("Use at most 2 emotes in one message."));return}const locked=chatUnavailableEmoteIds(clean,unlockedEmoteIds);if(locked.length){gameAlert.alert(st("Guild chat"),st("One or more emotes in this message are still locked."));return}
  if(!pending.current||pending.current.body!==clean)pending.current={body:clean,key:guildChatCommandKey()};
  const request=pending.current;
  sending.current=true;setBusy(true);setError('');
  try{await sendGuildChat(clean,request.key);if(currentScope.current!==scope||pending.current!==request)return;setBody(previous=>previous.trim()===clean?'':previous);pending.current=null;await load();}
  catch(reason){if(currentScope.current===scope&&pending.current===request)setError(gameErrorText(language,reason,"Message failed. Try again."))}
  finally{sending.current=false;setBusy(false)}
 };

 if(snapshot&&!guild)return <View style={s.unavailable}><Text style={s.title}>{ot(language,'chat.guild')}</Text><Text style={s.note}>{st("Join an online Guild to use Guild Chat.")}</Text></View>;

 const caughtUp=async(messageId:string)=>{if(!activeRef.current||currentScope.current!==scope||!guild)throw new Error('Chat scope changed.');await markSocialChatRead('guild',guild.id,messageId);if(activeRef.current&&currentScope.current===scope)onReadRef.current?.();};
 return <><GuildChatView header={<GuildFocusPanel scope={scope} active={active} playerState={playerState} reduceMotion={reduceMotion}/>} embedded={embedded} active={active} channelKey={scope} language={language} currentPlayerName={currentPlayerName} unlockedEmoteIds={unlockedEmoteIds} trayIds={trayIds} bodyPresentation={bodyPresentation} onTrayChange={onTrayChange} onManageEmotes={onManageEmotes} firstUnreadMessageId={firstUnreadMessageId} reduceMotion={reduceMotion} guild={guild} messages={messages} body={body} onBodyChange={setBody} mentionNames={mentionNames} busy={busy} error={error} onSend={()=>send()} onRetry={()=>{setError('');return load();}} onSelectMessage={setSelected} onCaughtUp={caughtUp}/>
  <ChatPlayerSheet reduceMotion={reduceMotion} message={selected?.account_id?{...selected,account_id:selected.account_id,message_id:selected.id}:null} onClose={()=>setSelected(null)} onBlocked={blockedId=>setSnapshot(current=>current?{...current,messages:current.messages.filter(message=>message.account_id!==blockedId)}:current)}/>
 </>;
}

/** Shared presentation only: the live wrapper above owns network and account actions. */
export function GuildChatView({header,embedded=false,active=true,channelKey,language,currentPlayerName,unlockedEmoteIds=[],trayIds=[],bodyPresentation='male',onTrayChange,onManageEmotes,firstUnreadMessageId,reduceMotion=false,guild,messages,body,onBodyChange,mentionNames=[],busy=false,error='',onSend,onRetry=()=>{},onSelectMessage,onCaughtUp}:{
 header?:ReactNode;embedded?:boolean;active?:boolean;channelKey?:string;language:Language;currentPlayerName?:string;unlockedEmoteIds?:readonly string[];trayIds?:readonly string[];bodyPresentation?:'male'|'female';onTrayChange?:(ids:string[])=>void|Promise<void>;onManageEmotes?:()=>void;firstUnreadMessageId?:string;reduceMotion?:boolean;
 guild:GuildChatState['guild'];messages:readonly GuildChatMessage[];body:string;onBodyChange:(value:string)=>void;mentionNames?:string[];busy?:boolean;error?:string;onSend:()=>void;onRetry?:()=>void;onSelectMessage?:(message:GuildChatMessage)=>void;onCaughtUp?:(messageId:string)=>void|Promise<void>;
}){
 const st=useSocialText(),viewportStyle=useChatViewportStyle();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const safeMessages=useMemo(()=>normalizeGuildChatMessages(messages),[messages]);
 return <View style={[s.root,embedded&&s.expandedRoot,viewportStyle]}>
  {!embedded&&<View style={s.header}><View style={s.grow}><Text style={s.eyebrow}>{st("GUILD CHANNEL")}</Text>{guild?<GuildTaggedPlayerName name={guild.name} guildTag={guild.tag} tagColorId={guild.tagColorId} style={s.title}/>:<Text numberOfLines={1} style={s.title}>{ot(language,'chat.guild')}</Text>}</View><View style={s.securePill}><Text style={s.secure}>{st("MEMBERS ONLY")}</Text></View></View>}
  {header}
  <ChatLog expanded={embedded} active={active} channelKey={channelKey??guild?.id??'guild:none'} items={safeMessages} firstUnreadMessageId={firstUnreadMessageId} emptyText={st("No Guild messages yet. Start the conversation.")} onCaughtUp={onCaughtUp} renderItem={message=>message.is_system?<View style={s.heraldRow}><Text style={s.heraldText}>✦ {message.body}</Text>{message.created_at?<Text style={s.heraldTime}>{new Date(message.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</Text>:null}</View>:<ChatRowErrorBoundary name={message.sender_name} body={message.body}><ChatMessageRow accountId={message.account_id} name={message.sender_name} body={message.body} createdAt={message.created_at} guildTag={message.guild_tag} tagColorId={message.guild_tag_color_id} nameStyle={message.player_name_style} badges={message.player_badges} role={message.guild_role} mentionName={currentPlayerName} onPress={()=>onSelectMessage?.(message)} reduceMotion={reduceMotion} compact={embedded}/></ChatRowErrorBoundary>} />
  {!!error&&<View accessibilityRole="alert" style={s.errorCard}><Text style={s.errorLabel}>{st("GUILD CHAT UNAVAILABLE")}</Text><Text style={s.error}>{error}</Text><GameButton compact title={st("Retry")} tone="secondary" disabled={busy} onPress={onRetry}/></View>}
  <ChatMentionSuggestions value={body} names={mentionNames} currentName={currentPlayerName} onChange={onBodyChange}/>
  <ChatComposer accessibilityLabel={st("Guild message")} value={body} onChangeText={onBodyChange} onSend={onSend} placeholder={st("Guild message")} busy={busy} disabled={!guild} emotes={{unlockedIds:unlockedEmoteIds,trayIds,bodyPresentation,onTrayChange,onManageEmotes,onPick:token=>onBodyChange((body+token).slice(0,300))}}/>
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:spacing.sm,flexShrink:1,minHeight:0},expandedRoot:{flex:1},unavailable:{gap:4,padding:spacing.md,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
 header:{minHeight:40,flexDirection:'row',alignItems:'center',gap:8},grow:{flex:1,minWidth:0},eyebrow:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.8},title:{...typography.title,color:C.text},securePill:{paddingHorizontal:8,paddingVertical:4,borderWidth:1,borderColor:C.good,borderRadius:99,backgroundColor:C.goodSurface},secure:{fontSize:10,lineHeight:14,color:C.good,fontWeight:'900',letterSpacing:.8},
 note:{...typography.body,color:C.muted,lineHeight:18},
 heraldRow:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:10,paddingVertical:7,borderRadius:radii.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 heraldText:{...typography.caption,color:C.text,flex:1,lineHeight:18},
 heraldTime:{...typography.caption,color:C.muted,fontSize:10},
errorCard:{gap:5,padding:spacing.sm,borderWidth:1,borderColor:C.bad,borderRadius:radii.md,backgroundColor:C.badSurface},errorLabel:{...typography.caption,color:C.bad,fontWeight:'900',letterSpacing:1},error:{...typography.caption,color:C.text},
});}
