/** Candidate authenticated transport; never imported by the production host.
 * Explicit endpoint only, Supabase's real session, no client account ID in
 * commands. No automatic retry of mutations. */
import {versionedFetch as fetch} from './versioned-fetch';
import {supabase} from './supabase';
import {CONTRIBUTION_TRACKS_V121,campResourcesV121,campTierV121,campPersonalCatchupAvailableV148} from '../../../../backend/src/server/combat/v2/world-boss-contribution-policy-v121';
import type {WorldBossCampViewV127,WorldBossCampDonationV127,WorldBossCampDonationResultV127} from '../components/WorldBossWarCampPanelV127';
import type {PremiumBuyCommandV129,PremiumBuyResultV129,PremiumShopViewV129,ContributionBoardV129} from '../components/WorldBossRewardsPanelsV129';
import {WORLD_BOSS_PREMIUM_SETS_V124} from '../../../../backend/src/server/combat/v2/world-boss-premium-catalog-v129';
import {raid132,attempt132,replay132,chest132,collection132,type RaidViewV132} from './world-boss-review-decode-v132';
import type {GatheringMoveV130} from '../components/WorldBossGatheringCollectionPanelV130';
import type {WorldBossAttemptReceiptV108} from '../../../../backend/src/server/combat/v2/world-boss-season-v108';
import {decodeSigilShopV133,decodeSigilReceiptV133,decodeDeliveryV133,type SigilBuyV133} from './world-boss-sigil-decode-v133';
import {createWorldBossIntentJournalV134,type WorldBossIntentV134} from './world-boss-intent-journal-v134';
export const WORLD_BOSS_CLIENT_V131_LIVE=false as const;
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const whole=(x:unknown,min=0,max=Number.MAX_SAFE_INTEGER):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const fail=():never=>{throw Error('world_boss_invalid_response');};
const ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
export class WorldBossRuleErrorV131 extends Error{}
export function decodeCampScreenV131(raw:unknown,accountId:string,eventId?:string){
 if(!object(raw)||raw.schema!=='world-boss-camp-screen-v131'||raw.accountId!==accountId||!whole(raw.serverNowMs)||!object(raw.view))return fail();
 const v=raw.view;
 if(typeof v.eventId!=='string'||!ID.test(v.eventId)||eventId&&v.eventId!==eventId||
  !['hollowroot','sunscar','frostmarch'].includes(String(v.bossId))||!whole(v.startsAtMs)||!whole(v.battleStartsAtMs)||!whole(v.endsAtMs)||!whole(v.shopClosesAtMs)||
  v.battleStartsAtMs-v.startsAtMs!==432000000||v.endsAtMs-v.startsAtMs!==604800000||v.shopClosesAtMs-v.startsAtMs!==1209600000||
  !whole(v.personalPoints)||!whole(v.contributors)||!whole(v.premiumBalance)||!whole(v.sigilBalance)||typeof v.canDonate!=='boolean'||
  !object(v.counts)||!Array.isArray(v.goals)||!object(v.inventory)||!object(v.resources))return fail();
 const phase=raw.serverNowMs<v.startsAtMs?'upcoming':raw.serverNowMs<v.battleStartsAtMs?'preparation':raw.serverNowMs<v.endsAtMs?'raid':raw.serverNowMs<v.shopClosesAtMs?'cooldown':'expired';
 if(v.phase!==phase)return fail();
 const view=v as unknown as WorldBossCampViewV127;
 let open=false;
 for(const t of CONTRIBUTION_TRACKS_V121){
  const level=campTierV121(view.counts[t],view.goals);if(level<5)open=true;
  const rows=view.resources[t],expected=campResourcesV121(view.bossId,t);
  if(!Array.isArray(rows)||rows.length!==expected.length||rows.some((r,i)=>!r||r.itemId!==expected[i].itemId||r.points!==expected[i].points||r.unlockRegion!==expected[i].unlockRegion||!whole(view.inventory[r.itemId])))return fail();
 }
 if(v.canDonate!==(phase==='preparation'&&(open||campPersonalCatchupAvailableV148(view.counts,view.goals,view.personalPoints))))return fail();
 return {view,serverNowMs:raw.serverNowMs};
}
function decodeShop(raw:unknown):PremiumShopViewV129{
 if(!object(raw)||raw.currency!=='premium_currency'||!whole(raw.balance)||!Array.isArray(raw.sets)||raw.sets.length!==WORLD_BOSS_PREMIUM_SETS_V124.length)return fail();
 const balance=raw.balance,offers=raw.sets;
 const sets=WORLD_BOSS_PREMIUM_SETS_V124.map(set=>{
  const r=offers.find((x:unknown)=>object(x)&&x.id===set.id);
  if(!object(r)||r.price!==set.price||!Array.isArray(r.ownedIds)||r.ownedIds.some((id:unknown)=>!set.pieces.some(p=>p.id===id))||new Set(r.ownedIds).size!==r.ownedIds.length||r.ownedPieces!==r.ownedIds.length||!['owned','coming_soon','insufficient_premium','available'].includes(String(r.status)))return fail();
  if((r.status==='owned')!==(r.ownedIds.length===set.pieces.length)||r.status==='available'&&balance<set.price||r.status==='insufficient_premium'&&balance>=set.price)return fail();
  return {...set,ownedIds:r.ownedIds as string[],ownedPieces:r.ownedIds.length,status:r.status as PremiumShopViewV129['sets'][number]['status']};
 });
 return {currency:'premium_currency',balance,sets};
}
function decodeBoard(raw:unknown,eventId:string):ContributionBoardV129{
 if(!object(raw)||raw.eventId!==eventId||!whole(raw.totalContributors)||!Array.isArray(raw.top)||raw.top.length>50)return fail();
 const total=raw.totalContributors;
 if(raw.top.some((r:unknown,i:number)=>!object(r)||r.rank!==i+1||!whole(r.rank,1,total)||!whole(r.points,1)||typeof r.displayName!=='string'||r.displayName.length>64||typeof r.isViewer!=='boolean'))return fail();
 if(raw.viewer!==null&&(!object(raw.viewer)||!whole(raw.viewer.rank,1,total)||!whole(raw.viewer.points,1)))return fail();
 return raw as unknown as ContributionBoardV129;
}
export function createWorldBossReviewClientV131(config:{enabled:boolean;endpoint:string;accountId:string}){
 const url=new URL(config.endpoint);
 if(config.enabled!==true||url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('world_boss_client_disabled');
 const journal=createWorldBossIntentJournalV134(config.accountId,url.toString());
 const call=async(body:Record<string,unknown>):Promise<unknown>=>{
  if(!supabase)throw Error('world_boss_not_authenticated');
  const session=(await supabase.auth.getSession()).data.session;
  if(!session||session.user.id!==config.accountId)throw Error('world_boss_account_changed');
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);
  try{
   const r=await fetch(url.toString(),{method:'POST',signal:controller.signal,headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(body)});
   const raw:unknown=await r.json();
   const current=(await supabase.auth.getSession()).data.session;
   if(!current||current.user.id!==config.accountId||current.access_token!==session.access_token)throw Error('world_boss_account_changed');
   if(!r.ok||!object(raw)||raw.accountId!==config.accountId)return fail();
   if(raw.ok===false&&typeof raw.code==='string')throw new WorldBossRuleErrorV131(raw.code);
   if(raw.ok!==true)return fail();
   return raw.data;
  }finally{clearTimeout(timeout);}
 };
 type AttackScope={eventId:string;requestId:string;characterIds:readonly string[]};
 const sendAttack=async(cmd:AttackScope,resumeOnly=false)=>{
  const r=await call({action:resumeOnly?'resume_attack':'attack',...cmd});
  if(!object(r)||r.eventId!==cmd.eventId||r.requestId!==cmd.requestId||!whole(r.worldMaxHp,1)||typeof r.repeated!=='boolean'||
   !Array.isArray(r.characterIds)||r.characterIds.length!==cmd.characterIds.length||r.characterIds.some((id,i)=>id!==cmd.characterIds[i]))return fail();
  return attempt132(r.receipt,r.worldMaxHp);
 };
 const api={
  rewardHistory:async(before:string|null=null)=>{
   const r=await call({action:'reward_history',...(before?{before}:{})});
   if(!object(r)||!Array.isArray(r.events)||r.events.length>10||r.nextCursor!==null&&(typeof r.nextCursor!=='string'||!/^wb2-[0-9]{1,16}$/.test(r.nextCursor)))return fail();
   const events=r.events.map(e=>{
    if(!object(e)||typeof e.eventId!=='string'||!/^wb2-[0-9]{1,16}$/.test(e.eventId)||!['hollowroot','sunscar','frostmarch'].includes(String(e.bossId))||!whole(e.endsAtMs))return fail();
    return {eventId:e.eventId,bossId:e.bossId as 'hollowroot'|'sunscar'|'frostmarch',endsAtMs:e.endsAtMs};
   });
   if(new Set(events.map(e=>e.eventId)).size!==events.length||events.some((e,i)=>i>0&&e.endsAtMs>=events[i-1].endsAtMs)||r.nextCursor!==null&&r.nextCursor!==events[events.length-1]?.eventId)return fail();
   return {events,nextCursor:r.nextCursor as string|null};
  },
  pastRewards:async(eventId:string)=>{
   const r=await call({action:'past_rewards',eventId});
   if(!object(r)||r.eventId!==eventId||!['hollowroot','sunscar','frostmarch'].includes(String(r.bossId))||!whole(r.endsAtMs)||!whole(r.sigilsThisEvent,0,100)||!whole(r.walletBalance)||!Array.isArray(r.chests)||r.chests.length>7)return fail();
   const chests=r.chests.map(c=>{
    if(!object(c)||typeof c.sourceKey!=='string'||!c.sourceKey.startsWith('wb108:'+eventId+':'+config.accountId+':')||c.sourceKey.length>200||!['donations_goal','three_attempts','community_damage_goal','personal_damage','shop_equipment'].includes(String(c.kind))||typeof c.opened!=='boolean'||c.kind==='shop_equipment'&&!c.opened)return fail();
    return {sourceKey:c.sourceKey,kind:String(c.kind),opened:c.opened};
   });
   if(new Set(chests.map(c=>c.sourceKey)).size!==chests.length)return fail();
   return {eventId,bossId:r.bossId as 'hollowroot'|'sunscar'|'frostmarch',endsAtMs:r.endsAtMs,sigilsThisEvent:r.sigilsThisEvent,walletBalance:r.walletBalance,chests,delivery:decodeDeliveryV133(r.delivery,eventId)};
  },
  pendingAttack:async()=>{
   const r=await call({action:'pending_attack'});
   if(!object(r))return fail();
   if(r.pending===null)return null;
   const p=r.pending;
   if(!object(p)||typeof p.eventId!=='string'||!ID.test(p.eventId)||typeof p.requestId!=='string'||! /^[A-Za-z0-9][A-Za-z0-9:._-]{7,127}$/.test(p.requestId)||!whole(p.reservedAtMs)||!Array.isArray(p.characterIds)||p.characterIds.length<1||p.characterIds.length>3||p.characterIds.some(id=>typeof id!=='string'||!ID.test(id))||new Set(p.characterIds).size!==p.characterIds.length)return fail();
   return {eventId:p.eventId,requestId:p.requestId,characterIds:p.characterIds as string[],reservedAtMs:p.reservedAtMs};
  },
  camp:async(eventId?:string)=>decodeCampScreenV131(await call({action:'camp_screen',...(eventId?{eventId}:{})}),config.accountId,eventId),
  donate:async(cmd:WorldBossCampDonationV127):Promise<WorldBossCampDonationResultV127>=>{
   const r=await call({action:'donate_points',...cmd});
   if(!object(r)||!object(r.receipt)||!object(r.receipt.quote))return fail();
   const p=r.receipt,q=p.quote;
   if(p.requestId!==cmd.requestId||q.itemId!==cmd.itemId||q.track!==cmd.track||q.requestedQuantity!==cmd.quantity||
    !whole(q.acceptedQuantity,1,cmd.quantity)||!whole(q.personalPointsAdded,1)||!whole(p.premiumAwarded,0,25)||!whole(p.sigilsAwarded,0,10))return fail();
   return {acceptedQuantity:q.acceptedQuantity,personalPointsAdded:q.personalPointsAdded,premiumAwarded:p.premiumAwarded,sigilsAwarded:p.sigilsAwarded};
  },
  premiumShop:async()=>decodeShop(await call({action:'premium_shop'})),
  buyPremium:async(cmd:PremiumBuyCommandV129):Promise<PremiumBuyResultV129>=>{
   const raw=await call({action:'buy_premium_set',...cmd});
   if(!object(raw)||!object(raw.receipt))return fail();
   const r=raw.receipt,set=WORLD_BOSS_PREMIUM_SETS_V124.find(x=>x.id===cmd.setId);
   if(!set||r.requestId!==cmd.requestId||r.setId!==cmd.setId||r.premiumSpent!==set.price||!whole(r.balanceAfter)||!Array.isArray(r.grantedIds)||r.grantedIds.length===0||r.grantedIds.some(id=>!set.pieces.some(p=>p.id===id)))return fail();
   return {setId:set.id,premiumSpent:set.price,balanceAfter:r.balanceAfter,grantedIds:r.grantedIds as string[]};
  },
  sigilShop:async(eventId:string)=>decodeSigilShopV133(await call({action:'sigil_shop',eventId}),eventId),
  buySigil:async(cmd:SigilBuyV133)=>decodeSigilReceiptV133(await call({action:'buy',...cmd}),cmd,config.accountId),
  rewardDelivery:async(eventId:string)=>decodeDeliveryV133(await call({action:'reward_delivery',eventId}),eventId),
  contributionBoard:async(eventId:string)=>decodeBoard(await call({action:'contribution_rankings',eventId,limit:10}),eventId),
  raid:async(eventId?:string)=>raid132(await call({action:'raid_screen',...(eventId?{eventId}:{})}),eventId),
  attack:(view:RaidViewV132,cmd:{requestId:string;characterIds:readonly string[]})=>sendAttack({eventId:view.eventId,...cmd}),
  replay:async(view:RaidViewV132,receipt:WorldBossAttemptReceiptV108)=>replay132(await call({action:'replay',eventId:view.eventId,ordinal:receipt.ordinal}),view,receipt),
  chest:async(eventId:string,sourceKey:string)=>chest132(await call({action:'open_chest',eventId,sourceKey}),sourceKey),
  collection:async(scope:Pick<GatheringMoveV130,'characterId'|'skill'|'slot'>,after:string|null=null)=>collection132(await call({action:'gathering_collection',...scope,after,limit:20}),scope),
  equip:async(cmd:GatheringMoveV130)=>{
   const r=await call({action:'gathering_equip',...cmd});
   if(!object(r)||!object(r.receipt)||r.receipt.requestId!==cmd.requestId||r.receipt.characterId!==cmd.characterId||r.receipt.skill!==cmd.skill||r.receipt.slot!==cmd.slot||r.receipt.instanceId!==cmd.instanceId)return fail();
  },
 };
 // Explicit recovery is safe only through the same receipt decoders as the
 // original operation. A rule rejection is cleared only for known no-write
 // branches whose replay lookup occurs BEFORE that rule.
 const rejected=(intent:WorldBossIntentV134,e:unknown)=>{
  if(!(e instanceof WorldBossRuleErrorV131))return false;
  // These checks occur after the respective same-request receipt lookup.
  // Never apply a generic error code across different mutation types.
  switch(intent.action){
   case 'donate_points':return ['world_boss_v110_insufficient_camp_materials','world_boss_v110_event_closed','world_boss_v110_camp_track_complete','world_boss_v110_invalid_contribution_resource'].includes(e.message);
   case 'buy_premium_set':return ['world_boss_v110_cosmetic_set_not_ready','world_boss_v110_insufficient_premium','world_boss_v110_cosmetic_set_owned'].includes(e.message);
   case 'buy':return ['world_sigil_shop_v108_insufficient_sigils','world_sigil_shop_v108_sold_out','world_sigil_shop_v108_closed','world_sigil_shop_v108_invalid_option'].includes(e.message);
   case 'gathering_equip':return ['world_boss_v110_gathering_character_busy','world_boss_v110_gathering_copy_already_equipped','world_boss_v110_gathering_wrong_slot_or_skill'].includes(e.message);
   // A V109 closed/no-attempts response occurs before reservation, after
   // both the settled receipt and pending reservation checks.
   case 'attack':return ['world_boss_v109_event_closed','world_boss_v109_no_attempts_left'].includes(e.message);
   default:return false;
  }
 };
 const tracked=<T,>(intent:WorldBossIntentV134,send:()=>Promise<T>)=>journal.execute(intent,send,e=>rejected(intent,e));
 const mutations={
  donate:(cmd:WorldBossCampDonationV127)=>tracked({action:'donate_points',...cmd},()=>api.donate(cmd)),
  buyPremium:(cmd:PremiumBuyCommandV129)=>tracked({action:'buy_premium_set',...cmd},()=>api.buyPremium(cmd)),
  buySigil:(cmd:SigilBuyV133)=>tracked({action:'buy',...cmd},()=>api.buySigil(cmd)),
  attack:(view:RaidViewV132,cmd:{requestId:string;characterIds:readonly string[]})=>tracked({action:'attack',eventId:view.eventId,...cmd},()=>api.attack(view,cmd)),
  chest:(eventId:string,sourceKey:string)=>tracked({action:'open_chest',eventId,sourceKey},()=>api.chest(eventId,sourceKey)),
  equip:(cmd:GatheringMoveV130)=>tracked({action:'gathering_equip',...cmd},()=>api.equip(cmd)),
 };
 return {...api,...mutations,pendingIntent:journal.read,
  async resumeServerAttack(cmd:AttackScope){
   // The server already durably holds this attempt. A separate resume-only
   // endpoint cannot create an attempt, even if discovery became stale.
   if(await journal.read())return fail();
   return sendAttack({eventId:cmd.eventId,requestId:cmd.requestId,characterIds:cmd.characterIds},true);
  },
  async recoverIntent(){
  const p=await journal.read();if(!p)return {kind:'none' as const};
  const action=p.intent.action;
  // Switch on the original union rather than trust any newly entered UI data.
  switch(p.intent.action){
   case 'donate_points':{const {action,...cmd}=p.intent;await mutations.donate(cmd);break;}
   case 'buy_premium_set':{const {action,...cmd}=p.intent;await mutations.buyPremium(cmd);break;}
   case 'buy':{const {action,...cmd}=p.intent;await mutations.buySigil(cmd);break;}
   case 'attack':{const cmd=p.intent;await tracked(cmd,()=>sendAttack({eventId:cmd.eventId,requestId:cmd.requestId,characterIds:cmd.characterIds}));break;}
   case 'open_chest':await mutations.chest(p.intent.eventId,p.intent.sourceKey);break;
   case 'gathering_equip':{const {action,...cmd}=p.intent;await mutations.equip(cmd);break;}
  }
  return {kind:'recovered' as const,action};
 }};
}
export type WorldBossReviewClientV131=ReturnType<typeof createWorldBossReviewClientV131>;
