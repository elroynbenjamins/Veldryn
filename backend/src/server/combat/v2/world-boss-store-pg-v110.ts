/**
 * Hidden World Boss V110 — the Postgres implementation of the V109 storage
 * port, on the schema in
 * backend/supabase/release-candidates/world_boss_runtime_v110.sql.
 *
 * Locking: every command locks its own account row first. The shared event
 * row is read without a lock; the world pool is written with a revision check
 * and the whole command is repeated when another attempt settled in between.
 * A command's work must therefore be repeatable, which the V109 service is:
 * its transactions only read the store and compute.
 *
 * The executor must be a private server connection with the service role.
 * Nothing constructs this store in production code; it is not mounted.
 */
import {createWorldBossEventV108,type WorldBossEventV108,type WorldBossIdV108} from './world-boss-season-v108';
import type {WorldBossRankingRowV108} from './world-boss-rankings-v108';
import type {WorldSigilWalletV108} from './world-boss-sigil-shop-v108';
import type {WorldBossCharacterSnapshotV110,WorldBossSnapshotStoreV110,WorldBossSqlV110} from './world-boss-roster-live-v110';
import type {WorldBossAccountRowV109,WorldBossCampLevelsV109,WorldBossCampTrackV109,WorldBossEventRowV109,WorldBossGrantV109,
 WorldBossStoreV109,WorldBossTxV109,WorldBossFrozenRosterV109} from './world-boss-service-v109';

import {addCampBundleV113,campLevelsV113,emptyCampCountsV113,validateCampGoalsV113,type CampGoalsV113,type CampCountsV113} from './world-boss-camp-v113';

import {WORLD_BOSS_CAMP_RECIPE_VERSION_V120,worldBossCampRecipeV120,type WorldBossBundleReceiptV120} from './world-boss-camp-recipes-v120';

import {makePointCampSnapshotV123,legacyStandingCampLevelsV123} from './world-boss-point-snapshot-v123';
import type {CampGoalsV121,CampCountsV121} from './world-boss-contribution-policy-v121';

import {persistGatheringEntitlementV124,type WorldBossGatheringEntitlementV124} from './world-boss-gathering-entitlement-v124';
import {readOwnedGatheringSlotsV149,verifyGatheringEntitlementReadbackV125} from './world-boss-gathering-loadouts-v125';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';

export const WORLD_BOSS_STORE_PG_V110_LIVE=false as const;
export interface WorldBossPgV110 extends WorldBossSqlV110{
 /** Runs the work on one connection inside BEGIN / COMMIT, and ROLLBACK when it throws. */
 transaction<T>(work:(sql:WorldBossSqlV110)=>Promise<T>):Promise<T>;
}
/**
 * Takes one War Supplies bundle from the account and adds it to a camp track,
 * inside the command's transaction. Supplies live in the account save, so this
 * is injected; without it donations are refused.
 */
export type WorldBossSuppliesPortV110=(input:{sql:WorldBossSqlV110;eventId:string;accountId:string;
 track:WorldBossCampTrackV109})=>Promise<WorldBossCampLevelsV109>;
/** Scheduled mode: debit exactly one approved bundle using this transaction. Never mutate the camp row here. */
export type WorldBossBundleDebitV113=(input:{sql:WorldBossSqlV110;eventId:string;accountId:string;track:WorldBossCampTrackV109;
 bossId:WorldBossIdV108;recipeVersion:string})=>Promise<WorldBossBundleReceiptV120>;
export type WorldBossGrantDeliveryV120=(input:WorldBossPendingGrantV110&{sql:WorldBossSqlV110})=>Promise<{characterId:string;gameRevision:number}>;
export interface WorldBossPendingGrantV110{readonly key:string;readonly accountId:string;readonly eventId:string;readonly grant:WorldBossGrantV109;}
export interface WorldBossStorePgV110 extends WorldBossStoreV109{
 readonly rosters:WorldBossSnapshotStoreV110;
 /** Create an event with a full world pool. Fails if the ID exists. */
 addEvent(input:WorldBossEventV108&{shopClosesAtMs:number}):Promise<void>;
 /** Retry-safe provisioning of a canonical scheduled event; never resets progress. */
 ensureScheduledEvent(input:WorldBossEventV108&{battleStartsAtMs:number;shopClosesAtMs:number;campGoals:CampGoalsV113}):Promise<void>;
 /** The event whose shop window contains `nowMs` (the open event, or the last one until the next begins). */
 currentEventId(nowMs:number):Promise<string|null>;
 /** Rewards waiting for the reward ledger, oldest first. */
 pendingGrants(limit:number):Promise<readonly WorldBossPendingGrantV110[]>;
 /** Mark one reward delivered. Returns false when it already was. */
 markGrantDelivered(key:string):Promise<boolean>;
 deliverGrant(key:string,accountId:string,delivery:WorldBossGrantDeliveryV120):Promise<boolean>;
 gatheringEntitlements(accountId:string):Promise<readonly WorldBossGatheringEntitlementV124[]>;
}

const S='world_boss_v110.';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EVENT=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const MOVED='world_boss_v110_world_moved';
const fail=(code:string):never=>{throw Error('world_boss_v110_'+code);};
const json=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
const whole=(v:unknown,code:string)=>{const n=Number(v);return Number.isSafeInteger(n)?n:fail(code);};
const check=(eventId:string,accountId:string)=>{if(!EVENT.test(eventId)||!UUID.test(accountId))fail('invalid_scope');};
interface EventDbRow{event_id:string;boss_id:WorldBossIdV108;starts_at_ms:string;ends_at_ms:string;shop_closes_at_ms:string;battle_starts_at_ms:string|null;
 world_max_hp:string;remaining_hp:string;revision:string;camp_levels:unknown;camp_goals:unknown;camp_counts:unknown;camp_recipe_version:string|null;point_goals:unknown;point_counts:unknown}

export type WorldBossLockedRosterFreezeV136=(input:{sql:WorldBossSqlV110;snapshots:WorldBossSnapshotStoreV110;accountId:string;eventId:string;characterIds:readonly string[]})=>Promise<WorldBossFrozenRosterV109>;
export function createWorldBossStorePgV110(pg:WorldBossPgV110,options:{supplies?:WorldBossSuppliesPortV110;bundleDebit?:WorldBossBundleDebitV113;pointCampEnabled?:boolean;pointEventsOnly?:boolean;freezeScheduledRoster?:WorldBossLockedRosterFreezeV136;maxRetries?:number}={}):WorldBossStorePgV110{
 if(!pg||typeof pg.query!=='function'||typeof pg.transaction!=='function')fail('private_pg_required');
 const retries=options.maxRetries??8;
 const snapshotPort=(sql:WorldBossSqlV110):WorldBossSnapshotStoreV110=>({
   async put({accountId,eventId,digest,snapshots}){
    check(eventId,accountId);
    if(!/^[a-f0-9]{64}$/.test(digest))return fail('invalid_roster_digest');
    await sql.query('insert into '+S+'rosters(account_id,digest,event_id,snapshots) values($1::uuid,$2,$3,$4::jsonb) on conflict do nothing',
     [accountId,digest,eventId,JSON.stringify(snapshots)]);
   },
   async get({accountId,digest}){
    if(!UUID.test(accountId)||!/^[a-f0-9]{64}$/.test(digest))return fail('invalid_roster_digest');
    const r=await sql.query<{snapshots:unknown}>('select snapshots from '+S+'rosters where account_id=$1::uuid and digest=$2',[accountId,digest]);
    return r.rows.length?json<WorldBossCharacterSnapshotV110[]>(r.rows[0].snapshots):null;
   },
 });
 const run=<T>(scope:{eventId:string;accountId:string},work:(tx:WorldBossTxV109)=>Promise<T>)=>pg.transaction(async sql=>{
  const {eventId,accountId}=scope;
  let readRevision:number|null=null,gameLocked=false;
  // Point donations, ordinary gameplay, gear changes and delivery all use
  // this account lock. Obtain it before any event-account or wallet row.
  if(options.pointCampEnabled){await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);gameLocked=true;}
  const tx:WorldBossTxV109={
   async freezeScheduledRoster(characterIds){
    if(!gameLocked||!options.freezeScheduledRoster)return fail('scheduled_roster_unavailable');
    return options.freezeScheduledRoster({sql,snapshots:snapshotPort(sql),accountId,eventId,characterIds});
   },
   async lockGameAccount(){
    if(!gameLocked)await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
    gameLocked=true;
   },
   async account(){
    // A first-time account has no row to lock: create the empty lock row, then lock it.
    await sql.query('insert into '+S+'accounts(event_id,account_id) select $1,$2::uuid where exists'+
     '(select 1 from '+S+'events where event_id=$1) on conflict do nothing',[eventId,accountId]);
    const r=await sql.query<{doc:unknown}>('select doc from '+S+'accounts where event_id=$1 and account_id=$2::uuid for update',[eventId,accountId]);
    return r.rows.length&&r.rows[0].doc!==null?json<WorldBossAccountRowV109>(r.rows[0].doc):null;
   },
   async event(){
    const r=await sql.query<EventDbRow>('select event_id,boss_id,starts_at_ms::text,ends_at_ms::text,shop_closes_at_ms::text,battle_starts_at_ms::text,'+
     'world_max_hp::text,remaining_hp::text,revision::text,camp_levels,camp_goals,camp_counts,camp_recipe_version,point_goals,point_counts from '+S+'events where event_id=$1',[eventId]);
    if(!r.rows.length)return null;
    const e=r.rows[0];
    if(e.camp_recipe_version==='wb_contribution_v121'&&!options.pointCampEnabled)return fail('point_camp_runtime_pending');
    const pointCamp=e.camp_recipe_version==='wb_contribution_v121'?makePointCampSnapshotV123(eventId,json<CampGoalsV121>(e.point_goals),json<CampCountsV121>(e.point_counts)):undefined;
    readRevision=whole(e.revision,'corrupt_event');
    return {event:{eventId:e.event_id,bossId:e.boss_id,startsAtMs:whole(e.starts_at_ms,'corrupt_event'),endsAtMs:whole(e.ends_at_ms,'corrupt_event'),
      worldMaxHp:whole(e.world_max_hp,'corrupt_event'),
      ...(e.battle_starts_at_ms===null?{}:{battleStartsAtMs:whole(e.battle_starts_at_ms,'corrupt_event')})},
     world:{eventId:e.event_id,remainingHp:whole(e.remaining_hp,'corrupt_event'),revision:readRevision},
     campLevels:pointCamp?legacyStandingCampLevelsV123(pointCamp):e.camp_goals===null?json<WorldBossCampLevelsV109>(e.camp_levels):campLevelsV113(json<CampGoalsV113>(e.camp_goals),json<CampCountsV113>(e.camp_counts)),
     ...(pointCamp?{pointCamp}:{}),
      ...(e.camp_goals===null?{}:{campProgress:{goals:json<CampGoalsV113>(e.camp_goals),counts:json<CampCountsV113>(e.camp_counts)}}),
      shopClosesAtMs:whole(e.shop_closes_at_ms,'corrupt_event')} satisfies WorldBossEventRowV109;
   },
   async wallet(){
    // The wallet is shared by all events of the account: lock it (creating the lock row first) before reading.
    await sql.query('insert into '+S+'wallets(account_id,balance,doc) values($1::uuid,0,\'null\'::jsonb) on conflict do nothing',[accountId]);
    const r=await sql.query<{doc:unknown}>('select doc from '+S+'wallets where account_id=$1::uuid for update',[accountId]);
    return r.rows.length?json<WorldSigilWalletV108|null>(r.rows[0].doc):null;
   },
   async putWorld(world){
    if(readRevision===null||world.eventId!==eventId||!Number.isSafeInteger(world.revision)||world.revision<=readRevision)return fail('invalid_world_write');
    const r=await sql.query<{event_id:string}>('update '+S+'events set remaining_hp=$2,revision=$3 where event_id=$1 and revision=$4 returning event_id',
     [eventId,world.remainingHp,world.revision,readRevision]);
    // Someone else's attempt settled since this command read the world: start the command again.
    if(r.rows.length!==1)throw Error(MOVED);
    readRevision=world.revision;
   },
   async putAccount(row){
    if(row.account.accountId!==accountId||row.account.eventId!==eventId)return fail('invalid_account_write');
    await sql.query('insert into '+S+'accounts(event_id,account_id,doc) values($1,$2::uuid,$3::jsonb) on conflict(event_id,account_id) '+
     'do update set doc=excluded.doc,updated_at=now()',[eventId,accountId,JSON.stringify(row)]);
   },
   async putWallet(wallet){
    if(wallet.accountId!==accountId||!Number.isSafeInteger(wallet.balance)||wallet.balance<0)return fail('invalid_wallet_write');
    await sql.query('insert into '+S+'wallets(account_id,balance,doc) values($1::uuid,$2,$3::jsonb) on conflict(account_id) '+
     'do update set balance=excluded.balance,doc=excluded.doc,updated_at=now()',[accountId,wallet.balance,JSON.stringify(wallet)]);
   },
   async putRanking(row){
    if(row.accountId!==accountId)return fail('invalid_ranking_write');
    await sql.query('insert into '+S+'rankings(event_id,account_id,display_name,attempts,credited_damage,impact,best_attempt_damage,reached_at_ms) '+
     'values($1,$2::uuid,$3,$4,$5,$6,$7,$8) on conflict(event_id,account_id) do update set display_name=excluded.display_name,'+
     'attempts=excluded.attempts,credited_damage=excluded.credited_damage,impact=excluded.impact,'+
     'best_attempt_damage=excluded.best_attempt_damage,reached_at_ms=excluded.reached_at_ms',
     [eventId,accountId,row.displayName.slice(0,64)||'Adventurer',row.attempts,row.creditedDamage,row.impact,row.bestAttemptDamage,row.reachedAtMs]);
   },
   async putReplay(ordinal,replay){
    await sql.query('insert into '+S+'replays(event_id,account_id,ordinal,replay) values($1,$2::uuid,$3,$4::jsonb) '+
     'on conflict(event_id,account_id,ordinal) do update set replay=excluded.replay',[eventId,accountId,ordinal,JSON.stringify(replay)]);
   },
   async enqueueGrant(key,grant){
    await sql.query('insert into '+S+'grants(grant_key,account_id,event_id,grant_doc) values($1,$2::uuid,$3,$4::jsonb) on conflict do nothing',
     [key,accountId,eventId,JSON.stringify(grant)]);
   },
   async recordGatheringEntitlement(receipt){
    await persistGatheringEntitlementV124(sql,{eventId,accountId,receipt});
   },
   async shopNowMs(){
    const r=await sql.query<{now_ms:string}>('select floor(extract(epoch from clock_timestamp())*1000)::bigint::text as now_ms',[]);
    if(r.rows.length!==1)return fail('invalid_clock');
    return whole(r.rows[0].now_ms,'invalid_clock');
   },
   async verifyGatheringEntitlement(receipt){
    const r=await sql.query<{doc:unknown;event_id:string;source_key:string;account_doc:unknown}>('select e.doc,e.event_id,e.source_key,a.doc as account_doc from '+S+'gathering_entitlements e join '+S+'accounts a on a.event_id=e.event_id and a.account_id=e.account_id where e.account_id=$1::uuid and e.event_id=$2 and e.source_key=$3',[accountId,eventId,receipt.sourceKey]);
    if(r.rows.length!==1)return fail('invalid_gathering_entitlement');
    const item=verifyGatheringEntitlementReadbackV125(r.rows[0],accountId);
    if(item.chestDigest!==enemyV2SnapshotDigest(receipt)||item.instanceId!==receipt.gear?.instanceId)return fail('invalid_gathering_entitlement');
   },
   async lockScheduledCamp(){
    // Serialized with donations. Check the database clock AFTER acquiring the row lock.
    const r=await sql.query<{battle_starts_at_ms:string|null;ends_at_ms:string;camp_goals:unknown;camp_counts:unknown;camp_recipe_version:string|null;point_goals:unknown;point_counts:unknown}>(
     'select battle_starts_at_ms::text,ends_at_ms::text,camp_goals,camp_counts,camp_recipe_version,point_goals,point_counts from '+S+'events where event_id=$1 for update',[eventId]);
    const e=r.rows[0];
    if(!e||e.battle_starts_at_ms===null)return fail('scheduled_camp_unavailable');
    const clock=await sql.query<{now_ms:string}>('select floor(extract(epoch from clock_timestamp())*1000)::bigint::text as now_ms',[]);
    const now=whole(clock.rows[0]?.now_ms,'invalid_clock');
    if(now<whole(e.battle_starts_at_ms,'corrupt_event')||now>=whole(e.ends_at_ms,'corrupt_event'))return fail('event_closed');
    if(e.camp_recipe_version==='wb_contribution_v121'){
     if(!options.pointCampEnabled)return fail('point_camp_runtime_pending');
     return legacyStandingCampLevelsV123(makePointCampSnapshotV123(eventId,json<CampGoalsV121>(e.point_goals),json<CampCountsV121>(e.point_counts)));
    }
    if(e.camp_goals===null)return fail('scheduled_camp_unavailable');
    return campLevelsV113(json<CampGoalsV113>(e.camp_goals),json<CampCountsV113>(e.camp_counts));
   },
   async contributeSupplies(track){
    const r=await sql.query<{boss_id:WorldBossIdV108;camp_recipe_version:string|null;starts_at_ms:string;battle_starts_at_ms:string|null;camp_goals:unknown;camp_counts:unknown}>(
     'select boss_id,camp_recipe_version,starts_at_ms::text,battle_starts_at_ms::text,camp_goals,camp_counts from '+S+'events where event_id=$1 for update',[eventId]);
    const e=r.rows[0];
    if(!e)return fail('unknown_event');
    if(e.battle_starts_at_ms===null){
     if(!options.supplies)return fail('supplies_unavailable');
     return options.supplies({sql,eventId,accountId,track});
    }
    if(!options.bundleDebit||e.camp_goals===null||!gameLocked||e.camp_recipe_version!==WORLD_BOSS_CAMP_RECIPE_VERSION_V120)return fail('supplies_unavailable');
    const clock=await sql.query<{now_ms:string}>('select floor(extract(epoch from clock_timestamp())*1000)::bigint::text as now_ms',[]);
    const now=whole(clock.rows[0]?.now_ms,'invalid_clock');
    if(now<whole(e.starts_at_ms,'corrupt_event')||now>=whole(e.battle_starts_at_ms,'corrupt_event'))return fail('event_closed');
    const next=addCampBundleV113(json<CampGoalsV113>(e.camp_goals),json<CampCountsV113>(e.camp_counts),track);
    const receipt=await options.bundleDebit({sql,eventId,accountId,track,bossId:e.boss_id,recipeVersion:e.camp_recipe_version});
    const expected=worldBossCampRecipeV120(e.boss_id,track);
    if(!receipt||receipt.recipeId!==expected.recipeId||receipt.version!==expected.version||receipt.track!==track||
     !UUID.test(receipt.characterId)||!Number.isSafeInteger(receipt.gameRevision)||receipt.gameRevision<2||
     !Array.isArray(receipt.paidMaterials)||receipt.paidMaterials.length!==expected.materials.length||
     receipt.paidMaterials.some((m,i)=>m.itemId!==expected.materials[i].itemId||m.quantity!==expected.materials[i].quantity))return fail('invalid_donation_receipt');
    await sql.query('update '+S+'events set camp_counts=$2::jsonb,camp_levels=$3::jsonb,revision=revision+1 where event_id=$1',
     [eventId,JSON.stringify(next.counts),JSON.stringify(next.levels)]);
    return {campLevels:next.levels,receipt};
   },
   async ownedGatheringSlots(bossId){
    if(options.pointCampEnabled){
     // Point-mode collection uses actual persistent entitlements, not old
     // fixture chest receipts that never granted a wearable copy.
     return readOwnedGatheringSlotsV149(sql,accountId,bossId);
    }
    // Legacy QA fixture compatibility only.
    const r=await sql.query<{doc:unknown}>('select doc from '+S+'accounts where account_id=$1::uuid and doc is not null',[accountId]);
    const slots=new Set<string>();
    for(const row of r.rows)for(const receipt of json<WorldBossAccountRowV109>(row.doc).chestReceipts??[])
     if(receipt.bossId===bossId&&receipt.gear&&typeof receipt.gear.slot==='string')slots.add(receipt.gear.slot);
    return [...slots];
   },
  };
  return work(tx);
 });
 return {
  async transaction(scope,work){
   check(scope.eventId,scope.accountId);
   for(let attempt=0;;attempt++){
    try{return await run(scope,work);}
    catch(error){if(!(error instanceof Error)||error.message!==MOVED||attempt>=retries)throw error instanceof Error&&error.message===MOVED?Error('world_boss_v110_busy'):error;}
   }
  },
  async rankings(eventId){
   if(!EVENT.test(eventId))return fail('invalid_scope');
   const r=await pg.query<{account_id:string;display_name:string;attempts:number;credited_damage:string;impact:string;
    best_attempt_damage:string;reached_at_ms:string}>('select account_id::text,display_name,attempts,credited_damage::text,impact::text,'+
    'best_attempt_damage::text,reached_at_ms::text from '+S+'rankings where event_id=$1',[eventId]);
   return r.rows.map(x=>({accountId:x.account_id,displayName:x.display_name,attempts:Number(x.attempts),creditedDamage:Number(x.credited_damage),
    impact:Number(x.impact),bestAttemptDamage:Number(x.best_attempt_damage),reachedAtMs:Number(x.reached_at_ms)} satisfies WorldBossRankingRowV108));
  },
  async replay(scope){
   check(scope.eventId,scope.accountId);
   const r=await pg.query<{replay:unknown}>('select replay from '+S+'replays where event_id=$1 and account_id=$2::uuid and ordinal=$3',
    [scope.eventId,scope.accountId,scope.ordinal]);
   return r.rows.length?json<unknown>(r.rows[0].replay):null;
  },
  rosters:snapshotPort(pg),
  async addEvent(input){
   const made=createWorldBossEventV108(input);
   if(made.event.battleStartsAtMs!==undefined)return fail('use_scheduled_provisioning');
   if(!Number.isSafeInteger(input.shopClosesAtMs)||input.shopClosesAtMs<made.event.endsAtMs)return fail('invalid_event');
   await pg.query('insert into '+S+'events(event_id,boss_id,starts_at_ms,ends_at_ms,shop_closes_at_ms,world_max_hp,remaining_hp,revision,battle_starts_at_ms) '+
    'values($1,$2,$3,$4,$5,$6,$7,$8,$9)',[made.event.eventId,made.event.bossId,made.event.startsAtMs,made.event.endsAtMs,input.shopClosesAtMs,
    made.event.worldMaxHp,made.world.remainingHp,made.world.revision,made.event.battleStartsAtMs??null]);
  },
  async ensureScheduledEvent(input){
   const made=createWorldBossEventV108(input),e=made.event;
   validateCampGoalsV113(input.campGoals);
   if(e.battleStartsAtMs!==e.startsAtMs+432000000||e.endsAtMs!==e.startsAtMs+604800000||
    input.shopClosesAtMs!==e.startsAtMs+1209600000)return fail('invalid_event');
   const args=[e.eventId,e.bossId,e.startsAtMs,e.endsAtMs,input.shopClosesAtMs,e.worldMaxHp,e.battleStartsAtMs,
    JSON.stringify(input.campGoals),WORLD_BOSS_CAMP_RECIPE_VERSION_V120];
   await pg.transaction(async tx=>{
    await tx.query('insert into '+S+'events(event_id,boss_id,starts_at_ms,ends_at_ms,shop_closes_at_ms,world_max_hp,remaining_hp,battle_starts_at_ms,camp_goals,camp_recipe_version,camp_counts) '+
     'values($1,$2,$3,$4,$5,$6,$6,$7,$8::jsonb,$9,$10::jsonb) on conflict(event_id) do nothing',
     [...args,JSON.stringify(emptyCampCountsV113())]);
    const check=await tx.query<{event_id:string}>('select event_id from '+S+'events where event_id=$1 and boss_id=$2 and starts_at_ms=$3 and ends_at_ms=$4 '+
     'and shop_closes_at_ms=$5 and world_max_hp=$6 and battle_starts_at_ms=$7 and camp_goals=$8::jsonb and camp_recipe_version=$9 for update',args);
    if(check.rows.length!==1)return fail('scheduled_event_conflict');
   });
  },
  async currentEventId(nowMs){
   const r=await pg.query<{event_id:string}>('select event_id from '+S+'events where starts_at_ms<=$1 and shop_closes_at_ms>$1 '+
    (options.pointEventsOnly?"and camp_recipe_version='wb_contribution_v121' and battle_starts_at_ms is not null ":'')+
    'order by starts_at_ms desc limit 1',[nowMs]);
   return r.rows.length?r.rows[0].event_id:null;
  },
  async gatheringEntitlements(accountId){
   if(!UUID.test(accountId))return fail('invalid_scope');
   const r=await pg.query<{doc:unknown}>('select doc from '+S+'gathering_entitlements where account_id=$1::uuid order by created_at,instance_id',[accountId]);
   return r.rows.map(row=>json<WorldBossGatheringEntitlementV124>(row.doc));
  },
  async pendingGrants(limit){
   const r=await pg.query<{grant_key:string;account_id:string;event_id:string;grant_doc:unknown}>('select grant_key,account_id::text,event_id,grant_doc '+
    'from '+S+'grants where delivered_at is null order by created_at,grant_key limit $1',[Math.max(1,Math.min(500,Math.trunc(limit)||1))]);
   return r.rows.map(x=>({key:x.grant_key,accountId:x.account_id,eventId:x.event_id,grant:json<WorldBossGrantV109>(x.grant_doc)}));
  },
  async markGrantDelivered(key){
   const r=await pg.query<{grant_key:string}>('update '+S+'grants g set delivered_at=now() from '+S+'events e where g.grant_key=$1 and g.delivered_at is null and e.event_id=g.event_id and e.battle_starts_at_ms is null returning g.grant_key',[key]);
   return r.rows.length===1;
  },
  async deliverGrant(key,accountId,delivery){
   if(!UUID.test(accountId)||typeof key!=='string'||!key||key.length>400||typeof delivery!=='function')return fail('invalid_grant_scope');
   return pg.transaction(async tx=>{
    await tx.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
    const r=await tx.query<{event_id:string;grant_doc:unknown;delivered_at:unknown}>('select event_id,grant_doc,delivered_at from '+S+'grants where grant_key=$1 and account_id=$2::uuid for update',[key,accountId]);
    if(r.rows.length!==1)return fail('unknown_grant');
    const g=r.rows[0];if(g.delivered_at!==null)return false;
    const receipt=await delivery({sql:tx,key,accountId,eventId:g.event_id,grant:json<WorldBossGrantV109>(g.grant_doc)});
    if(!receipt||!UUID.test(receipt.characterId)||!Number.isSafeInteger(receipt.gameRevision)||receipt.gameRevision<2)return fail('invalid_delivery_receipt');
    const updated=await tx.query<{grant_key:string}>('update '+S+'grants set delivered_at=now(),delivery_receipt=$3::jsonb where grant_key=$1 and account_id=$2::uuid and delivered_at is null returning grant_key',[key,accountId,JSON.stringify(receipt)]);
    if(updated.rows.length!==1)return fail('grant_delivery_conflict');
    return true;
   });
  },
 };
}
