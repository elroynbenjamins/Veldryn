import {LIVE_EVENT_CATALOG,type EventReward,type LiveEventDef} from '../content/live-events';
import type {GameState} from './types';
import {PROFILE_TITLES,profileTitleUnlocked,profileBackgroundUnlocked} from './profile-unlocks';
import {JOURNAL_TITLES_V42} from './adventurers-journal-v42';
import {DUNGEON_SHOP_COLLECTIBLES_V1} from '../content/dungeon-shop-collectibles-v1';
import {WORLD_SIGIL_SHOP_COLLECTIBLES_V1,WORLD_SIGIL_SHOP_SOURCE} from '../content/world-sigil-shop-collectibles-v1';
import {partyEventCollectible} from '../content/party-event-collectibles-v1';
import {PROFILE_EFFECTS,profileAnimatedBorderDefinition,profileEffectDefinition} from './profile-effects';

export type ProfileCustomizationDestination='Events'|'Guild'|'Character'|'Collections'|'Store';
export type ProfileRewardKind='background'|'border'|'effect'|'title';
export type ProfilePreviewAudience='public'|'guild'|'self';
export type ProfilePreviewVisibility='public'|'guild'|'private';

export function profileAudienceCanView(visibility:ProfilePreviewVisibility,audience:ProfilePreviewAudience){
 if(audience==='self')return true;
 if(visibility==='public')return true;
 return visibility==='guild'&&audience==='guild';
}

export interface ProfileRewardSource{
 kind:ProfileRewardKind;
 id:string;
 name:string;
 label:string;
 detail:string;
 destination:ProfileCustomizationDestination;
 actionLabel:string;
 eventId?:string;
}

export interface ProfileUnlockNotice{
 kind:ProfileRewardKind;
 id:string;
 name:string;
 source?:ProfileRewardSource;
}

function humanize(id:string){
 return id.replace(/^(bg_|frame_|effect_|title_)/,'').replace(/[_:-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
}

function milestoneSource(event:LiveEventDef,reward:EventReward,points:number):ProfileRewardSource{
 return {
  kind:reward.kind as ProfileRewardKind,id:reward.id,name:reward.name,
  label:event.name,
  detail:`${points.toLocaleString()} ${event.progressionName}`,
  destination:'Events',actionLabel:'Open Event',eventId:event.id,
 };
}
function shopSource(event:LiveEventDef,reward:EventReward,currency:'common'|'prestige',cost:number):ProfileRewardSource{
 const currencyName=currency==='common'?event.currencyName:event.prestigeCurrencyName;
 return {
  kind:reward.kind as ProfileRewardKind,id:reward.id,name:reward.name,
  label:`${event.name} · ${currency==='common'?'Event Shop':'Prestige Shop'}`,
  detail:`${cost.toLocaleString()} ${currencyName}`,
  destination:'Events',actionLabel:'Open Event',eventId:event.id,
 };
}
function communitySource(event:LiveEventDef,reward:EventReward,percent:number):ProfileRewardSource{
 return {
  kind:reward.kind as ProfileRewardKind,id:reward.id,name:reward.name,
  label:`${event.name} · Community reward`,
  detail:`Community milestone ${percent}%`,
  destination:'Events',actionLabel:'Open Event',eventId:event.id,
 };
}
function discoverySource(event:LiveEventDef,reward:EventReward,name:string):ProfileRewardSource{
 return {
  kind:reward.kind as ProfileRewardKind,id:reward.id,name:reward.name,
  label:`${event.name} · Discovery`,
  detail:name,
  destination:'Events',actionLabel:'Open Event',eventId:event.id,
 };
}

function eventProfileRewardSource(state:GameState,kind:ProfileRewardKind,id:string):ProfileRewardSource|undefined{
 const classId=state.character?.classId??'IRONWARDEN';
 for(const event of LIVE_EVENT_CATALOG){
  for(const entry of event.milestones(classId)){
   if(entry.reward.kind===kind&&entry.reward.id===id)return milestoneSource(event,entry.reward,entry.points);
  }
  for(const entry of event.shop){
   if(entry.reward.kind===kind&&entry.reward.id===id)return shopSource(event,entry.reward,entry.currency,entry.cost);
  }
  for(const entry of event.communityMilestones){
   if(entry.reward?.kind===kind&&entry.reward.id===id)return communitySource(event,entry.reward,entry.percent);
  }
  for(const entry of event.discoveries){
   if(entry.reward.kind===kind&&entry.reward.id===id)return discoverySource(event,entry.reward,entry.name);
  }
 }
 return undefined;
}

export function profileRewardSource(state:GameState,kind:ProfileRewardKind,id:string):ProfileRewardSource{
 if(kind==='effect'){
  const effect=profileEffectDefinition(id);
  if(effect)return {kind,id,name:effect.name,label:effect.collection+' Collection',detail:'Animated showcase effect · Account-wide cosmetic ownership.',destination:'Store',actionLabel:'Open Cosmetics'};
 }
 if(kind==='border'){
  const animated=profileAnimatedBorderDefinition(id);
  if(animated)return {kind,id,name:animated.borderName,label:animated.collection+' Collection',detail:'Animated collection border · Separate from the original reward border.',destination:'Store',actionLabel:'Open Cosmetics'};
 }
 const dungeon=DUNGEON_SHOP_COLLECTIBLES_V1.find(row=>row.kind===kind&&row.id===id);
 if(dungeon)return {kind,id,name:dungeon.name,label:'Dungeon Marks Shop',
  detail:(dungeon.region??'Dungeon')+' · Permanent Expedition Marks reward',
  destination:'Collections',actionLabel:'Open Collections'};
 const worldSigil=WORLD_SIGIL_SHOP_COLLECTIBLES_V1.find(row=>row.kind===kind&&row.id===id);
 if(worldSigil)return {kind,id,name:worldSigil.name,label:WORLD_SIGIL_SHOP_SOURCE,
  detail:(worldSigil.region??'World Boss')+' · Permanent World Sigils reward',
  destination:'Collections',actionLabel:'Open Collections'};
 const party=partyEventCollectible(kind,id);
 if(party)return {kind,id,name:party.name,label:'Party Sigil Shop',
  detail:(party.region??'Party Event')+' · Permanent Party Sigil reward',
  destination:'Collections',actionLabel:'Open Collections'};
 if(kind==='border'){
  const guildBorder={
   'guild-border-silver':{name:'Fellowship Silver',detail:'Guild Token Shop · Guild Level 2.'},
   'guild-border-emerald':{name:'Verdant Covenant',detail:'Guild Token Shop · Guild Level 8.'},
   'guild-border-royal':{name:'Royal Concord',detail:'Guild Token Shop · Guild Level 14.'},
  }[id];
  if(guildBorder)return {kind,id,...guildBorder,label:'Guild Token Shop',destination:'Guild',actionLabel:'Open Guild'};
 }
 if(kind==='title'){
  const title=PROFILE_TITLES.find(row=>row.id===id);
  if(title){
   if(title.grantedOnly)return {
    kind,id,name:title.name,label:'Party Event rankings',
    detail:'Awarded for a Party Event ranking.',
    destination:'Collections',actionLabel:'Open Collections',
   };
   if(title.requiredGuild)return {
    kind,id,name:title.name,label:'Guild membership',
    detail:'Join a guild to unlock this title.',
    destination:'Guild',actionLabel:'Open Guild',
   };
   const level=title.requiredLevel??1;
   return {
    kind,id,name:title.name,label:`Character level ${level}`,
    detail:`Reach level ${level} on this character.`,
    destination:'Character',actionLabel:'View Character',
   };
  }
 }
 return eventProfileRewardSource(state,kind,id)??{
  kind,id,name:humanize(id),label:'Collection source',
  detail:'Open Collections to review known unlock sources.',
  destination:'Collections',actionLabel:'Open Collections',
 };
}

function eventRewardName(state:GameState,kind:ProfileRewardKind,id:string){
 return [...DUNGEON_SHOP_COLLECTIBLES_V1,...WORLD_SIGIL_SHOP_COLLECTIBLES_V1].find(row=>row.kind===kind&&row.id===id)?.name
  ??partyEventCollectible(kind,id)?.name
  ??(kind==='title'?PROFILE_TITLES.find(row=>row.id===id)?.name:undefined)
  ??eventProfileRewardSource(state,kind,id)?.name??humanize(id);
}
function addedIds(before:string[]|undefined,after:string[]|undefined){
 const prior=new Set(before??[]);
 return (after??[]).filter(id=>!prior.has(id));
}

export function newlyUnlockedProfileRewards(before:GameState,after:GameState):ProfileUnlockNotice[]{
 const notices:ProfileUnlockNotice[]=[];
 for(const id of addedIds(before.account.unlockedProfileBackgroundIds,after.account.unlockedProfileBackgroundIds)){
  if(profileBackgroundUnlocked(before,id))continue; // Legacy ownership backfill is not a newly earned reward.
  notices.push({kind:'background',id,name:eventRewardName(after,'background',id),source:profileRewardSource(after,'background',id)});
 }
 for(const id of addedIds(before.account.unlockedProfileBorderIds,after.account.unlockedProfileBorderIds)){
  notices.push({kind:'border',id,name:eventRewardName(after,'border',id),source:profileRewardSource(after,'border',id)});
 }
 for(const id of addedIds(before.account.unlockedProfileEffectIds,after.account.unlockedProfileEffectIds)){
  const effect=PROFILE_EFFECTS.find(row=>row.id===id);
  notices.push({kind:'effect',id,name:effect?.name??humanize(id),source:profileRewardSource(after,'effect',id)});
 }
 for(const id of addedIds(before.account.unlockedTitleIds,after.account.unlockedTitleIds)){
  if(profileTitleUnlocked(before,id))continue; // Existing account-level eligibility predates this command.
  notices.push({kind:'title',id,name:eventRewardName(after,'title',id),source:profileRewardSource(after,'title',id)});
 }
 const beforeJournalTitles=before.account.journalState?.unlockedTitles??{},afterJournalTitles=after.account.journalState?.unlockedTitles??{};
 for(const id of Object.keys(afterJournalTitles).filter(id=>beforeJournalTitles[id]===undefined)){
  const definition=JOURNAL_TITLES_V42.find(row=>row.id===id);if(definition)notices.push({kind:'title',id,name:definition.name});
 }
 if(before.character&&after.character&&before.character.id===after.character.id){
  for(const title of PROFILE_TITLES){
   if(title.id==='new-adventurer')continue;
   if(!profileTitleUnlocked(before,title.id)&&profileTitleUnlocked(after,title.id)){
    notices.push({kind:'title',id:title.id,name:title.name,source:profileRewardSource(after,'title',title.id)});
   }
  }
 }
 const seen=new Set<string>();
 return notices.filter(row=>{const key=row.kind+':'+row.id;if(seen.has(key))return false;seen.add(key);return true;});
}
