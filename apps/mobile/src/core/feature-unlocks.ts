import type {GameState} from './types';
import type {RankingGroup} from './rankings';

export type EarlyFeatureId='dailySupplies'|'events'|'pets'|'accountBonuses'|'friends'|'companions'|'social'|'contracts'|'masteryHall'|'guild'|'party'|'rankings';
export const GUILD_UNLOCK_LEVEL=7;
/** Guild browsing and all membership actions share the same Level 7 unlock. */
export const GUILD_JOIN_LEVEL=GUILD_UNLOCK_LEVEL;
/** Account-wide persistent Party unlock; once any character is Level 10 it stays available. */
export const PARTY_UNLOCK_LEVEL=10;
/** Account-wide persistent Leaderboards unlock; once any character is Level 15 it stays available. */
export const RANKINGS_UNLOCK_LEVEL=15;
/** Independent of Parties: regular Dungeons start at Level 25. */
export const DUNGEON_UNLOCK_LEVEL=25;
export const EARLY_FEATURE_DESTINATION_ORDER=['DailySupplies','Events','AccountBonuses','Friends','Companions','Recruitment','MasteryHall','Guild','Rankings'] as const;

export const EARLY_FEATURE_UNLOCKS={
 dailySupplies:{questId:'QST_002',title:'Daily Supplies',requirement:'Complete First Blood, First Skill',description:'The daily reward track appears after the player understands basic skilling.'},
 events:{questId:'',title:'Events',requirement:'Available from the start',description:'All players can enter live events and earn their general rewards from level 1. Individual event activities may have their own requirements.'},
 pets:{questId:'QST_003',title:'Pets',requirement:'Complete A Hound\'s Trail',description:'Pets unlock after you have learned the basics of combat, gathering and early regional progression.'},
 accountBonuses:{questId:'QST_003',title:'Account Bonuses',requirement:'Complete A Hound\'s Trail',description:'Account-wide bonus summaries appear alongside the first collectible system.'},
 friends:{questId:'QST_003',title:'Friends',requirement:'Complete A Hound\'s Trail',description:'Friends unlock once the first regional combat loop has been completed.'},
 companions:{questId:'QST_005',title:'Companions',requirement:'Complete Into Ironwood',description:'The Companion Sanctuary unlocks after Into Ironwood and entering deeper Ironwood progression.'},
 social:{questId:'QST_005',title:'Social & Parties',requirement:'Complete Into Ironwood',description:'Party recruitment and cooperative social systems unlock after the core solo loop is understood.'},
 contracts:{questId:'QST_005',title:'Contract Board',requirement:'Complete Into Ironwood',description:'Weekly and cooperative contract planning unlocks with deeper regional progression.'},
 masteryHall:{questId:'QST_005',title:'Mastery Hall',requirement:'Complete Into Ironwood',description:'Long-term profession mastery records appear once the player has enough skill actions to make the system meaningful.'},
 guild:{questId:'QST_005',title:'Guilds',requirement:`Reach Level ${GUILD_UNLOCK_LEVEL}`,description:`Guilds unlock at Level ${GUILD_UNLOCK_LEVEL}, so you can find, join or create a Guild before deeper regional progression.`},
 party:{questId:'',title:'Parties',requirement:`Reach Level ${PARTY_UNLOCK_LEVEL}`,description:`Persistent parties unlock at Level ${PARTY_UNLOCK_LEVEL}, after the player has had time to learn the solo loop and pick a role.`},
 rankings:{questId:'QST_011',title:'Leaderboards',requirement:`Reach Level ${RANKINGS_UNLOCK_LEVEL}`,description:`Leaderboards unlock at Level ${RANKINGS_UNLOCK_LEVEL}, once a character has enough levels, profession progress and gold for the boards to say something. Accounts that already claimed Place Among Guilds keep the unlock.`},
} as const;

/** Convert internal gameplay permission failures into actionable player feedback. */
export function playerFacingGameplayError(message:string,commandType?:string){
 const settingCommand=['settings','settings_patch','quick_nav_destinations','chat_dock_lines','gameplay_preferences'].includes(commandType??'');
 if(message==='invalid_quick_nav_destinations')return 'Choose five different available shortcuts and try again.';
 if(message==='invalid_setting_chatEmoteTrayIds')return 'Choose five different available emotes and try again.';
 if(message==='invalid_setting_autoEatThresholdPct')return 'Choose one of the available auto-eat thresholds.';
 if(message==='invalid_setting_chatDockLines'||(settingCommand&&message==='invalid_lines'))return 'Choose one, two or three chat lines.';
 if(message==='invalid_settings_patch'||message.startsWith('invalid_setting_')||(settingCommand&&['invalid_choice','invalid_command_arguments'].includes(message)))return 'This setting is not supported. Choose an available option and try again.';
 if(settingCommand&&message==='invalid_command')return 'This setting requires a compatible game server. Please try again after the update.';
 if(settingCommand&&/already being saved|pending_action/i.test(message))return 'Another change is still being saved. Please try again.';
 if(settingCommand&&/network|fetch failed|timeout|timed out|connection/i.test(message))return 'Could not confirm the save. Check your connection and try again.';
 if(settingCommand&&['stale_state','idempotency_key_conflict','account_mismatch'].includes(message))return 'Your game state changed while saving. Refresh and try again.';
 if(settingCommand&&['invalid_session','auth_required','not_authenticated'].includes(message))return 'Your session expired. Sign in again to save settings.';
 if(settingCommand&&!['invalid_settings','invalid_gameplay_preferences','auto_travel_premium_required'].includes(message))return 'Settings save was not confirmed. Please try again.';

 return /unknown event-shop offer/i.test(message)?'This Event Shop offer is not supported by the current game server. Your currency was not spent. The gameplay server needs an update.':message==='invalid_settings'||message==='invalid_gameplay_preferences'?'These settings could not be saved. Please try again.':message==='auto_travel_premium_required'?'Auto-travel requires VIP, VIP+ or Supporter.':message==='pending_action'?'Your previous action is still waiting to be confirmed. Retry it before starting another action.':message==='events_locked'?'Events are temporarily unavailable. Please try again.':message==='contract_board_locked'?EARLY_FEATURE_UNLOCKS.contracts.requirement+' and claim its quest reward to unlock the Contract Board.':message;
}

export interface FeatureUnlockHost{character?:{level?:number}|null;quests?:readonly {questId:string;status:string}[];otherCharacters?:readonly {level?:number;quests:readonly {questId:string;status:string}[]}[];account:{guildMember?:boolean};}
export function accountQuestClaimed(state:FeatureUnlockHost,questId:string){
 if(state.quests?.some(row=>row.questId===questId&&row.status==='claimed'))return true;
 return (state.otherCharacters??[]).some(entry=>entry.quests.some(row=>row.questId===questId&&row.status==='claimed'));
}
function accountReachedLevel(state:FeatureUnlockHost,level:number){
 if((state.character?.level??0)>=level)return true;
 return (state.otherCharacters??[]).some(entry=>{
  const anyEntry=entry as any;
  const otherLevel=(typeof anyEntry.level==='number'?anyEntry.level:anyEntry.character?.level)??0;
  return otherLevel>=level;
 });
}
export function earlyFeatureUnlocked(state:FeatureUnlockHost,id:EarlyFeatureId){
 // Live Events and their general rewards are available to every character from level 1.
 // Activity-specific restrictions (e.g. expeditions and guild bosses) are enforced separately.
 if(id==='events')return true;
 const rule=EARLY_FEATURE_UNLOCKS[id];
 // Onboarding is learned once per account. New characters should not re-hide
 // Daily Supplies, social systems, Pets/Companions or Guilds after the player
 // has already reached the relevant milestone on another character.
 if(id==='guild'){
  if(state.account.guildMember)return true;
  if(accountReachedLevel(state,GUILD_UNLOCK_LEVEL))return true;
  // Legacy accounts whose quest ladder claimed QST_005 before this threshold change
  // keep the unlock they already had.
  return accountQuestClaimed(state,rule.questId);
 }
 if(id==='party'){
  return accountReachedLevel(state,PARTY_UNLOCK_LEVEL);
 }
 if(id==='rankings'){
  // Account-wide and sticky, like Party: rolling a new character must never hide
  // boards the account has already earned. Accounts unlocked by the older
  // Place Among Guilds milestone keep the unlock even below the level.
  if(accountReachedLevel(state,RANKINGS_UNLOCK_LEVEL))return true;
  return accountQuestClaimed(state,rule.questId);
 }
 return accountQuestClaimed(state,rule.questId);
}
/** Leaderboard groups whose own feature the account has not reached yet, each
 * with that feature's requirement as the reason.
 *
 * Account and Professions are never locked: an account that can open
 * Leaderboards at all has character levels, profession levels and gold, so
 * those boards always say something. The rest would otherwise open on an empty
 * table that reads as a broken feature rather than as a locked one.
 *
 * Presentation only. The server still scores the account on every board it
 * qualifies for, so nothing here changes a rank or hides the account from
 * other players' boards. Returns English; the caller translates. */
export function lockedRankingGroups(state:FeatureUnlockHost,arenaReleased:boolean):Partial<Record<RankingGroup,string>>{
 const locked:Partial<Record<RankingGroup,string>>={};
 if(!arenaReleased)locked.Competitive='Arena has not been released yet.';
 if(!accountReachedLevel(state,DUNGEON_UNLOCK_LEVEL))locked.Dungeons=`Reach Level ${DUNGEON_UNLOCK_LEVEL}.`;
 // Guild boards rank guilds, but they are only meaningful to someone who can
 // join one, and the Guild unlock is already account-wide and sticky.
 if(!earlyFeatureUnlocked(state,'guild'))locked.Guilds=`Reach Level ${GUILD_UNLOCK_LEVEL}.`;
 return locked;
}
export function earlyFeatureUnlockProgress(state:GameState,id:EarlyFeatureId){
 const rule=EARLY_FEATURE_UNLOCKS[id],quest=state.quests.find(row=>row.questId===rule.questId),unlocked=earlyFeatureUnlocked(state,id);
 return {id,unlocked,questId:rule.questId,title:rule.title,requirement:rule.requirement,description:rule.description,status:id==='events'?'claimed':id==='party'||id==='rankings'?(unlocked?'claimed':'locked'):quest?.status??'locked',progress:id==='events'||id==='party'||id==='rankings'?(unlocked?1:0):quest?.progress??0};
}

export interface EarlyFeatureUnlockMoment{
 id:EarlyFeatureId;
 title:string;
 eyebrow:string;
 description:string;
 bullets:string[];
 actionLabel:string;
 destination:'Collections'|'Companions'|'Guild';
}
export function newlyUnlockedEarlyFeatures(before:GameState|null|undefined,after:GameState|null|undefined):EarlyFeatureUnlockMoment[]{
 if(!before||!after)return [];
 const out:EarlyFeatureUnlockMoment[]=[];
 if(!earlyFeatureUnlocked(before,'pets')&&earlyFeatureUnlocked(after,'pets'))out.push({
  id:'pets',eyebrow:'NEW SYSTEM',title:'Pets Unlocked',
  description:'Rare pets can now appear from eligible combat, gathering and exploration activities.',
  bullets:['Owned pets add small account-wide passive bonuses.','Choose one owned pet for its stronger active bonus.','Pet drops begin now; nothing was silently missed while the system was locked.'],
  actionLabel:'Open Pet Collection',destination:'Collections',
 });
 if(!earlyFeatureUnlocked(before,'companions')&&earlyFeatureUnlocked(after,'companions'))out.push({
  id:'companions',eyebrow:'NEW SYSTEM',title:'Companion Sanctuary Unlocked',
  description:'Build a roster for combat assistance, Exploration missions and Sanctuary training.',
  bullets:['Companions use Tank, Damage or Support roles plus an Affinity.','Train, raise Bond and improve Housing to unlock higher level caps.','Exploration missions use food-based Stamina and reward companion upgrade materials.'],
  actionLabel:'Open Companion Sanctuary',destination:'Companions',
 });
 if(!earlyFeatureUnlocked(before,'guild')&&earlyFeatureUnlocked(after,'guild'))out.push({
  id:'guild',eyebrow:'NEW SOCIAL SYSTEM',title:'Guilds Unlocked',
  description:'You can now join other adventurers, browse recruiting guilds, or create a guild when you are ready.',
  bullets:['Browse guilds and find one that matches how you play.','Guild Projects are asynchronous, so you do not need to be online at fixed times.','Guild chat, progression and cooperative PvE grow alongside your character.'],
  actionLabel:'Browse Guilds',destination:'Guild',
 });
 return out;
}

export function earlyFeatureForDestination(destination:string):EarlyFeatureId|undefined{
 const map:Record<string,EarlyFeatureId>={
  DailySupplies:'dailySupplies',AccountBonuses:'accountBonuses',
  Companions:'companions',Friends:'friends',Social:'social',Recruitment:'social',MasteryHall:'masteryHall',
  Guild:'guild',Party:'party',Rankings:'rankings',
 };
 return map[destination];
}

export function earlyFeatureLockReason(state:GameState,destination:string){
 const id=earlyFeatureForDestination(destination);if(!id||earlyFeatureUnlocked(state,id))return '';
 return EARLY_FEATURE_UNLOCKS[id].requirement+'.';
}
