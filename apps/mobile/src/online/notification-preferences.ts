import {supabase} from './supabase';

export type NotificationPreferences={
 dungeonEnabled:boolean;
 dungeonWeekday:number;
 dungeonHour:number;
 dungeonMinute:number;
 afkEnabled:boolean;
 afkLeadMinutes:0|30|60;
 notificationsEnabled:boolean;
 quietEnabled:boolean;
 timeZone:string;
};
export const DEFAULT_NOTIFICATION_PREFERENCES:NotificationPreferences={
 dungeonEnabled:true,dungeonWeekday:6,dungeonHour:10,dungeonMinute:0,
 afkEnabled:true,afkLeadMinutes:0,notificationsEnabled:true,quietEnabled:true,timeZone:'UTC',
};
export type PendingAfkReminder={
 characterId:string;characterName:string;lastClaimAtMs:number;
 capHours:number;minutesLeft:number;isFull:boolean;
};
const asRecord=(v:unknown):Record<string,unknown>|null=>
 typeof v==='object'&&v!==null&&!Array.isArray(v)?v as Record<string,unknown>:null;
const validInt=(v:unknown,min:number,max:number):v is number=>
 typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
export function parseNotificationPreferences(v:unknown):NotificationPreferences {
 const o=asRecord(v);
 if(!o)throw new Error('Invalid notification preferences response.');
 const {dungeonEnabled,dungeonWeekday,dungeonHour,dungeonMinute,afkEnabled,afkLeadMinutes,notificationsEnabled,quietEnabled,timeZone}=o;
 if(typeof dungeonEnabled!=='boolean'||!validInt(dungeonWeekday,1,7)||!validInt(dungeonHour,0,23)||
  (dungeonMinute!==0&&dungeonMinute!==15&&dungeonMinute!==30&&dungeonMinute!==45)||
  typeof afkEnabled!=='boolean'||(afkLeadMinutes!==0&&afkLeadMinutes!==30&&afkLeadMinutes!==60)||
  typeof notificationsEnabled!=='boolean'||typeof quietEnabled!=='boolean'||
  typeof timeZone!=='string'||timeZone.trim().length===0)
  throw new Error('Invalid notification preferences response.');
 return {dungeonEnabled,dungeonWeekday,dungeonHour,dungeonMinute,afkEnabled,afkLeadMinutes,notificationsEnabled,quietEnabled,timeZone};
}
/** Time zone is registered independently; compare every field this write owns. */
export function notificationPreferencesMatch(expected:NotificationPreferences,actual:NotificationPreferences):boolean {
 return expected.dungeonEnabled===actual.dungeonEnabled&&expected.dungeonWeekday===actual.dungeonWeekday&&
  expected.dungeonHour===actual.dungeonHour&&expected.dungeonMinute===actual.dungeonMinute&&
  expected.afkEnabled===actual.afkEnabled&&expected.afkLeadMinutes===actual.afkLeadMinutes&&
  expected.notificationsEnabled===actual.notificationsEnabled&&expected.quietEnabled===actual.quietEnabled;
}
export async function registerNotificationTimeZone(expectedAccountId:string,timeZone:string):Promise<void>{
 if(!supabase||!expectedAccountId)throw new Error('Online account required.');
 const {error}=await supabase.rpc('notification_reminder_register_v2',{p_expected_account_id:expectedAccountId,p_time_zone:timeZone});
 if(error)throw error;
}
export async function loadNotificationPreferences(expectedAccountId:string):Promise<NotificationPreferences>{
 if(!supabase)throw new Error('Online account required.');
 const {data,error}=await supabase.rpc('notification_preferences_v2',{p_expected_account_id:expectedAccountId});
 if(error)throw error;
 return parseNotificationPreferences(data);
}
export async function saveNotificationPreferences(expectedAccountId:string,value:NotificationPreferences):Promise<void>{
 if(!supabase)throw new Error('Online account required.');
 const {error}=await supabase.rpc('notification_preferences_set_v2',{
  p_expected_account_id:expectedAccountId,
  p_dungeon_enabled:value.dungeonEnabled,
  p_weekday:value.dungeonWeekday,
  p_hour:value.dungeonHour,
  p_minute:value.dungeonMinute,
  p_afk_enabled:value.afkEnabled,
  p_afk_lead_minutes:value.afkLeadMinutes,
  p_notifications_enabled:value.notificationsEnabled,
  p_quiet_enabled:value.quietEnabled,
 });
 if(error)throw error;
}
export async function registerAfkReminderCap(expectedAccountId:string,characterId:string,capHours:number):Promise<void>{
 if(!supabase)return;
 const {error}=await supabase.rpc('afk_reminder_register_cap_v2',{
  p_expected_account_id:expectedAccountId,
  p_character_id:characterId,p_cap_hours:capHours,
 });
 if(error)throw error;
}
export function parsePendingAfkReminder(v:unknown):PendingAfkReminder|null{
 const o=asRecord(v);if(!o)return null;
 if(typeof o.characterId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(o.characterId)||
  typeof o.characterName!=='string'||typeof o.isFull!=='boolean'||
  typeof o.lastClaimAtMs!=='number'||!Number.isSafeInteger(o.lastClaimAtMs)||o.lastClaimAtMs<=0||
  typeof o.capHours!=='number'||!Number.isInteger(o.capHours)||o.capHours<8||o.capHours>30||
  typeof o.minutesLeft!=='number'||!Number.isInteger(o.minutesLeft)||o.minutesLeft<0||o.minutesLeft>60)return null;
 return {characterId:o.characterId,characterName:o.characterName,lastClaimAtMs:o.lastClaimAtMs,
  capHours:o.capHours,minutesLeft:o.minutesLeft,isFull:o.isFull};
}
export async function pendingAfkReminder(expectedAccountId:string):Promise<PendingAfkReminder|null>{
 if(!supabase)return null;
 const {data,error}=await supabase.rpc('afk_reminder_pending_v2',{p_expected_account_id:expectedAccountId});
 if(error)throw error;
 return parsePendingAfkReminder(data);
}
/** Only an explicit true claim receipt permits a popup. Ambiguous failures never grant display. */
export async function claimAfkReminder(expectedAccountId:string,reminder:PendingAfkReminder):Promise<boolean>{
 if(!supabase)return false;
 const {data,error}=await supabase.rpc('afk_reminder_claim_v3',{
  p_expected_account_id:expectedAccountId,
  p_character_id:reminder.characterId,p_last_claim_at_ms:reminder.lastClaimAtMs,
 });
 if(error)throw error;
 if(typeof data!=='boolean')throw new Error('Invalid AFK claim receipt.');
 return data;
}

export type ClaimedDungeonReminder={weekKey:string;charges:number;weeklyRemaining:number};
/** A valid authoritative payload is the sole permission to present the custom reminder. */
export function parseClaimedDungeonReminder(v:unknown):ClaimedDungeonReminder|null{
 const o=asRecord(v);if(!o||typeof o.weekKey!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(o.weekKey)||
  !validInt(o.charges,1,3)||!validInt(o.weeklyRemaining,1,12))return null;
 const week=new Date(o.weekKey+'T00:00:00Z');
 if(!Number.isFinite(week.getTime())||week.toISOString().slice(0,10)!==o.weekKey||week.getUTCDay()!==1)return null;
 return {weekKey:o.weekKey,charges:o.charges,weeklyRemaining:o.weeklyRemaining};
}
export async function claimDungeonReminder(expectedAccountId:string):Promise<ClaimedDungeonReminder|null>{
 if(!supabase||!expectedAccountId)return null;
 const {data,error}=await supabase.rpc('dungeon_reminder_claim_v2',{p_expected_account_id:expectedAccountId});
 if(error)throw error;
 return parseClaimedDungeonReminder(data);
}
