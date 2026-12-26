import type {QuickNavDestination} from './quick-navigation';
export type PrimaryNavigationId='home'|'character'|'skills'|'world'|'inventory'|'account';
export type NotificationKind='friend_request'|'party_invite'|'guild_invite'|'guild_application'|'chat_unread'|'weekly_order_complete'|'story_reward_ready'|'class_challenge_reward_ready'|'quest_milestone_reward_ready'|'inventory_overflow'|'reward_ready'|'collection_unlock'|'profile_customization'|'event_reward_ready'|'account_action'|'companion_attention'|'equipment_craft_ready'|'scouting_report_ready'|'party_contract_reward_ready'|'party_event_attention'|'guild_project_reward_ready'|'character_slot_ready';
export interface NavigationNotification{key:string;kind:NotificationKind;count?:number;unread?:boolean}
export interface NavigationBadge{count:number;dot:boolean;display?:string}
export type NavigationBadgeMap=Record<PrimaryNavigationId,NavigationBadge>;
export interface NotificationDestination{primary:PrimaryNavigationId;subroute:string;mode:'count'|'dot'}

export const NOTIFICATION_DESTINATIONS:Record<NotificationKind,NotificationDestination>={
 friend_request:{primary:'account',subroute:'social.friends.requests',mode:'count'},
 party_invite:{primary:'account',subroute:'social.party.invites',mode:'count'},
 party_contract_reward_ready:{primary:'account',subroute:'social.party.contracts',mode:'count'},
 // Today's path fork without the player's vote, or an event reward to collect.
 party_event_attention:{primary:'account',subroute:'social.party.event',mode:'dot'},
 guild_project_reward_ready:{primary:'account',subroute:'social.guild.projects',mode:'count'},
 guild_invite:{primary:'account',subroute:'social.guild.invites',mode:'count'},
 guild_application:{primary:'account',subroute:'social.guild.applications',mode:'count'},
 chat_unread:{primary:'account',subroute:'social.chat',mode:'count'},
 weekly_order_complete:{primary:'world',subroute:'world.weekly-orders',mode:'dot'},
 story_reward_ready:{primary:'account',subroute:'account.journal.chronicle',mode:'dot'},
 class_challenge_reward_ready:{primary:'account',subroute:'account.quests.challenges',mode:'dot'},
 quest_milestone_reward_ready:{primary:'account',subroute:'account.quests.milestones',mode:'dot'},
 inventory_overflow:{primary:'inventory',subroute:'inventory.overflow',mode:'dot'},
 reward_ready:{primary:'character',subroute:'character.rewards',mode:'dot'},
 collection_unlock:{primary:'account',subroute:'collections',mode:'dot'},
 profile_customization:{primary:'account',subroute:'account.new-unlocks',mode:'dot'},
 event_reward_ready:{primary:'account',subroute:'events.rewards',mode:'count'},
 account_action:{primary:'account',subroute:'account',mode:'dot'},
 character_slot_ready:{primary:'account',subroute:'account.characters',mode:'dot'},
 companion_attention:{primary:'account',subroute:'companions',mode:'dot'},
 scouting_report_ready:{primary:'skills',subroute:'skills.exploration',mode:'count'},
 equipment_craft_ready:{primary:'home',subroute:'home.forge',mode:'count'},
};

const empty=():NavigationBadge=>({count:0,dot:false});
export function badgeDisplay(count:number){return count>99?'99+':count>0?String(count):undefined}

export function buildNavigationBadges(rows:NavigationNotification[]):NavigationBadgeMap{
 const out:NavigationBadgeMap={home:empty(),character:empty(),skills:empty(),world:empty(),inventory:empty(),account:empty()},seen=new Set<string>();
 for(const row of rows){
  if(!row.unread||row.kind==='event_reward_ready'||seen.has(row.key))continue;
  seen.add(row.key);
  const destination=NOTIFICATION_DESTINATIONS[row.kind],badge=out[destination.primary];
  if(destination.mode==='count')badge.count+=Math.max(1,Math.floor(row.count??1));else badge.dot=true;
 }
 for(const badge of Object.values(out)){badge.display=badgeDisplay(badge.count);if(badge.count>0)badge.dot=true}
 return out;
}

export function destinationForNotification(kind:NotificationKind){return NOTIFICATION_DESTINATIONS[kind]}
export type SubrouteBadgeMap=Record<string,NavigationBadge>;

export function buildSubrouteBadges(rows:NavigationNotification[]):SubrouteBadgeMap{
 const out:SubrouteBadgeMap={},seen=new Set<string>();
 for(const row of rows){
  if(!row.unread||row.kind==='event_reward_ready'||seen.has(row.key))continue;
  seen.add(row.key);
  const destination=NOTIFICATION_DESTINATIONS[row.kind],badge=out[destination.subroute]??{count:0,dot:false};
  if(destination.mode==='count')badge.count+=Math.max(1,Math.floor(row.count??1));else badge.dot=true;
  badge.display=badgeDisplay(badge.count);if(badge.count>0)badge.dot=true;out[destination.subroute]=badge;
 }
 return out;
}

export function mergeRouteBadges(map:SubrouteBadgeMap,routes:string[]):NavigationBadge{
 let count=0,dot=false;
 for(const route of routes){const badge=map[route];if(!badge)continue;count+=badge.count;dot=dot||badge.dot}
 return {count,dot:dot||count>0,display:badgeDisplay(count)};
}


export const QUICK_NOTIFICATION_DESTINATIONS:Record<NotificationKind,QuickNavDestination>={
 friend_request:'Friends',
 party_invite:'Party',
 party_contract_reward_ready:'Party',
 party_event_attention:'Party',
 guild_project_reward_ready:'Guild',
 guild_invite:'Guild',
 guild_application:'Guild',
 chat_unread:'Party',
 weekly_order_complete:'Quests',
 story_reward_ready:'AdventurersJournal',
 class_challenge_reward_ready:'Quests',
 quest_milestone_reward_ready:'Quests',
 inventory_overflow:'Inventory',
 reward_ready:'Home',
 collection_unlock:'Account',
 profile_customization:'Account',
 event_reward_ready:'Events',
 account_action:'Account',
 character_slot_ready:'Activity',
 companion_attention:'Companions',
 scouting_report_ready:'Skills',
 equipment_craft_ready:'Forge',
};

export type QuickNavigationBadgeMap=Partial<Record<QuickNavDestination,NavigationBadge>>;

export function buildQuickNavigationBadges(rows:NavigationNotification[]):QuickNavigationBadgeMap{
 const out:QuickNavigationBadgeMap={},seen=new Set<string>();
 for(const row of rows){
  if(!row.unread||row.kind==='event_reward_ready'||seen.has(row.key))continue;
  seen.add(row.key);
  const destination=QUICK_NOTIFICATION_DESTINATIONS[row.kind],badge=out[destination]??{count:0,dot:false};
  const primaryMode=NOTIFICATION_DESTINATIONS[row.kind].mode;
  if(primaryMode==='count')badge.count+=Math.max(1,Math.floor(row.count??1));else badge.dot=true;
  badge.display=badgeDisplay(badge.count);if(badge.count>0)badge.dot=true;out[destination]=badge;
 }
 return out;
}

/** Local-only claim indicators. Always derived from actually completed state,
 * not dismissed/seen flags: a badge clears when its claim is fulfilled.
 * Event rewards remain claimable in the Event Hub without navigation alerts.
 * There are no extra timers, network reads, popups, or new destinations.
 */
export function actionableClaimNotifications(input:{
 storyRewards:number;challengeRewards?:number;milestoneRewards?:number;overflowStacks:number;
}):NavigationNotification[]{
 const count=(n:number)=>Number.isFinite(n)?Math.max(0,Math.floor(n)):0;
 const story=count(input.storyRewards),challenges=count(input.challengeRewards??0),milestones=count(input.milestoneRewards??0),overflow=count(input.overflowStacks);
 return [
  {key:'story-rewards-claimable',kind:'story_reward_ready',count:story,unread:story>0},
  {key:'class-challenges-claimable',kind:'class_challenge_reward_ready',count:challenges,unread:challenges>0},
  {key:'quest-milestones-claimable',kind:'quest_milestone_reward_ready',count:milestones,unread:milestones>0},
  {key:'overflow-items-waiting',kind:'inventory_overflow',unread:overflow>0},
 ];
}
