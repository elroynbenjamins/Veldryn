import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {pendingGuildApplicationCount,myGuild,socialNotificationSnapshot,type SocialNotificationGuild,type SocialNotificationSnapshot} from './social';
import {useAuthSession} from './AuthSessionProvider';
import {claimableOnlineGuildProjectRewardCount} from './guild-projects-v18';

export interface SocialNotificationCounts{
  friendRequests:number;
  chatUnread:number;
  chatMentions:number;
  guildChatUnread:number;
  guildChatMentions:number;
  guildFirstUnreadMessageId?:string;
  partyChatUnread:number;
  partyChatMentions:number;
  partyFirstUnreadMessageId?:string;
  guild:number;
  guildApplications:number;
  guildInvites:number;
  guildProjectRewards:number;
  party:number;
  partyInvites:number;
  /** The Party Event needs the player. Undefined until the server has answered; null when the
   * server does not send the flag, and the app has to ask for the event itself. */
  partyEventAttention?:boolean|null;
  /** Party Events are open on the server. Undefined when the server has not said. */
  partyEventReleased?:boolean;
  events:number;
  account:number;
}

const ZERO:SocialNotificationCounts={friendRequests:0,chatUnread:0,chatMentions:0,guildChatUnread:0,guildChatMentions:0,guildFirstUnreadMessageId:undefined,partyChatUnread:0,partyChatMentions:0,partyFirstUnreadMessageId:undefined,guild:0,guildApplications:0,guildInvites:0,guildProjectRewards:0,party:0,partyInvites:0,events:0,account:0};

/** Delay optional badge reads, not authoritative actions or live chat.
 * Foreground returns and explicit actions refresh at once; open chats are live. */
export function socialNotificationPollDelay(failures:number,random=Math.random()){
 const base=60_000;
 const delay=failures>0?Math.min(120_000,base*2**Math.min(failures,2)):base;
 return Math.min(120_000,delay+Math.floor(Math.max(0,Math.min(1,random))*5_000));
}

/** Same shape as the separate guild reads: undefined marks a part that could not be read. */
function snapshotGuildCounts(guild:SocialNotificationGuild|null,accountId:string){
 if(!guild)return {mine:undefined,guildProjectRewards:undefined,guildApplicationsCount:undefined};
 if(guild.accountId!==accountId)return null;
 return {mine:guild.guildId?{guild_id:guild.guildId}:null,guildProjectRewards:guild.projectRewards??undefined,guildApplicationsCount:guild.applications??undefined};
}

export function useSocialNotificationCounts(pollEnabled=true){
  const {session}=useAuthSession(),accountId=session?.user.id;
  const [counts,setCounts]=useState<SocialNotificationCounts>(ZERO);
  const activeAccount=useRef(accountId),countsAccount=useRef(accountId),inFlight=useRef<{accountId:string;promise:Promise<void>;refreshAgain:boolean}|null>(null);
  const confirmedGuild=useRef<string|null>(null);
  const pollHealth=useRef({failures:0});
  activeAccount.current=accountId;
  const refresh=useCallback((force=true)=>{
    if(activeAccount.current!==accountId||(AppState.currentState!=='active'&&AppState.currentState!==null))return Promise.resolve();
    if(!accountId){countsAccount.current=accountId;setCounts(ZERO);return Promise.resolve();}
    if(inFlight.current?.accountId===accountId){if(force)inFlight.current.refreshAgain=true;return inFlight.current.promise;}
    const request={accountId,promise:Promise.resolve(),refreshAgain:false};inFlight.current=request;
    const promise=(async()=>{
    do{
    const forceGuildRead=force||request.refreshAgain;
    request.refreshAgain=false;
    try{
      const stillCurrent=()=>inFlight.current===request&&activeAccount.current===accountId&&(AppState.currentState==='active'||AppState.currentState===null);
      const social=await socialNotificationSnapshot(stillCurrent).catch(():SocialNotificationSnapshot=>({incoming:undefined,invites:null,chat:null,guild:null}));
      // Servers without the combined snapshot still need the separate guild reads.
      const loadGuildCounts=async()=>{
        const mine=await myGuild(!forceGuildRead).catch(()=>undefined);
        // Do not start dependent reads after the owning account has changed.
        if(!stillCurrent()||(mine&&mine.account_id!==accountId))return null;
        // Start both guild reads as soon as membership is known, rather than
        // waiting for unrelated friend/invitation/chat requests to finish.
        const [guildProjectRewards,guildApplicationsCount]=await Promise.all([
          mine?claimableOnlineGuildProjectRewardCount(mine,forceGuildRead).catch(()=>undefined):mine===null?0:undefined,
          mine&&(mine.role==='leader'||mine.role==='officer')?pendingGuildApplicationCount(mine.guild_id).catch(()=>undefined):mine===undefined?undefined:0,
        ]);
        return {mine,guildProjectRewards,guildApplicationsCount};
      };
      const guildCounts=social.guild===undefined?await loadGuildCounts():snapshotGuildCounts(social.guild,accountId);
      if(!guildCounts||!stillCurrent())return;
      const {incoming,invites,chat,partyEvent,partyEventReleased}=social;
      const {mine,guildProjectRewards,guildApplicationsCount}=guildCounts;
      const healthy=incoming!==undefined&&invites!==null&&chat!==null&&mine!==undefined&&guildProjectRewards!==undefined&&guildApplicationsCount!==undefined;
      pollHealth.current={failures:healthy?0:Math.min(2,pollHealth.current.failures+1)};
      let guildInvites:number|undefined,partyInvites:number|undefined;
      let chatAttention:{guildUnread:number;guildMentions:number;guildFirstUnreadMessageId?:string;partyUnread:number;partyMentions:number;partyFirstUnreadMessageId?:string}|null=null;
      if(invites){guildInvites=invites.guild.length;partyInvites=invites.party.length;}
      if(chat)chatAttention={guildUnread:Number(chat.guild?.unread??0),guildMentions:Number(chat.guild?.mentions??0),guildFirstUnreadMessageId:chat.guild?.firstUnreadMessageId??undefined,partyUnread:Number(chat.party?.unread??0),partyMentions:Number(chat.party?.mentions??0),partyFirstUnreadMessageId:chat.party?.firstUnreadMessageId??undefined};
      if(inFlight.current!==request||activeAccount.current!==accountId)return;
      countsAccount.current=accountId;
      const guildChanged=mine!==undefined&&confirmedGuild.current!==(mine?.guild_id??null);
      if(mine!==undefined)confirmedGuild.current=mine?.guild_id??null;
      setCounts(current=>{
        const applications=guildApplicationsCount??(guildChanged?0:current.guildApplications);
        const guildInviteCount=guildInvites??current.guildInvites,partyInviteCount=partyInvites??current.partyInvites;
        const guild=applications+guildInviteCount,party=partyInviteCount;
        const guildChatUnread=chatAttention?.guildUnread??current.guildChatUnread,guildChatMentions=chatAttention?.guildMentions??current.guildChatMentions;
        const guildFirstUnreadMessageId=chatAttention?chatAttention.guildFirstUnreadMessageId:current.guildFirstUnreadMessageId;
        const partyChatUnread=chatAttention?.partyUnread??current.partyChatUnread,partyChatMentions=chatAttention?.partyMentions??current.partyChatMentions;
        const partyFirstUnreadMessageId=chatAttention?chatAttention.partyFirstUnreadMessageId:current.partyFirstUnreadMessageId;
        const chatUnread=guildChatUnread+partyChatUnread,chatMentions=guildChatMentions+partyChatMentions;
        const next={...current,friendRequests:incoming??current.friendRequests,chatUnread,chatMentions,guildChatUnread,guildChatMentions,guildFirstUnreadMessageId,partyChatUnread,partyChatMentions,partyFirstUnreadMessageId,guild,guildApplications:applications,guildInvites:guildInviteCount,guildProjectRewards:guildProjectRewards??(guildChanged?0:current.guildProjectRewards),party,partyInvites:partyInviteCount};
        const updated={...next,partyEventReleased:partyEventReleased??current.partyEventReleased,partyEventAttention:partyEvent===undefined?current.partyEventAttention:partyEvent,account:next.friendRequests+next.chatUnread+next.guild+next.guildProjectRewards+next.party+next.events};
        // An unchanged poll must preserve object identity: the app shell consumes
        // these counts and should not rerender on every background refresh.
        return (Object.keys(updated) as (keyof SocialNotificationCounts)[]).every(key=>updated[key]===current[key])?current:updated;
      });
    }catch{
      // Notification polling must never interrupt gameplay or sign-in.
      if(inFlight.current===request&&activeAccount.current===accountId)pollHealth.current={failures:Math.min(2,pollHealth.current.failures+1)};
    }
    // A read acknowledgement or invitation action may finish during the old
    // snapshot request. One serial reread keeps its badge update from being lost.
    }while(request.refreshAgain&&inFlight.current===request&&activeAccount.current===accountId&&(AppState.currentState==='active'||AppState.currentState===null));
    })().finally(()=>{if(inFlight.current===request)inFlight.current=null;});
    request.promise=promise;return promise;
  },[accountId]);
  useEffect(()=>{
    inFlight.current=null;confirmedGuild.current=null;pollHealth.current={failures:0};countsAccount.current=accountId;setCounts(ZERO);
    return()=>{inFlight.current=null;};
  },[accountId]);
  useEffect(()=>{
    // Optional background reads wait for the first usable gameplay screen.
    // Explicit refresh remains available, and pausing polls preserves badges.
    if(!pollEnabled||!accountId)return;
    let previous=AppState.currentState,stopped=false,generation=0;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const clearTimer=()=>{if(timer!==undefined){clearTimeout(timer);timer=undefined;}};
    const active=()=>AppState.currentState==='active'||AppState.currentState===null;
    const poll=async(force=false)=>{
      clearTimer();const current=++generation;
      if(stopped||!accountId||!active())return;
      await refresh(force);
      if(!stopped&&current===generation&&active())timer=setTimeout(()=>void poll(),socialNotificationPollDelay(pollHealth.current.failures));
    };
    void poll();
    const sub=AppState.addEventListener('change',status=>{const resumed=previous!=='active'&&status==='active';previous=status;if(status!=='active'){generation++;clearTimer();}else if(resumed)void poll(true);});
    return()=>{stopped=true;generation++;clearTimer();sub.remove();};
  },[accountId,refresh,pollEnabled]);
  return {counts:countsAccount.current===accountId?counts:ZERO,refresh};
}
