import {parseGuildPveBoard,parseGuildPveTreasury} from '../core/guild-pve-encounters';
import {isFrostfallGuildCosmetic} from '../core/guild-customization';
import {supabase,supabasePublicEndpoint,supabasePublicKey,edgeFunctionRegionHeaders} from './supabase';
import {versionedFetch} from './versioned-fetch';
import {guildBossGearCounts} from './guild-boss-gear';
import {readGuildBossAttemptResponse,type GuildBossAttemptOutcome,type GuildBossAttemptReceipt} from '../core/guild-boss-attempt';
import {ACCOUNT_SOCIAL_IDENTITY_RELEASED} from './social-identity-client-gate';
import {chatNameCache} from '../core/chat-name-cache';
import {projectChatSenderNames,type CurrentChatSenderName} from '../core/chat-sender-projection';
import {currentPlayerIdentityViewer,ensurePlayerIdentityViewer,peekPlayerIdentity,playerIdentityDetailsNeedRefresh,playerIdentityNeedsRefresh,storePlayerIdentities,playerIdentityIconWriteVersion,type CachedPlayerIdentity} from './player-identity-cache';
import {CHAT_RECENT_MESSAGE_LIMIT,GUILD_CHAT_RECENT_MESSAGE_LIMIT} from './chat-history';
import {socialListIdentityIds,withSocialListIdentities} from '../core/social-list-projection';
import {normalizePlayerBadges,type PlayerBadgeIdentity} from '../core/player-badges';
import {guildNameError,normalizeGuildName} from '../core/identity-names';
import type {GuildAppearanceEntitlements,GuildBackgroundId,GuildBannerId,GuildFrameId,GuildNameColorId,GuildNameplateId} from '../core/guild-customization';
import type {GuildTagAvailability,GuildTagColorId} from '../core/guild-tags';
import type {PlayerNameStylePreference} from '../core/player-name-style';
import {writePlayerNameStyleForAccount} from '../core/player-name-style-save';
import type {ProfileGuildIdentity} from '../core/profile-guild';

export const WORLD_CHANNELS=[
  {id:'world-1',name:'English',language:'English'},
  {id:'world-2',name:'Spanish',language:'Spanish'},
  {id:'world-3',name:'French',language:'French'},
  {id:'world-4',name:'World',language:'Global'},
  {id:'world-5',name:'Indonesian',language:'Indonesian'},
] as const;
/** English, Spanish, French, World and Indonesian are exposed by the client.
 * Keep the original WORLD_CHANNELS registry and existing database IDs intact.
 */
export const VISIBLE_WORLD_CHANNELS=WORLD_CHANNELS.slice(0,5);
export type WorldMessage={id:string;sender_name:string;body:string;created_at:string;account_id:string;guild_tag?:string|null;guild_tag_color_id?:string|null;player_name_style?:PlayerNameStylePreference|null;player_badges?:PlayerBadgeIdentity};
export type OnlineGuild={background_id?:GuildBackgroundId;member_count?:number;id:string;name:string;tag:string|null;tag_color_id:GuildTagColorId;level:number;member_cap:number;minimum_level:number;join_policy:'open'|'apply'|'invite';banner_id:GuildBannerId;profile_frame_id:GuildFrameId;name_color_id:GuildNameColorId;nameplate_id:GuildNameplateId;motto:string};
export type GuildMember={account_id:string;display_name:string;role:'leader'|'officer'|'member';joined_at:string;last_active_at?:string|null;guild_tag?:string|null;guild_tag_color_id?:string|null;player_name_style?:PlayerNameStylePreference|null;player_badges?:PlayerBadgeIdentity};
export type GuildApplication={id:string;account_id:string;created_at:string;status:'pending'|'accepted'|'declined'|'withdrawn'};
export type FriendRelationship='none'|'friend'|'outgoing_pending'|'incoming_pending';
export type FriendProfile={account_id:string;display_name:string;character_name:string|null;class_id:string|null;level:number|null;profile_title:string|null;guild_tag?:string|null;guild_tag_color_id?:string|null;player_name_style?:PlayerNameStylePreference|null;player_badges?:PlayerBadgeIdentity};
export type FriendSearchResult=FriendProfile&{relationship:FriendRelationship};
export type FriendEntry=FriendProfile&{friends_since:string};
export type FriendRequest={player_badges?:PlayerBadgeIdentity;request_id:string;account_id:string;display_name:string;direction:'incoming'|'outgoing';created_at:string};
export type BlockedPlayer={player_badges?:PlayerBadgeIdentity;account_id:string;display_name:string;blocked_at:string};
export type SocialReportReason='identity'|'harassment_spam';
export type GuildChatMessage={id:string;account_id:string|null;sender_name:string;body:string;created_at:string;guild_tag?:string|null;guild_tag_color_id?:string|null;player_name_style?:PlayerNameStylePreference|null;player_badges?:PlayerBadgeIdentity;guild_role?:'leader'|'officer'|'member'|null};
export interface GuildChatState{guild:{id:string;name:string;tag?:string|null;tagColorId?:string|null}|null;messages:GuildChatMessage[];serverTime:string;}
export interface SocialChatChannelAttention{channelId?:string|null;unread:number;mentions:number;lastReadAt?:string|null;lastReadMessageId?:string|null;firstUnreadMessageId?:string|null;}
export interface SocialChatAttentionState{guild:SocialChatChannelAttention;party:SocialChatChannelAttention;totalUnread:number;totalMentions:number;serverTime:string;}


export interface PartyInvitationView{ id:string;partyId:string;inviterAccountId:string;inviterName:string;focus:'combat'|'skilling'|'mixed';memberCount:number;openSpots:number;expiresAt:string; }
export interface GuildInvitationView{ id:string;guildId:string;inviterAccountId:string;inviterName:string;guildName:string;guildTag?:string|null;memberCount:number;memberCap:number;minimumLevel:number;expiresAt:string; }
export interface SocialInvitationState{party:PartyInvitationView[];guild:GuildInvitationView[];serverTime:string;}
export interface OutgoingInvitationView{id:string;recipientAccountId:string;recipientName:string;expiresAt:string;}
export interface SocialOutgoingInvitationState{party:OutgoingInvitationView[];guild:OutgoingInvitationView[];serverTime:string;}
export interface GuildLeadershipStatus{
 guildId:string;leaderMissing?:boolean;leaderAccountId?:string;leaderName?:string;leaderLastActiveAt?:string|null;
 inactiveDays?:number;thresholdDays:number;eligibleForSuccession?:boolean;
 successorAccountId?:string|null;successorName?:string|null;successorRole?:'officer'|'member'|null;successorLastActiveAt?:string|null;
}
export interface InviteCapability{available:boolean;pending:boolean;reason?:string|null;partyId?:string|null;guildId?:string|null;guildName?:string|null;memberCount?:number;memberCap?:number;minimumLevel?:number;}
export interface SocialInviteCapabilities{party:InviteCapability;guild:InviteCapability;}

export interface GuildNoticeBoardState{guildId:string;body:string;updatedAt?:string|null;updatedByAccountId?:string|null;canEdit:boolean;}


function requireClient(){if(!supabase)throw new Error('Online services are not configured in this build.');return supabase;}
/** Uses the existing signed-in guild directory, never a private roster query. */
export async function profileGuildByTag(tag:string):Promise<ProfileGuildIdentity|null>{
 const {data,error}=await requireClient().from('guilds').select('id,name,tag,tag_color_id,name_color_id,banner_id').eq('tag',tag).maybeSingle();
 if(error)throw error;
 return data?{id:data.id,name:data.name,tag:data.tag,tagColorId:data.tag_color_id,nameColorId:data.name_color_id,bannerId:data.banner_id}:null;
}
export interface SocialProfileIcon {profile_icon_id?:string|null;class_id?:string|null;}
const ACCOUNT_ID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const pendingIdentityQueries=new Map<string,Promise<void>>();
/** Shared, viewer-scoped batch cache: no per-message or per-icon RPC polling. */
export async function guildIdentities(accountIds:readonly string[]):Promise<Map<string,SocialProfileIcon&{guild_tag?:string|null;guild_tag_color_id?:string|null;player_name_style?:PlayerNameStylePreference|null;player_badges?:PlayerBadgeIdentity}>>{
 // One malformed id fails the whole batch on the server, and local previews use
 // placeholder ids, so only real account ids are ever sent.
 const unique=[...new Set(accountIds.filter(id=>ACCOUNT_ID.test(id)))];
 if(!unique.length)return new Map();
 const client=requireClient();
 const {data:{session}}=await client.auth.getSession();
 const viewer=session?.user.id??'';
 await ensurePlayerIdentityViewer(viewer);
 const staleIcons=unique.filter(id=>playerIdentityNeedsRefresh(id));
 const staleDetails=unique.filter(id=>!playerIdentityNeedsRefresh(id)&&playerIdentityDetailsNeedRefresh(id));
 // Full public-profile RPC is expensive; use it at most once per day per icon.
 // Guild tags, name styles and badges use the lighter v2 endpoint every 5 min.
 for(const [candidates,includeIcon] of [[staleIcons,true],[staleDetails,false]] as const){
  const missing=candidates.filter(id=>!pendingIdentityQueries.has(viewer+':'+id));
  for(let i=0;i<missing.length;i+=100){
   const batch=missing.slice(i,i+100);
   const query=(async()=>{
    const args={p_account_ids:batch},iconWriteVersion=playerIdentityIconWriteVersion();
    let hasIcon=includeIcon;
    let result=await client.rpc(includeIcon?'guild_identities_v3':'guild_identities_v2',args);
    if(result.error?.code==='PGRST202'){hasIcon=false;result=await client.rpc('guild_identities_v2',args);}
    if(result.error?.code==='PGRST202'){hasIcon=false;result=await client.rpc('guild_identities',args);}
    if(result.error)throw result.error;
    if(currentPlayerIdentityViewer()!==viewer)return;
    const found=new Map<string,CachedPlayerIdentity>();
    for(const row of result.data??[]){
     found.set(row.account_id,{
      profile_icon_id:row.profile_icon_id??null,class_id:row.class_id??null,
      guild_tag:row.guild_tag??null,guild_tag_color_id:row.guild_tag_color_id??null,
      player_name_style:row.player_name_style??null,player_badges:normalizePlayerBadges(row.player_badges),
     });
    }
    storePlayerIdentities(found,Date.now(),hasIcon,iconWriteVersion);
   })();
   for(const id of batch)pendingIdentityQueries.set(viewer+':'+id,query);
   void query.finally(()=>{for(const id of batch){if(pendingIdentityQueries.get(viewer+':'+id)===query)pendingIdentityQueries.delete(viewer+':'+id);}}).catch(()=>{});
  }
 }
 const stale=[...new Set([...staleIcons,...staleDetails])];
 const flights=[...new Set(stale.map(id=>pendingIdentityQueries.get(viewer+':'+id)).filter((v):v is Promise<void>=>!!v))];
 const settled=await Promise.allSettled(flights);
 // Stale artwork is preferable to an empty avatar on network failure.
 if(settled.some(item=>item.status==='rejected')&&!unique.some(id=>peekPlayerIdentity(id)))throw (settled.find(item=>item.status==='rejected') as PromiseRejectedResult).reason;
 if(currentPlayerIdentityViewer()!==viewer)return new Map();
 return new Map(unique.flatMap(id=>{const row=peekPlayerIdentity(id);return row?[[id,row] as const]:[];}));
}
async function withGuildIdentities<T extends {account_id:string|null}>(rows:T[]){const identities=await guildIdentities(rows.map(row=>row.account_id).filter((id):id is string=>typeof id==='string'&&id.length>0));return rows.map(row=>({...row,...(row.account_id?identities.get(row.account_id):undefined)}));}
/** Cosmetic identity lookup failure must not hide already-authorized messages. */
export async function withChatIdentities<T extends {account_id:string|null;sender_name:string}>(rows:T[]):Promise<T[]>{
 const decorated=await withGuildIdentities(rows).catch(()=>rows);
 // The chat_messages.sender_name field is a write-time snapshot. Resolve
 // current account identities on every feed refresh, including old messages.
 // Older builds must not call this new RPC until Social Names are enabled.
 if(!ACCOUNT_SOCIAL_IDENTITY_RELEASED||!decorated.length)return decorated;
 const ids=[...new Set(decorated.map(row=>row.account_id).filter((id):id is string=>!!id))];
 if(!ids.length)return decorated;
 const current:CurrentChatSenderName[]=[];
 try{
  const client=requireClient(),viewer=(await client.auth.getSession()).data.session?.user.id??'';
  const {known,missing,revision}=chatNameCache.lookup(viewer,ids);
  for(const [account_id,sender_name] of known)if(sender_name)current.push({account_id,sender_name});
  for(let i=0;i<missing.length;i+=100){
   const batch=missing.slice(i,i+100);
   const {data,error}=await client.rpc('chat_sender_names_v1',{p_account_ids:batch});
   if(error)throw error;
   const rows=(data??[]) as CurrentChatSenderName[];
   current.push(...rows);
   const answers=new Map<string,string|null>(batch.map(id=>[id,null]));
   for(const row of rows)if(row.account_id&&typeof row.sender_name==='string')answers.set(row.account_id,row.sender_name);
   chatNameCache.store(viewer,revision,answers);
  }
 }catch{/* Name projection must never hide messages already authorized by chat RLS. */}
 return projectChatSenderNames(decorated,current);
}
export async function worldMessages(channelId:string){const client=requireClient();const {data,error}=await client.from('chat_messages').select('id,account_id,sender_name,body,created_at').eq('channel_type','world').eq('channel_id',channelId).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(CHAT_RECENT_MESSAGE_LIMIT);if(error)throw error;return withChatIdentities(((data??[]) as WorldMessage[]).reverse());}
export function worldChatCommandKey(){return `world-chat-${Date.now()}-${Math.random().toString(36).slice(2,14)}`;}
export async function postWorldMessage(channelId:string,body:string,senderName:string,idempotencyKey:string){const client=requireClient();const clean=body.trim();if(!clean)throw new Error('Write a message first.');const {data,error}=await client.rpc('send_world_chat_v2',{p_channel_id:channelId,p_body:clean,p_sender_name:senderName.slice(0,20)||'Adventurer',p_idempotency_key:idempotencyKey});if(error)throw error;return data as string;}
const guildFields='id,name,tag,tag_color_id,level,member_cap,minimum_level,join_policy,banner_id,profile_frame_id,name_color_id,nameplate_id,motto';
/** All list capacity is supplied by the same server projection used by recruitment. */
export async function browseGuilds(){return searchOnlineGuilds('','all',25);}
/** Search the actual directory, not just the top 25 cached guilds. */
export async function searchOnlineGuilds(search='',filter:'recruiting'|'open'|'apply'|'all'='recruiting',limit=50){
 const client=requireClient();
 // A new member-count projection keeps private Guild rosters undisclosed.
 // Older deployments still use the original directory query.

 const clean=search.trim().replace(/[^a-zA-Z0-9 '\-]/g,'').slice(0,40);
 const directory=await client.rpc('guild_directory_v1',{p_search:clean,p_filter:filter,p_limit:limit});
 if(!directory.error)return (directory.data??[]) as unknown as OnlineGuild[];
 if(!['PGRST202','42883'].includes(directory.error.code??''))throw directory.error;
 const build=(fields:string)=>{
  let query=client.from('guilds').select(fields);
  if(filter==='recruiting')query=query.in('join_policy',['open','apply']);
  else if(filter!=='all')query=query.eq('join_policy',filter);
  if(clean)query=query.or(`name.ilike.%${clean}%,tag.ilike.%${clean}%`);
  return query.order('level',{ascending:false}).limit(limit);
 };
 let result=await build(guildFields+',background_id');
 if(result.error&&['42703','PGRST204'].includes(result.error.code)&&result.error.message.includes('background_id'))result=await build(guildFields);
 if(result.error)throw result.error;
 return (result.data??[]) as unknown as OnlineGuild[];
}

/** Only the signed-in player's own pending requests; never a public applicant roster. */
export async function pendingGuildApplications(){
 const client=requireClient();
 const {data:{session},error:sessionError}=await client.auth.getSession();
 if(sessionError)throw sessionError;
 if(!session?.user)throw new Error('Sign in before viewing applications.');
 const {data,error}=await client.from('guild_applications').select('guild_id,created_at').eq('account_id',session.user.id).eq('status','pending').order('created_at',{ascending:false}).limit(20);
 if(error)throw error;
 return (data??[]) as {guild_id:string;created_at:string}[];
}

/** RLS intentionally limits this to the authenticated player's own guild. */
export async function ownGuildMemberCount(guildId:string){
 const {count,error}=await requireClient().from('guild_members').select('account_id',{count:'exact',head:true}).eq('guild_id',guildId);
 if(error)throw error;
 return count??0;
}

export async function highestGuildCharacterLevel():Promise<number>{
 const client=requireClient();
 const {data:{session},error:sessionError}=await client.auth.getSession();
 if(sessionError)throw sessionError;
 if(!session)throw new Error('Sign in to access Guilds.');
 // The Guild membership RPC uses the highest character level on this account, not the active character.
 const {data,error}=await client.from('characters').select('level').eq('account_id',session.user.id).order('level',{ascending:false}).limit(1);
 if(error)throw error;
 return Math.max(0,Math.floor(Number(data?.[0]?.level)||0));
}
export async function requestGuildMembership(guildId:string){const client=requireClient();const {data,error}=await client.rpc('request_guild_membership',{p_guild_id:guildId});if(error)throw error;return data as 'joined'|'applied';}
export async function guildTagAvailability(tag:string){const client=requireClient();const {data,error}=await client.rpc('guild_tag_availability',{p_tag:tag});if(error)throw error;const row=data?.[0];return {input:tag,normalizedTag:row?.normalized_tag??undefined,valid:row?.reason!=='invalid_format',available:row?.available===true,reason:row?.reason??undefined} as GuildTagAvailability;}
export async function createOnlineGuild(name:string,tag:string,joinPolicy:'open'|'apply'|'invite',minimumLevel:number){const client=requireClient(),normalizedName=normalizeGuildName(name),nameError=guildNameError(normalizedName);if(nameError)throw new Error(nameError);const {data,error}=await client.rpc('create_guild',{p_name:normalizedName,p_tag:tag.trim(),p_join_policy:joinPolicy,p_minimum_level:minimumLevel});if(error)throw error;return data as string;}
export async function updateOnlineGuildTag(tag:string){const client=requireClient();const {data,error}=await client.rpc('update_guild_tag',{p_tag:tag});if(error)throw error;return data?.[0] as {guild_id:string;tag:string;previous_tag:string|null}|undefined;}
export async function updateOnlineGuildTagColor(tagColorId:GuildTagColorId){const client=requireClient();const {data,error}=await client.rpc('update_guild_tag_color',{p_tag_color_id:tagColorId});if(error)throw error;return data?.[0] as {guild_id:string;tag_color_id:GuildTagColorId}|undefined;}
/** One member-authorized roster snapshot with latest verified activity; old servers retain the legacy roster. */
export async function guildRoster(guildId:string){
 const client=requireClient();
 let result=await client.rpc('guild_roster_with_activity_v1',{p_guild_id:guildId});
 if(result.error&&['PGRST202','42883'].includes(result.error.code??'')){
  result=await client.rpc('guild_roster',{p_guild_id:guildId});
 }
 if(result.error)throw result.error;
 return withGuildIdentities((result.data??[]) as GuildMember[]);
}
/**
 * Roster of a guild the player has NOT joined, for the recruitment details page.
 * guild_roster is readable by any authenticated account and returns names and
 * roles only. Last-active stays on the member-authorized roster above.
 */
export async function guildPublicRoster(guildId:string){
 const client=requireClient();
 const {data,error}=await client.rpc('guild_roster',{p_guild_id:guildId});
 if(error)throw error;
 return withGuildIdentities((data??[]) as GuildMember[]).catch(()=>(data??[]) as GuildMember[]);
}
/** Header attention needs a count, not the applicant roster or account IDs. */
export async function pendingGuildApplicationCount(guildId:string):Promise<number>{
 const {count,error}=await requireClient().from('guild_applications').select('id',{count:'exact',head:true}).eq('guild_id',guildId).eq('status','pending');
 if(error)throw error;
 if(typeof count!=='number'||!Number.isSafeInteger(count)||count<0)throw new Error('Invalid guild application count.');
 return count;
}
export async function guildApplications(guildId:string){const client=requireClient();const {data,error}=await client.from('guild_applications').select('id,account_id,created_at,status').eq('guild_id',guildId).eq('status','pending').order('created_at');if(error)throw error;return (data??[]) as GuildApplication[];}
export async function reviewGuildApplication(applicationId:string,accept:boolean){const client=requireClient();const {data,error}=await client.rpc('review_guild_application',{p_application_id:applicationId,p_accept:accept});if(error)throw error;return data as 'accepted'|'declined';}
type OwnGuildMembership={guild_id:string;role:'leader'|'officer'|'member';account_id:string};
let guildMembershipPending:{accountId:string;token:string;promise:Promise<OwnGuildMembership|null>}|undefined;
/** Only passive, overlapping reads share work. No completed membership/role cache.
 * Explicit refreshes and permission-sensitive callers keep the fresh-read default. */
export async function myGuild(sharePending=false):Promise<OwnGuildMembership|null>{
 const client=requireClient();
 const {data:{session},error:userError}=await client.auth.getSession();
 if(userError)throw userError;
 const user=session?.user;
 if(!user){guildMembershipPending=undefined;throw new Error('Sign in before viewing a guild.');}
 const token=session?.access_token;
 const read=async()=>{
  const query=client.from('guild_members').select('guild_id,role').eq('account_id',user.id);
  // Pin the request to the session that supplied the account identity.
  if(token)query.setHeader('Authorization','Bearer '+token);
  const {data,error}=await query.maybeSingle();
  if(error)throw error;
  return data?{...(data as {guild_id:string;role:'leader'|'officer'|'member'}),account_id:user.id}:null;
 };
 if(!sharePending||!token){guildMembershipPending=undefined;return read();}
 if(guildMembershipPending?.accountId===user.id&&guildMembershipPending.token===token)return guildMembershipPending.promise;
 const promise=read().finally(()=>{if(guildMembershipPending?.promise===promise)guildMembershipPending=undefined;});
 guildMembershipPending={accountId:user.id,token,promise};
 return promise;
}
export async function guildDetails(guildId:string):Promise<OnlineGuild>{
 const client=requireClient();
 const {data,error}=await client.rpc('guild_details_v2',{p_guild_id:guildId});
 if(error)throw error;
 if(!data||data.id!==guildId)throw new Error('Guild details unavailable.');
 return data as unknown as OnlineGuild;
}
/** Read-only header projection for the verified own guild. Existing public
 * guild-browse RLS permits this narrow column read; no write or RPC migration.
 * An unavailable or inconsistent XP read never becomes a made-up zero. */
export async function loadOwnGuildIdentity(guildId:string):Promise<{guild:OnlineGuild;xp:number|null;members:number|null}|null>{
 const client=requireClient(),mine=await myGuild(true);
 if(!mine||mine.guild_id!==guildId)return null;
 const {data:{session},error:sessionError}=await client.auth.getSession();
 if(sessionError)throw sessionError;
 if(!session||session.user.id!==mine.account_id)return null;
 const query=client.from('guilds').select('id,level,xp').eq('id',guildId);
 if(session.access_token)query.setHeader('Authorization','Bearer '+session.access_token);
 const [guild,xpRead]=await Promise.all([guildDetails(guildId),Promise.resolve(query.maybeSingle()).catch(()=>null)]);
 const count=typeof guild.member_count==='number'?guild.member_count:await ownGuildMemberCount(guildId).catch(()=>null);
 const {data:{session:current}}=await client.auth.getSession();
 if(!current||current.user.id!==mine.account_id)return null;
 const row=xpRead&&!xpRead.error?xpRead.data:null;
 const rawXp=row?.xp;
 const numeric=typeof rawXp==='number'?rawXp:typeof rawXp==='string'&&/^\d+$/.test(rawXp)?Number(rawXp):NaN;
 const xp=row?.id===guild.id&&row.level===guild.level&&Number.isSafeInteger(numeric)&&numeric>=0?numeric:null;
 return {guild,xp,members:count};
}
export async function updateGuildCustomization(input:{bannerId:GuildBannerId;profileFrameId:GuildFrameId;nameplateId:GuildNameplateId;motto:string}){const client=requireClient();const {data,error}=await client.rpc('update_guild_customization',{p_banner_id:input.bannerId,p_profile_frame_id:input.profileFrameId,p_nameplate_id:input.nameplateId,p_motto:input.motto});if(error)throw error;return (data?.[0]??null) as {guild_id:string;banner_id:GuildBannerId;profile_frame_id:GuildFrameId;nameplate_id:GuildNameplateId;motto:string}|null;}
export async function guildAppearanceEntitlements(){
 const client=requireClient();
 const [base,constructed]=await Promise.all([
  client.rpc('guild_appearance_entitlements_v4'),
  client.rpc('guild_construction_appearance_rewards_v1'),
 ]);
 if(base.error)throw base.error;
 // When the app updates before its migration, all constructed cosmetics stay
 // locked and ordinary Guild Appearance still works.
 if(constructed.error&&constructed.error.code!=='PGRST202'&&constructed.error.code!=='42883')
  throw constructed.error;
 const row=base.data?.[0];
 const eventCosmeticIds=(row?.event_cosmetic_ids??[]) as string[];
 const seasonal=eventCosmeticIds.some(isFrostfallGuildCosmetic)?await client.rpc('guild_frostfall_cosmetic_releases_v1'):null;
 const releasedEventCosmeticIds=seasonal&&!seasonal.error&&Array.isArray(seasonal.data)?seasonal.data.filter((id:unknown):id is string=>typeof id==='string'&&isFrostfallGuildCosmetic(id)):[];
 const rewardRows=(Array.isArray(constructed.data)?constructed.data:[]) as
  Array<{unlock_id:string;cosmetic_kind:string;owned:boolean;released:boolean}>;
 return {
  guildLevel:Number(row?.guild_level??1),
  bannerGalleryTier:Number(row?.banner_gallery_tier??0),
  pveAchievementIds:(row?.pve_achievement_ids??[]) as string[],
  eventCosmeticIds,releasedEventCosmeticIds,
  revealedEventColorIds:(row?.revealed_event_color_ids??[]) as string[],
  constructionUnlockIds:rewardRows.filter(reward=>reward.owned).map(reward=>reward.unlock_id),
  constructionReleasedIds:rewardRows.filter(reward=>reward.released).map(reward=>reward.unlock_id),
 } satisfies GuildAppearanceEntitlements;
}
export async function updateGuildAppearance(input:{backgroundId:GuildBackgroundId;bannerId:GuildBannerId;borderId:GuildFrameId;nameColorId:GuildNameColorId;tagColorId:GuildTagColorId;nameplateId:GuildNameplateId;motto:string}){const client=requireClient();const usesConstruction=input.bannerId==='guild_banner_stormwatch'||input.borderId==='guild_frame_verdant';
 const usesFrostfall=[input.backgroundId,input.bannerId,input.borderId,input.nameColorId].some(isFrostfallGuildCosmetic);
 let {data,error}=await client.rpc(usesFrostfall?'update_guild_appearance_with_frostfall_v1':usesConstruction?'update_guild_appearance_with_construction_v1':'update_guild_appearance_with_background_v3',{p_background_id:input.backgroundId,p_banner_id:input.bannerId,p_border_id:input.borderId,p_name_color_id:input.nameColorId,p_tag_color_id:input.tagColorId,p_nameplate_id:input.nameplateId,p_motto:input.motto});if(error)throw error;if(!data?.[0])throw new Error('Guild appearance update was not confirmed.');return data[0] as {background_id?:GuildBackgroundId;guild_id:string;banner_id:GuildBannerId;border_id:GuildFrameId;name_color_id:GuildNameColorId;tag_color_id:GuildTagColorId;nameplate_id:GuildNameplateId;motto:string;revision:number}|undefined;}
export type GuildWeeklyState={guild_id:string;project_progress:number;project_goal:number;boss_hp:number;boss_max_hp:number};
export async function guildWeeklyState(){const client=requireClient();const {data,error}=await client.rpc('guild_weekly_state');if(error)throw error;return (data?.[0]??null) as GuildWeeklyState|null;}
export async function guildContribute(kind:'project'|'boss',amount:number){const client=requireClient();const {data,error}=await client.rpc('guild_contribute',{p_kind:kind,p_amount:amount});if(error)throw error;return (data?.[0]??null) as {project_progress:number;boss_hp:number}|null;}
export async function searchPlayers(query:string){const client=requireClient();const clean=query.trim();if(clean.length<2)throw new Error('Enter at least two characters.');const {data,error}=await client.rpc('social_player_search',{p_query:clean,p_limit:20});if(error)throw error;return withGuildIdentities((data??[]) as FriendSearchResult[]);}
export async function friends(){const client=requireClient();const {data,error}=await client.rpc('friend_list');if(error)throw error;return withGuildIdentities((data??[]) as FriendEntry[]);}
export async function friendRequests(){const client=requireClient();const {data,error}=await client.rpc('friend_request_list');if(error)throw error;return withGuildIdentities((data??[]) as FriendRequest[]);}
/** Badge polling only needs a count, not public profile or guild identity enrichment. */
export async function incomingFriendRequestCount():Promise<number>{const client=requireClient();const {data,error}=await client.rpc('friend_request_list');if(error)throw error;return ((data??[]) as FriendRequest[]).filter(request=>request.direction==='incoming').length;}
/** Load social lists once, then resolve public cosmetics in one bounded batch.
 * Membership and block decisions still come from the existing server RPCs.
 * Blocked players are not included in the public cosmetic lookup.
 */
export async function friendsOverview():Promise<{friends:FriendEntry[];requests:FriendRequest[];blocked:BlockedPlayer[]}>{
 const client=requireClient();
 const [friendsResult,requestsResult,blockedResult]=await Promise.all([
  client.rpc('friend_list'),client.rpc('friend_request_list'),client.rpc('blocked_player_list'),
 ]);
 if(friendsResult.error)throw friendsResult.error;
 if(requestsResult.error)throw requestsResult.error;
 if(blockedResult.error)throw blockedResult.error;
 const friendRows=(friendsResult.data??[]) as FriendEntry[];
 const requestRows=(requestsResult.data??[]) as FriendRequest[];
 const blockedRows=(blockedResult.data??[]) as BlockedPlayer[];
 const identities=await guildIdentities(socialListIdentityIds(friendRows,requestRows));
 return {
  friends:withSocialListIdentities(friendRows,identities),
  requests:withSocialListIdentities(requestRows,identities),
  blocked:blockedRows,
 };
}
export async function friendRelationshipState(accountId:string):Promise<{relationship:FriendRelationship;requestId?:string}>{
 const client=requireClient();
 const [{data:friendData,error:friendError},{data:requestData,error:requestError}]=await Promise.all([
  client.rpc('friend_list'),
  client.rpc('friend_request_list'),
 ]);
 if(friendError)throw friendError;if(requestError)throw requestError;
 const friend=((friendData??[]) as FriendEntry[]).find(row=>row.account_id===accountId);
 if(friend)return {relationship:'friend'};
 const request=((requestData??[]) as FriendRequest[]).find(row=>row.account_id===accountId);
 if(request)return {relationship:request.direction==='incoming'?'incoming_pending':'outgoing_pending',requestId:request.request_id};
 return {relationship:'none'};
}
export async function sendFriendRequest(accountId:string){const client=requireClient();const {data,error}=await client.rpc('send_friend_request',{p_target_account_id:accountId});if(error)throw error;return data as 'sent'|'already_friends'|'already_pending'|'incoming_request_exists';}
export async function respondFriendRequest(requestId:string,accept:boolean){const client=requireClient();const {data,error}=await client.rpc('respond_friend_request',{p_request_id:requestId,p_accept:accept});if(error)throw error;return data as 'accepted'|'declined';}
export async function cancelFriendRequest(requestId:string){const client=requireClient();const {error}=await client.rpc('cancel_friend_request',{p_request_id:requestId});if(error)throw error;}
export async function removeFriend(accountId:string){const client=requireClient();const {error}=await client.rpc('remove_friend',{p_target_account_id:accountId});if(error)throw error;}
export async function setPlayerBlocked(accountId:string,blocked:boolean){const client=requireClient();const {error}=await client.rpc('set_player_block',{p_target_account_id:accountId,p_blocked:blocked});if(error)throw error;chatNameCache.clear();}
export async function blockedPlayers(){const client=requireClient();const {data,error}=await client.rpc('blocked_player_list');if(error)throw error;return withGuildIdentities((data??[]) as BlockedPlayer[]);}

export async function socialInvitations(){const client=requireClient();const {data,error}=await client.rpc('social_invitation_state_v1');if(error)throw error;return data as SocialInvitationState;}
export async function socialInviteCapabilities(accountId:string){const client=requireClient();const {data,error}=await client.rpc('social_invite_capabilities_v1',{p_target_account_id:accountId});if(error)throw error;return data as SocialInviteCapabilities;}
export async function sendPartyInvitation(accountId:string){const client=requireClient();const {data,error}=await client.rpc('send_party_invitation_v1',{p_target_account_id:accountId});if(error)throw error;return data as {id:string;status:'sent'|'already_pending';expiresAt:string};}
export async function respondPartyInvitation(invitationId:string,accept:boolean,characterId?:string|null){const client=requireClient();const {data,error}=await client.rpc('respond_party_invitation_v1',{p_invitation_id:invitationId,p_accept:accept,p_character_id:characterId??null});if(error)throw error;return data as 'accepted'|'declined';}
export async function sendGuildInvitation(accountId:string){const client=requireClient();const {data,error}=await client.rpc('send_guild_invitation_v1',{p_target_account_id:accountId});if(error)throw error;return data as {id:string;status:'sent'|'already_pending';expiresAt:string};}
export async function respondGuildInvitation(invitationId:string,accept:boolean){const client=requireClient();const {data,error}=await client.rpc('respond_guild_invitation_v1',{p_invitation_id:invitationId,p_accept:accept});if(error)throw error;return data as 'accepted'|'declined';}
export async function socialOutgoingInvitations(){const client=requireClient();const {data,error}=await client.rpc('social_outgoing_invitation_state_v1');if(error)throw error;return data as SocialOutgoingInvitationState;}
export async function cancelGuildInvitation(invitationId:string){const client=requireClient();const {data,error}=await client.rpc('cancel_guild_invitation_v1',{p_invitation_id:invitationId});if(error)throw error;return data as 'cancelled';}
export async function updateGuildMemberRole(accountId:string,role:'officer'|'member'){const client=requireClient();const {data,error}=await client.rpc('update_guild_member_role_v1',{p_target_account_id:accountId,p_role:role});if(error)throw error;return data as 'officer'|'member';}
export async function removeGuildMember(accountId:string){const client=requireClient();const {data,error}=await client.rpc('remove_guild_member_v1',{p_target_account_id:accountId});if(error)throw error;return data as 'removed';}
export function guildChatCommandKey(){return `guild-chat-${Date.now()}-${Math.random().toString(36).slice(2,14)}`;}
export async function guildChatState(limit=GUILD_CHAT_RECENT_MESSAGE_LIMIT){const client=requireClient();const {data,error}=await client.rpc('guild_chat_state_v1',{p_limit:limit});if(error)throw error;const state=data as GuildChatState;if(!state?.messages?.length)return state;return {...state,messages:await withChatIdentities(state.messages)};}
export async function sendGuildChat(body:string,idempotencyKey:string){const client=requireClient();const {data,error}=await client.rpc('send_guild_chat_v1',{p_body:body,p_idempotency_key:idempotencyKey});if(error)throw error;return data as string;}
export async function socialChatAttention(){const client=requireClient();const {data,error}=await client.rpc('social_chat_attention_state_v1');if(error)throw error;return data as SocialChatAttentionState;}
/** Guild part of the badge snapshot. A null count means that part could not be read. */
export type SocialNotificationGuild={accountId:string;guildId:string|null;role:string|null;projectRewards:number|null;applications:number|null};
export type SocialNotificationSnapshot={incoming:number|undefined;invites:SocialInvitationState|null;chat:SocialChatAttentionState|null;
 /** Whether the Party Event needs the player. Undefined when this read did not say (keep what you had);
  * null when the server does not send the flag at all (an older server). */
 partyEvent?:boolean|null;partyEventReleased?:boolean;
 /** Absent on servers without the v2 snapshot; null when membership could not be read. */
 guild?:SocialNotificationGuild|null};
const badgeCount=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;
function notificationGuild(value:unknown):SocialNotificationGuild|null{
 const row=value as Partial<SocialNotificationGuild>|null|undefined;
 if(!row||typeof row!=='object'||typeof row.accountId!=='string'||(row.guildId!==null&&typeof row.guildId!=='string'))return null;
 return {accountId:row.accountId,guildId:row.guildId,role:typeof row.role==='string'?row.role:null,projectRewards:badgeCount(row.projectRewards),applications:badgeCount(row.applications)};
}
const SNAPSHOT_V2_RETRY_MS=30*60_000;
let snapshotV2MissingUntil=0;
/** Shell badge polling uses a single authenticated snapshot. Individual
 * null sections mean unavailable, not zero. Older backends fall back only when
 * PostgREST explicitly reports the new RPC is missing, never on a timeout. */
export async function socialNotificationSnapshot(stillCurrent:()=>boolean):Promise<SocialNotificationSnapshot>{
 const unavailable:SocialNotificationSnapshot={incoming:undefined,invites:null,chat:null,guild:null};
 if(!stillCurrent())return unavailable;
 const client=requireClient();
 const useV2=Date.now()>=snapshotV2MissingUntil;
 let {data,error}=useV2?await client.rpc('social_notification_snapshot_v2'):await client.rpc('social_notification_snapshot_v1');
 if(!stillCurrent())return unavailable;
 let hasGuild=useV2;
 if(useV2&&error?.code==='PGRST202'){
  snapshotV2MissingUntil=Date.now()+SNAPSHOT_V2_RETRY_MS;hasGuild=false;
  ({data,error}=await client.rpc('social_notification_snapshot_v1'));
  if(!stillCurrent())return unavailable;
 }
 if(error){
  if(error.code!=='PGRST202')return unavailable;
  const [incoming,invites,chat]=await Promise.all([
   incomingFriendRequestCount().catch(()=>undefined),
   socialInvitations().catch(()=>null),
   socialChatAttention().catch(()=>null),
  ]);
  return stillCurrent()?{incoming,invites,chat,partyEvent:null}:unavailable;
 }
 const row=data as {guild?:unknown;incoming?:unknown;invites?:SocialInvitationState|null;chat?:SocialChatAttentionState|null;partyEvent?:{attention?:unknown;released?:unknown}|null}|null;
 return {
  partyEventReleased:typeof row?.partyEvent?.released==='boolean'?row.partyEvent.released:undefined,
  partyEvent:!row||!('partyEvent' in row)?null:typeof row.partyEvent?.attention==='boolean'?row.partyEvent.attention:undefined,
  incoming:typeof row?.incoming==='number'&&Number.isSafeInteger(row.incoming)&&row.incoming>=0?row.incoming:undefined,
  invites:row?.invites&&Array.isArray(row.invites.guild)&&Array.isArray(row.invites.party)?row.invites:null,
  chat:row?.chat&&typeof row.chat==='object'&&row.chat.guild&&row.chat.party?row.chat:null,
  ...(hasGuild?{guild:notificationGuild(row?.guild)}:{}),
 };
}
export async function markSocialChatRead(channelType:'guild'|'party',channelId:string,messageId:string){const client=requireClient();const {data,error}=await client.rpc('mark_social_chat_read_v2',{p_channel_type:channelType,p_channel_id:channelId,p_message_id:messageId});if(error)throw error;return data as {channelType:'guild'|'party';channelId:string;readAt:string;readMessageId:string};}

export async function guildNoticeBoardState():Promise<GuildNoticeBoardState|null>{const client=requireClient();const {data,error}=await client.rpc('guild_notice_board_state_v1');if(error)throw error;const row=(data?.[0]??null) as {guild_id:string;body:string;updated_at?:string|null;updated_by_account_id?:string|null;can_edit:boolean}|null;return row?{guildId:row.guild_id,body:row.body??'',updatedAt:row.updated_at??null,updatedByAccountId:row.updated_by_account_id??null,canEdit:row.can_edit===true}:null;}
export async function updateGuildNoticeBoard(body:string):Promise<GuildNoticeBoardState>{const client=requireClient();const clean=body.trim();if(clean.length>280)throw new Error('Guild notices can be at most 280 characters.');const {data,error}=await client.rpc('update_guild_notice_board_v1',{p_body:clean});if(error)throw error;const row=data?.[0] as {guild_id:string;body:string;updated_at?:string|null;updated_by_account_id?:string|null;can_edit:boolean}|undefined;if(!row)throw new Error('Guild notice update was not confirmed.');return{guildId:row.guild_id,body:row.body??'',updatedAt:row.updated_at??null,updatedByAccountId:row.updated_by_account_id??null,canEdit:row.can_edit===true};}

export async function guildLeadershipStatus(){const client=requireClient();const {data,error}=await client.rpc('guild_leadership_status_v1');if(error)throw error;return data as GuildLeadershipStatus|null;}
export async function transferGuildLeadership(accountId:string){const client=requireClient();const {data,error}=await client.rpc('transfer_guild_leadership_v1',{p_target_account_id:accountId});if(error)throw error;return data as 'transferred';}
export async function leaveGuild(){const client=requireClient();const {data,error}=await client.rpc('leave_guild_v1');if(error)throw error;return data as 'left';}
export async function disbandGuild(){const client=requireClient();const {data,error}=await client.rpc('disband_guild_v1');if(error)throw error;return data as 'disbanded';}
export async function reportSocialPlayer(accountId:string,reason:SocialReportReason,messageId?:string){const client=requireClient();const {data,error}=await client.rpc('report_social_player_v1',{p_target_account_id:accountId,p_reason:reason,p_message_id:messageId??null});if(error)throw error;return data as 'submitted'|'already_reported';}


export async function updateOnlinePlayerNameStyle(style:PlayerNameStylePreference,accountId:string){
 const client=requireClient();
 return writePlayerNameStyleForAccount(accountId,style,{
  session:async()=>{const {data:{session},error}=await client.auth.getSession();if(error)throw error;return session?{accountId:session.user.id,accessToken:session.access_token}:null;},
  write:async(preference,accessToken)=>{
   const {data,error}=await client.rpc('update_player_name_style_v1',{p_mode:preference.mode,p_solid_color:preference.solidColor??null,p_gradient_colors:preference.gradientColors??[],p_animation:preference.animation??'none'}).setHeader('Authorization',`Bearer ${accessToken}`);
   if(error)throw error;return data as PlayerNameStylePreference;
  },
 });
}
export async function guildPveAttemptTimeline(encounterId:string){
 const {data,error}=await requireClient().rpc('guild_pve_attempt_timeline_v1',{p_encounter:encounterId});
 if(error)throw error;
 return (data??null) as import('../core/guild-pve-attempt-timeline').GuildPveAttemptTimeline|null;
}
export async function guildPveBoard(){const {data,error}=await requireClient().rpc('guild_pve_board_v1');if(error)throw error;return parseGuildPveBoard(data);}
export async function guildPveTreasury(){const {data,error}=await requireClient().rpc('guild_pve_treasury_summary_v1');if(error)throw error;return parseGuildPveTreasury(data);}
export async function claimGuildPve(encounterId:string,milestone:number){const {data,error}=await requireClient().rpc('claim_guild_pve_v1',{p_encounter:encounterId,p_milestone:milestone});if(error)throw error;return data as {alreadyClaimed:boolean;gold?:number;guildTokens?:number};}
export function guildPveAttemptKey(){return `guild-boss-${Date.now()}-${Math.random().toString(36).slice(2,14)}`;}
/** Starts a Guild boss raid. Only while the gear rule is on (the screen has shown a gear factor) is the gameplay server
 * asked first. If that route is missing or unwell the raid starts the ordinary way, under the same key. */
export async function attemptGuildPve(encounterId:string,idempotencyKey:string):Promise<GuildBossAttemptReceipt>{
 const outcome:GuildBossAttemptOutcome=guildBossGearCounts()?await attemptGuildBossWithGear(encounterId,idempotencyKey):{kind:'fallback'};
 if(outcome.kind==='receipt')return outcome.receipt;
 if(outcome.kind==='rule')throw Object.assign(new Error(outcome.code),{code:'P0001'});
 const {data,error}=await requireClient().rpc('attempt_guild_pve_v3',{p_encounter:encounterId,p_request_id:idempotencyKey});if(error)throw error;return data as GuildBossAttemptReceipt;
}
async function attemptGuildBossWithGear(encounterId:string,requestKey:string):Promise<GuildBossAttemptOutcome>{
 try{
  if(!supabase||!supabasePublicEndpoint||!supabasePublicKey)return {kind:'fallback'};
  const {data:{session}}=await supabase.auth.getSession();
  if(!session)return {kind:'fallback'};
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await versionedFetch(`${supabasePublicEndpoint}/functions/v1/gameplay?view=guild-boss&action=attempt`,{method:'POST',signal:controller.signal,
    headers:{...edgeFunctionRegionHeaders,Authorization:`Bearer ${session.access_token}`,apikey:supabasePublicKey,'Content-Type':'application/json'},
    body:JSON.stringify({encounterId,requestKey})});
   return readGuildBossAttemptResponse(response.status,await response.json().catch(()=>null));
  }finally{clearTimeout(timeout);}
 }catch{return {kind:'fallback'};}
}
