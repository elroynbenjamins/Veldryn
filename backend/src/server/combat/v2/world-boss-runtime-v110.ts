/**
 * Hidden World Boss V110 — the assembled runtime: Postgres store, live roster
 * source, shared-engine fight and chest ports behind one request handler.
 *
 * This is everything an authenticated route needs:
 *
 *   const runtime=createWorldBossRuntimeV110({enabled,pg,chestSecret});
 *   const reply=await runtime.handle({accountId: <from the verified session>},requestBody);
 *
 * It is NOT mounted on any route and nothing in production constructs it.
 * `enabled` must be passed as true by the caller; the account ID must come
 * from the verified session, never from the request body.
 */
import {WORLD_BOSS_COMBAT_POLICIES_V111,WORLD_BOSS_CURRENT_COMBAT_POLICY_VERSION_V111} from './world-boss-combat-policy-v111';
import {openWorldBossChestV108,worldBossDamageChestRollV108} from './world-boss-chest-opening-v108';
import {worldBossCombatPortsV109} from './world-boss-fight-v109';
import {createWorldBossCharacterReaderPgV110,createWorldBossLiveRosterSourceV110,type WorldBossCombatPolicyV110,
 type WorldBossLoadoutLoaderV110,type WorldBossCharacterReaderV110,type WorldBossSqlV110,type WorldBossSnapshotStoreV110} from './world-boss-roster-live-v110';
import {attackWorldBossV109,buyWorldSigilItemV109,donateWorldBossSuppliesV109,openWorldBossChestV109,worldBossOverviewV109,
 worldBossRankingsV109,worldBossReplayV109,recoverWorldBossPastRewardsV153,type WorldBossCampTrackV109,type WorldBossPortsV109} from './world-boss-service-v109';
import {createWorldBossStorePgV110,type WorldBossPgV110,type WorldBossStorePgV110,type WorldBossSuppliesPortV110,type WorldBossBundleDebitV113,type WorldBossGrantDeliveryV120} from './world-boss-store-pg-v110';

import {createWorldBossPointCampPgV122,type PointCampDebitV122,type PointCampAccountReadV131} from './world-boss-point-camp-v122';

import {createPremiumCosmeticShopV124,type PremiumCosmeticPortV124} from './world-boss-premium-shop-v124';

import {createGatheringLoadoutsV125,type GatheringActivityFenceV125,type GatheringEquipCommandV125} from './world-boss-gathering-loadouts-v125';

import {readWorldBossRosterOptionsV132} from './world-boss-roster-options-v132';

import {readWorldBossDeliveryStatusV133} from './world-boss-reward-worker-v133';

export const WORLD_BOSS_RUNTIME_V110_LIVE=false as const;
export interface WorldBossRuntimeConfigV110{
 /** The release switch. Anything but `true` refuses to build the runtime. */
 readonly enabled:boolean;
 readonly pg:WorldBossPgV110;
 /**
  * Combat 2.0 policies a stored roster may name. Defaults to the registered ones
  * (world-boss-combat-policy-v111); an empty list keeps attacks closed.
  */
 readonly policies?:readonly WorldBossCombatPolicyV110[];
 /** The version new attempts are frozen with. Defaults to the registered current one; null keeps attacks closed. */
 readonly currentPolicyVersion?:string|null;
 /** 32 secret bytes that decide chest rolls and loot. Never sent to a client; never changed during an event. */
 readonly chestSecret:Uint8Array;
 readonly nowMs?:()=>number;
 readonly seed?:()=>string;
 readonly supplies?:WorldBossSuppliesPortV110;
 readonly bundleDebit?:WorldBossBundleDebitV113;
 readonly grantDelivery?:WorldBossGrantDeliveryV120;
 /** Explicit review-only opt-in for point donations and five-tier combat. */
 readonly pointDebit?:PointCampDebitV122;
 /** Assembled 2.2 host must never operate on legacy QA or bundle-mode events. */
 readonly pointEventsOnly?:boolean;
 /** Required for the private War Camp inventory/currency screen. */
 readonly pointAccountRead?:PointCampAccountReadV131;
 readonly premiumCosmetics?:PremiumCosmeticPortV124;
 /** Required real cross-mode activity fence before equipping gathering copies. */
 readonly gatheringActivityFence?:GatheringActivityFenceV125;
 readonly loadout?:WorldBossLoadoutLoaderV110;
 /** Explicit authoritative reader for scheduled events. No bare fallback. */
 readonly characterReader?:WorldBossCharacterReaderV110;
 /** Point-mode reader factory, bound to the reservation's locked SQL connection. */
 readonly scheduledCharacterReader?:(sql:WorldBossSqlV110)=>WorldBossCharacterReaderV110;
 /** Name shown on the rankings. */
 readonly displayName?:(accountId:string)=>Promise<string>;
}
export type WorldBossReplyV110={readonly ok:true;readonly data:unknown}|{readonly ok:false;readonly code:string};
export interface WorldBossRuntimeV110{
 readonly store:WorldBossStorePgV110;
 readonly ports:WorldBossPortsV109;
 deliverPendingGrant(key:string,accountId:string):Promise<boolean>;
 /** One request of one authenticated account. Rule violations come back as `{ok:false,code}`; anything else throws. */
 handle(principal:{accountId:string},body:unknown):Promise<WorldBossReplyV110>;
}
const fail=(code:string):never=>{throw Error('world_boss_v110_'+code);};
const serverSeed=():string=>{
 const crypto=(globalThis as {crypto?:{getRandomValues(bytes:Uint8Array):Uint8Array}}).crypto;
 if(!crypto||typeof crypto.getRandomValues!=='function')return fail('no_secure_entropy');
 return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
};
const text=(v:unknown)=>typeof v==='string'?v:'';

export function createWorldBossRuntimeV110(config:WorldBossRuntimeConfigV110):WorldBossRuntimeV110{
 if(!config||config.enabled!==true)fail('disabled');
 if(!(config.chestSecret instanceof Uint8Array)||config.chestSecret.length!==32)fail('invalid_chest_secret');
 const secret=config.chestSecret,nowMs=config.nowMs??(()=>Date.now());
 if(config.pointEventsOnly&&(!config.pointDebit||!config.scheduledCharacterReader))fail('point_camp_runtime_pending');
 const pointCamp=config.pointDebit?createWorldBossPointCampPgV122(config.pg,config.pointDebit):undefined;
 const premiumShop=config.premiumCosmetics?createPremiumCosmeticShopV124(config.pg,config.premiumCosmetics):undefined;
 const gathering=config.gatheringActivityFence?createGatheringLoadoutsV125(config.pg,config.gatheringActivityFence):undefined;
 const combatFor=(reader:WorldBossCharacterReaderV110,snapshots:WorldBossSnapshotStoreV110)=>worldBossCombatPortsV109(createWorldBossLiveRosterSourceV110({
  reader,snapshots,policies:config.policies??WORLD_BOSS_COMBAT_POLICIES_V111,
  currentPolicyVersion:config.currentPolicyVersion===undefined?WORLD_BOSS_CURRENT_COMBAT_POLICY_VERSION_V111:config.currentPolicyVersion}));
 const store=createWorldBossStorePgV110(config.pg,{supplies:config.supplies,bundleDebit:config.bundleDebit,pointCampEnabled:!!pointCamp,pointEventsOnly:config.pointEventsOnly,
  ...(config.scheduledCharacterReader?{freezeScheduledRoster:({sql,snapshots,accountId,eventId,characterIds})=>
   combatFor(config.scheduledCharacterReader!(sql),snapshots).freezeRoster({accountId,eventId,characterIds})}:{})});
 const combat=combatFor(config.characterReader??createWorldBossCharacterReaderPgV110(config.pg,config.loadout),store.rosters);
 const ports:WorldBossPortsV109={store,nowMs,seed:config.seed??serverSeed,freezeRoster:combat.freezeRoster,fight:combat.fight,
  ...(config.characterReader?{freezeScheduledRoster:combat.freezeRoster}:{}),
  chestRoll:worldBossDamageChestRollV108(secret),
  openChest:({sourceKey,bossId,kind,ownedSlots})=>{
   const opened=openWorldBossChestV108({secret,sourceKey,bossId,kind,ownedSlots:ownedSlots as never});
   return {resources:opened.resources,gear:opened.gear};
  },
  displayName:config.displayName??(async()=>'Adventurer')};
 const dispatch=async(accountId:string,body:Record<string,unknown>):Promise<unknown>=>{
  // Account-wide purchases and earned equipment history are independent of
  // the current event window. No Sigil exchange or client price input.
  // An explicit malformed event ID must never fall back to the current event.
  if(body.eventId!==undefined&&(typeof body.eventId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(body.eventId)))return fail('invalid_scope');
  if(body.action==='premium_shop')return premiumShop?premiumShop.overview(accountId):fail('premium_shop_unavailable');
  if(body.action==='buy_premium_set')return premiumShop?premiumShop.buy(accountId,text(body.setId),text(body.requestId)):fail('premium_shop_unavailable');
  if(body.action==='gathering_rewards')return store.gatheringEntitlements(accountId);
  if(body.action==='gathering_collection')return gathering?gathering.collection({accountId,characterId:text(body.characterId),skill:body.skill as GatheringEquipCommandV125['skill']},body.slot as GatheringEquipCommandV125['slot'],typeof body.after==='string'?body.after:null,typeof body.limit==='number'?body.limit:20):fail('gathering_loadout_unavailable');
  if(body.action==='gathering_loadout')return gathering?gathering.overview({accountId,characterId:text(body.characterId),skill:body.skill as GatheringEquipCommandV125['skill']}):fail('gathering_loadout_unavailable');
  if(body.action==='gathering_equip')return gathering?gathering.equip({accountId,characterId:text(body.characterId),skill:body.skill as GatheringEquipCommandV125['skill'],slot:body.slot as GatheringEquipCommandV125['slot'],instanceId:body.instanceId===null?null:text(body.instanceId),requestId:text(body.requestId)}):fail('gathering_loadout_unavailable');
  // Read only the account's own durable reservation, across point cycles.
  // No roster compilation or mutation on discovery, and no new event required.
  if(body.action==='pending_attack'){
   if(!pointCamp||Object.keys(body).some(k=>k!=='action'))return fail('invalid_request');
   const r=await config.pg.transaction(async sql=>{
    await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
    return sql.query<{event_id:string;request_id:string;character_ids:unknown;reserved_at_ms:string}>(
     "select a.event_id,a.doc->'reservation'->>'requestId' as request_id,a.doc->'reservation'->'roster'->'characterIds' as character_ids,a.doc->'reservation'->>'reservedAtMs' as reserved_at_ms from world_boss_v110.accounts a join world_boss_v110.events e on e.event_id=a.event_id where a.account_id=$1::uuid and e.camp_recipe_version='wb_contribution_v121' and a.doc->'reservation' is not null and a.doc->'reservation'<>'null'::jsonb order by a.event_id limit 2",[accountId]);
   });
   if(r.rows.length>1)return fail('multiple_pending_attacks');
   const row=r.rows[0];if(!row)return {pending:null};
   const ids=typeof row.character_ids==='string'?JSON.parse(row.character_ids):row.character_ids;
   const at=Number(row.reserved_at_ms);
   if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(row.event_id)||!/^[A-Za-z0-9][A-Za-z0-9:._-]{7,127}$/.test(row.request_id)||
    !Array.isArray(ids)||ids.length<1||ids.length>3||ids.some(x=>typeof x!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(x))||
    new Set(ids).size!==ids.length||!row.reserved_at_ms||!Number.isSafeInteger(at)||at<0)return fail('invalid_reservation');
   return {pending:{eventId:row.event_id,requestId:row.request_id,characterIds:ids,reservedAtMs:at}};
  }
  if(body.action==='reward_history'){
   if(!pointCamp||Object.keys(body).some(k=>!['action','before'].includes(k)))return fail('invalid_request');
   const before=body.before??null;
   if(before!==null&&(typeof before!=='string'||!/^wb2-[0-9]{1,16}$/.test(before)))return fail('invalid_request');
   const rows=(await config.pg.query<{event_id:string;boss_id:string;ends_at_ms:string}>(
    "select a.event_id,e.boss_id,e.ends_at_ms::text from world_boss_v110.accounts a join world_boss_v110.events e on e.event_id=a.event_id where a.account_id=$1::uuid and a.doc is not null and a.doc<>'null'::jsonb and e.camp_recipe_version='wb_contribution_v121' and e.battle_starts_at_ms is not null and e.shop_closes_at_ms<=floor(extract(epoch from clock_timestamp())*1000)::bigint and ($2::text is null or e.starts_at_ms<(select starts_at_ms from world_boss_v110.events where event_id=$2 and camp_recipe_version='wb_contribution_v121')) order by e.starts_at_ms desc limit 11",[accountId,before])).rows;
   const page=rows.slice(0,10).map(r=>{
    const endsAtMs=Number(r.ends_at_ms);
    if(!/^wb2-[0-9]{1,16}$/.test(r.event_id)||!['hollowroot','sunscar','frostmarch'].includes(r.boss_id)||!Number.isSafeInteger(endsAtMs)||endsAtMs<0)return fail('invalid_event');
    return {eventId:r.event_id,bossId:r.boss_id,endsAtMs};
   });
   return {events:page,nextCursor:rows.length>10?page[page.length-1].eventId:null};
  }
  if((body.action==='resume_attack'||body.action==='past_rewards')&&typeof body.eventId!=='string')return fail('invalid_request');
  const eventId=text(body.eventId)||await store.currentEventId(nowMs())||fail('no_event');
  if(config.pointEventsOnly){
   const event=await config.pg.query<{event_id:string}>("select event_id from world_boss_v110.events where event_id=$1 and camp_recipe_version='wb_contribution_v121' and battle_starts_at_ms is not null",[eventId]);
   if(event.rows.length!==1)return fail('point_camp_unavailable');
  }
  const scope={accountId,eventId};
  switch(body.action){
   case 'overview':{
    const overview=await worldBossOverviewV109(ports,scope);
    if(overview.pointCamp&&pointCamp){
     const contribution=await pointCamp.overview(eventId,accountId);
     return {...overview,canDonate:contribution.canDonate,contribution};
    }
    return overview;
   }
   case 'camp_screen':{
    if(!pointCamp||!config.pointAccountRead)return fail('point_camp_unavailable');
    const v=await pointCamp.overview(eventId,accountId,config.pointAccountRead);
    if(!v.privateView)return fail('point_camp_unavailable');
    return {schema:'world-boss-camp-screen-v131',accountId,serverNowMs:v.serverNowMs,view:{eventId:v.eventId,bossId:v.bossId,phase:v.phase,startsAtMs:v.startsAtMs,battleStartsAtMs:v.battleStartsAtMs,endsAtMs:v.endsAtMs,shopClosesAtMs:v.shopClosesAtMs,goals:v.goals,counts:v.counts,personalPoints:v.personalPoints,contributors:v.contributors,canDonate:v.canDonate,resources:v.resources,...v.privateView}};
   }
   case 'donate_points':{
    if(!pointCamp)return fail('point_camp_unavailable');
    return pointCamp.donate({...scope,requestId:text(body.requestId),track:body.track as WorldBossCampTrackV109,itemId:text(body.itemId),quantity:body.quantity as number});
   }
   case 'raid_screen':{
    const v=await worldBossOverviewV109(ports,scope);
    if(!v.pointCamp)return fail('point_camp_unavailable');
    const heroes=await config.pg.transaction(async sql=>{
     await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
     return readWorldBossRosterOptionsV132(sql,accountId,config.scheduledCharacterReader?.(sql));
    });
    return {schema:'world-boss-raid-screen-v132',eventId,bossId:v.bossId,phase:v.phase,worldMaxHp:v.worldMaxHp,worldRemainingHp:v.worldRemainingHp,attemptsLeft:v.attemptsLeft,canAttack:v.canAttack===true&&!!config.scheduledCharacterReader,pendingAttack:v.pendingAttack??null,attempts:v.attempts,chests:v.chests,heroes};
   }
   case 'attack':
   case 'resume_attack':{
    const requestId=text(body.requestId),characterIds=Array.isArray(body.characterIds)?body.characterIds as string[]:[];
    if(body.action==='resume_attack'&&!pointCamp)return fail('point_camp_unavailable');
    const event=await config.pg.query<{world_max_hp:string;camp_recipe_version:string|null}>('select world_max_hp::text,camp_recipe_version from world_boss_v110.events where event_id=$1',[eventId]);
    if(event.rows.length!==1)return fail('unknown_event');
    const maxHp=Number(event.rows[0].world_max_hp);
    if(!Number.isSafeInteger(maxHp)||maxHp<1)return fail('invalid_event');
    const isPoint=event.rows[0].camp_recipe_version==='wb_contribution_v121';
    if(body.action==='resume_attack'&&!isPoint)return fail('point_camp_unavailable');
    const result=await attackWorldBossV109(ports,{...scope,requestId,characterIds},{resumeOnly:body.action==='resume_attack'});
    return isPoint?{...result,eventId,requestId,characterIds,worldMaxHp:maxHp}:result;
   }
   case 'donate':return donateWorldBossSuppliesV109(ports,{...scope,requestId:text(body.requestId),track:body.track as WorldBossCampTrackV109});
   case 'past_rewards':{
    if(!pointCamp)return fail('point_camp_unavailable');
    const rewards=await recoverWorldBossPastRewardsV153(ports,scope);
    return {...rewards,delivery:await readWorldBossDeliveryStatusV133(config.pg,accountId,eventId)};
   }
   case 'open_chest':return openWorldBossChestV109(ports,{...scope,sourceKey:text(body.sourceKey)});
   case 'sigil_shop':{
    const v=await worldBossOverviewV109(ports,scope);
    if(!v.pointCamp)return fail('point_camp_unavailable');
    return {eventId, balance:v.shop.balance,rotatesInMs:v.shop.rotatesInMs,utility:v.shop.utility};
   }
   case 'reward_delivery':return readWorldBossDeliveryStatusV133(config.pg,accountId,eventId);
   case 'buy':return buyWorldSigilItemV109(ports,{...scope,requestId:text(body.requestId),itemId:text(body.itemId),
    optionId:typeof body.optionId==='string'?body.optionId:null});
   case 'contribution_rankings':return pointCamp?pointCamp.rankings(eventId,accountId,typeof body.limit==='number'?body.limit:10,ports.displayName):fail('point_camp_unavailable');
   case 'rankings':return worldBossRankingsV109(ports,{...scope,board:body.board as 'damage'|'impact',
    limit:typeof body.limit==='number'?body.limit:undefined});
   case 'replay':return worldBossReplayV109(ports,{...scope,ordinal:body.ordinal as number});
   default:return fail('unknown_action');
  }
 };
 return {store,ports,
  async deliverPendingGrant(key,accountId){
   if(!config.grantDelivery)return fail('reward_delivery_unavailable');
   return store.deliverGrant(key,accountId,config.grantDelivery);
  },
  async handle(principal,body){
   try{
    if(!principal||typeof principal.accountId!=='string'||!body||typeof body!=='object'||Array.isArray(body))fail('invalid_request');
    return {ok:true,data:await dispatch(principal.accountId,body as Record<string,unknown>)};
   }catch(error){
    // Rule violations are answers; storage and engine faults are not, and must surface to the caller's error handling.
    if(error instanceof Error&&/^(world_boss_(rankings_)?v10[89]|world_boss_v110|world_sigil_shop_v108)_[a-z0-9_]+$/.test(error.message))return {ok:false,code:error.message};
    throw error;
   }
  }};
}
