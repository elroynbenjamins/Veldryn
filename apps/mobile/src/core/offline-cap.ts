import type {GameState} from './types';
import {unlockedCharacterSlots,accountRegionAfkUnlocked} from './account-roster';
import {accountEntitlementBenefits} from './account-entitlements';

export const BASE_OFFLINE_CAP_HOURS=8;
export const FREE_OFFLINE_CAP_HOURS=24;
export const MAX_OFFLINE_CAP_HOURS=30;
/** Base cap retained for content/tests; actual saves use offlineCapSeconds(state). */
export const OFFLINE_CAP_SECONDS=BASE_OFFLINE_CAP_HOURS*60*60;

export function offlineCapBreakdown(state:GameState){
  const questMilestone=state.quests.some(q=>q.questId==='QST_005'&&q.status==='claimed');
  const unlockedSlots=unlockedCharacterSlots(state);
  const secondSlot=unlockedSlots>=2;
  const thirdSlot=unlockedSlots>=3;
  const guildMember=state.account.guildMember;
  const firstBoss=state.defeatedBossIds.length>0;
  const benefits=accountEntitlementBenefits(state),vip=benefits.vip,vipPlus=benefits.vipPlus,supporter=benefits.supporter;
  const sources=[
    {id:'region_sunscar',name:'Unlock Sunscar',category:'progression' as const,hours:accountRegionAfkUnlocked(state,'SUNSCAR')?2:0,earned:accountRegionAfkUnlocked(state,'SUNSCAR')},
    {id:'quest_milestone',name:'Claim chapter 5',category:'progression' as const,hours:questMilestone?2:0,earned:questMilestone},
    {id:'first_boss',name:'Defeat first boss',category:'progression' as const,hours:firstBoss?2:0,earned:firstBoss},
    {id:'character_slot_2',name:'Unlock character slot #2',category:'progression' as const,hours:secondSlot?2:0,earned:secondSlot},
    {id:'guild',name:'Join a guild',category:'progression' as const,hours:guildMember?2:0,earned:guildMember},
    {id:'character_slot_3',name:'Unlock character slot #3',category:'progression' as const,hours:thirdSlot?2:0,earned:thirdSlot},
    {id:'region_frostmarch',name:'Unlock Frostmarch',category:'progression' as const,hours:accountRegionAfkUnlocked(state,'FROSTMARCH')?2:0,earned:accountRegionAfkUnlocked(state,'FROSTMARCH')},
    {id:'region_ashlands',name:'Unlock Ashlands',category:'progression' as const,hours:accountRegionAfkUnlocked(state,'ASHLANDS')?2:0,earned:accountRegionAfkUnlocked(state,'ASHLANDS')},
    {id:'vip',name:'VIP',category:'paid' as const,hours:vip?2:0,earned:vip},
    {id:'vip_plus',name:'VIP+',category:'paid' as const,hours:vipPlus?2:0,earned:vipPlus},
    {id:'supporter',name:'Supporter',category:'paid' as const,hours:supporter?2:0,earned:supporter},
  ];
  const earnedHours=sources.reduce((sum,source)=>sum+source.hours,0),hours=Math.min(MAX_OFFLINE_CAP_HOURS,BASE_OFFLINE_CAP_HOURS+earnedHours);
  return {baseHours:BASE_OFFLINE_CAP_HOURS,freeMaxHours:FREE_OFFLINE_CAP_HOURS,maxHours:MAX_OFFLINE_CAP_HOURS,hours,sources};
}
export function offlineCapSeconds(state:GameState){return offlineCapBreakdown(state).hours*60*60}
