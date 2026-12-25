import type {WorldBossPersonalFrozenV113} from './world-boss-service-v109';
/**
 * Hidden World Boss V110 — the Postgres implementation of the V109 storage
 * port, on the schema in
 * backend/supabase/migrations/20261224170100_world_boss_runtime_v110.sql.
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
import {WORLD_BOSS_KEPT_ATTEMPTS_V108,createWorldBossEventV108,type WorldBossEventV108,type WorldBossIdV108} from './world-boss-season-v108';
import {WORLD_BOSS_SEASON_EVENTS_V108,type WorldBossRankingRowV108} from './world-boss-rankings-v108';
import type {WorldSigilWalletV108} from './world-boss-sigil-shop-v108';
import type {WorldBossAccountRowV109,WorldBossCampLevelsV109,WorldBossCampTrackV109,WorldBossEventRowV109,WorldBossGrantV109,
 WorldBossStoreV109,WorldBossTxV109} from './world-boss-service-v109';

/** One SQL statement runner; values are always bound, never spliced. */
export interface WorldBossSqlV110{
 query<T extends object>(statement:string,parameters:readonly unknown[]):Promise<{rows:T[]}>;
}
/** Frozen parties, stored when an attempt is reserved. The document is opaque to the store. */
export interface WorldBossPartyStoreV112{
 /** Idempotent: the same digest always holds the same party. */
 put(input:{accountId:string;eventId:string;digest:string;party:unknown}):Promise<void>;
 get(input:{accountId:string;digest:string}):Promise<unknown|null>;
}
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
/** Takes one tonic from the account save inside the reserve transaction; throws when the account holds none. */
export type WorldBossPersonalPortV113=(input:{sql:WorldBossSqlV110;eventId:string;accountId:string;setup:WorldBossPersonalFrozenV113})=>Promise<void>;
export type WorldBossTonicPortV112=(input:{sql:WorldBossSqlV110;eventId:string;accountId:string;itemId:string})=>Promise<void>;
/** Puts one reward into the account save, inside the transaction that marks it delivered. */
export type WorldBossDeliveryPortV112=(input:{sql:WorldBossSqlV110;accountId:string;eventId:string;key:string;grant:WorldBossGrantV109})=>Promise<void>;
/** The first statement of every transaction of an account; throws when the account may not act any more. */
export type WorldBossEnterPortV112=(input:{sql:WorldBossSqlV110;accountId:string})=>Promise<void>;
export interface WorldBossPendingGrantV110{readonly key:string;readonly accountId:string;readonly eventId:string;readonly grant:WorldBossGrantV109;}
export interface WorldBossStorePgV110 extends WorldBossStoreV109{
 readonly rosters:WorldBossPartyStoreV112;
 /** Create an event with a full world pool. Fails if the ID exists. */
 /** `seasonId` groups one rotation of the three bosses for the Season damage board; without it the event is its own season. */
 addEvent(input:WorldBossEventV108&{shopClosesAtMs:number;seasonId?:string}):Promise<void>;
 /**
  * Delete the frozen parties of events that ended more than a day before `nowMs`, and of events that no longer
  * exist. A party is only read to finish a reserved attempt, so one that a reservation still names is kept however
  * old it is. Replays, rankings and rewards are separate records and are not touched. Returns how many were deleted.
  * Runs by itself whenever an event is created; safe to call at any time.
  */
 pruneRosters(nowMs:number):Promise<number>;
 /** The event whose shop window contains `nowMs` (the open event, or the last one until the next begins). */
 currentEventId(nowMs:number):Promise<string|null>;
 /**
  * Earlier events in which this account still has something: an unopened chest, an unfinished attempt, or a standing
  * not yet settled against the event's final health pool. Newest first; `exceptEventId` is the event on screen.
  */
 earlierEventIds(accountId:string,exceptEventId:string|null,nowMs:number):Promise<readonly string[]>;
 /** Sigils the account holds, also when no event is running. */
 walletBalance(accountId:string):Promise<number>;
 /** Rewards of this account that are still waiting to reach its save. */
 waitingGrants(accountId:string):Promise<number>;
 /** Rewards waiting for the reward ledger, oldest first. */
 pendingGrants(limit:number):Promise<readonly WorldBossPendingGrantV110[]>;
 /** Mark one reward delivered. Returns false when it already was. */
 markGrantDelivered(key:string):Promise<boolean>;
 /**
  * Hand every waiting reward of one account to the game, each exactly once: the reward is
  * locked, delivered and marked in ONE transaction, so a crash leaves it either waiting or delivered.
  */
 deliverGrants(accountId:string,deliver:WorldBossDeliveryPortV112,limit?:number):Promise<number>;
}

const S='world_boss_v110.';
interface RankingSqlRow{account_id:string;display_name:string;attempts:number;credited_damage:string;impact:string;
 best_attempt_damage:string;reached_at_ms:string;party:unknown;}
const rankingOf=(x:RankingSqlRow):WorldBossRankingRowV108=>{
 const party=typeof x.party==='string'?JSON.parse(x.party):x.party;
 return {accountId:x.account_id,displayName:x.display_name,attempts:Number(x.attempts),creditedDamage:Number(x.credited_damage),
  impact:Number(x.impact),bestAttemptDamage:Number(x.best_attempt_damage),reachedAtMs:Number(x.reached_at_ms),
  ...(Array.isArray(party)&&party.length?{party:party as WorldBossRankingRowV108['party']}:{})};
};
/*
 * JSON parameters are always written `$n::text::jsonb`, never `$n::jsonb`. The production driver (postgres.js)
 * sees a jsonb parameter, encodes the already-serialised string once more and stores a JSON STRING instead of an
 * object; the embedded test database does not. Through ::text the string arrives as it is and the server parses it.
 * `tests/world-boss-postgres-v110.mjs` refuses a bare `$n::jsonb`; `tests/world-boss-concurrency-pg.mjs` proves the
 * stored shape on a real server.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EVENT=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const MOVED='world_boss_v110_world_moved';
const fail=(code:string):never=>{throw Error('world_boss_v110_'+code);};
const json=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
const whole=(v:unknown,code:string)=>{const n=Number(v);return Number.isSafeInteger(n)?n:fail(code);};
const check=(eventId:string,accountId:string)=>{if(!EVENT.test(eventId)||!UUID.test(accountId))fail('invalid_scope');};
interface EventDbRow{event_id:string;boss_id:WorldBossIdV108;starts_at_ms:string;ends_at_ms:string;shop_closes_at_ms:string;
 world_max_hp:string;remaining_hp:string;revision:string;camp_levels:unknown}

export function createWorldBossStorePgV110(pg:WorldBossPgV110,options:{supplies?:WorldBossSuppliesPortV110;spendTonic?:WorldBossTonicPortV112;reservePersonal?:WorldBossPersonalPortV113;enter?:WorldBossEnterPortV112;maxRetries?:number}={}):WorldBossStorePgV110{
 if(!pg||typeof pg.query!=='function'||typeof pg.transaction!=='function')fail('private_pg_required');
 const retries=options.maxRetries??8;
 const run=<T>(scope:{eventId:string;accountId:string},work:(tx:WorldBossTxV109)=>Promise<T>)=>pg.transaction(async sql=>{
  const {eventId,accountId}=scope;
  await options.enter?.({sql,accountId});
  let readRevision:number|null=null;
  const tx:WorldBossTxV109={
   async account(){
    // A first-time account has no row to lock: create the empty lock row, then lock it.
    await sql.query('insert into '+S+'accounts(event_id,account_id) select $1,$2::uuid where exists'+
     '(select 1 from '+S+'events where event_id=$1) on conflict do nothing',[eventId,accountId]);
    const r=await sql.query<{doc:unknown}>('select doc from '+S+'accounts where event_id=$1 and account_id=$2::uuid for update',[eventId,accountId]);
    return r.rows.length&&r.rows[0].doc!==null?json<WorldBossAccountRowV109>(r.rows[0].doc):null;
   },
   async event(lock=false){
    // "no key": settling attempts queue behind each other, but not behind (or against) the foreign-key check of an account
    // that is new to the event. With a plain "for update" two of them could each hold that check and wait for the other.
    const r=await sql.query<EventDbRow>('select event_id,boss_id,starts_at_ms::text,ends_at_ms::text,shop_closes_at_ms::text,'+
     'world_max_hp::text,remaining_hp::text,revision::text,camp_levels from '+S+'events where event_id=$1'+(lock?' for no key update':''),[eventId]);
    if(!r.rows.length)return null;
    const e=r.rows[0];
    readRevision=whole(e.revision,'corrupt_event');
    return {event:{eventId:e.event_id,bossId:e.boss_id,startsAtMs:whole(e.starts_at_ms,'corrupt_event'),endsAtMs:whole(e.ends_at_ms,'corrupt_event'),
      worldMaxHp:whole(e.world_max_hp,'corrupt_event')},
     world:{eventId:e.event_id,remainingHp:whole(e.remaining_hp,'corrupt_event'),revision:readRevision},
     campLevels:json<WorldBossCampLevelsV109>(e.camp_levels),shopClosesAtMs:whole(e.shop_closes_at_ms,'corrupt_event')} satisfies WorldBossEventRowV109;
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
    await sql.query('insert into '+S+'accounts(event_id,account_id,doc) values($1,$2::uuid,$3::text::jsonb) on conflict(event_id,account_id) '+
     'do update set doc=excluded.doc,updated_at=now()',[eventId,accountId,JSON.stringify(row)]);
   },
   async putWallet(wallet){
    if(wallet.accountId!==accountId||!Number.isSafeInteger(wallet.balance)||wallet.balance<0)return fail('invalid_wallet_write');
    await sql.query('insert into '+S+'wallets(account_id,balance,doc) values($1::uuid,$2,$3::text::jsonb) on conflict(account_id) '+
     'do update set balance=excluded.balance,doc=excluded.doc,updated_at=now()',[accountId,wallet.balance,JSON.stringify(wallet)]);
   },
   async putRanking(row){
    if(row.accountId!==accountId)return fail('invalid_ranking_write');
    await sql.query('insert into '+S+'rankings(event_id,account_id,display_name,attempts,credited_damage,impact,best_attempt_damage,reached_at_ms,party) '+
     'values($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9::text::jsonb) on conflict(event_id,account_id) do update set display_name=excluded.display_name,'+
     'attempts=excluded.attempts,credited_damage=excluded.credited_damage,impact=excluded.impact,'+
     'best_attempt_damage=excluded.best_attempt_damage,reached_at_ms=excluded.reached_at_ms,party=excluded.party',
     [eventId,accountId,row.displayName.slice(0,64)||'Adventurer',row.attempts,row.creditedDamage,row.impact,row.bestAttemptDamage,row.reachedAtMs,
      JSON.stringify(row.party??[])]);
   },
   async putReplay(ordinal,replay){
    await sql.query('insert into '+S+'replays(event_id,account_id,ordinal,replay) values($1,$2::uuid,$3,$4::text::jsonb) '+
     'on conflict(event_id,account_id,ordinal) do update set replay=excluded.replay',[eventId,accountId,ordinal,JSON.stringify(replay)]);
    if(ordinal>WORLD_BOSS_KEPT_ATTEMPTS_V108)await sql.query('delete from '+S+'replays where event_id=$1 and account_id=$2::uuid and ordinal<=$3',
     [eventId,accountId,ordinal-WORLD_BOSS_KEPT_ATTEMPTS_V108]);
   },
   async enqueueGrant(key,grant){
    await sql.query('insert into '+S+'grants(grant_key,account_id,event_id,grant_doc) values($1,$2::uuid,$3,$4::text::jsonb) on conflict do nothing',
     [key,accountId,eventId,JSON.stringify(grant)]);
   },
   async contributeSupplies(track){
    if(!options.supplies)return fail('supplies_unavailable');
    return options.supplies({sql,eventId,accountId,track});
   },
   async reservePersonal(setup){
    if(!options.reservePersonal)return fail('personal_setup_unavailable');
    await options.reservePersonal({sql,eventId,accountId,setup});
   },
   async spendTonic(itemId){
    if(!options.spendTonic)return fail('tonic_unavailable');
    await options.spendTonic({sql,eventId,accountId,itemId});
   },
   async ownedGatheringSlots(bossId){
    // Every gathering piece this account ever received came out of one of its own chests.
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
   const r=await pg.query<RankingSqlRow>('select account_id::text,display_name,attempts,credited_damage::text,impact::text,'+
    'best_attempt_damage::text,reached_at_ms::text,party from '+S+'rankings where event_id=$1',[eventId]);
   return r.rows.map(rankingOf);
  },
  async seasonRankings(eventId){
   if(!EVENT.test(eventId))return fail('invalid_scope');
   // Every event of the same season, one row per account; name and party come from the account's latest attempt.
   const r=await pg.query<RankingSqlRow>('select r.account_id::text,(array_agg(r.display_name order by r.reached_at_ms desc))[1] as display_name,'+
    'sum(r.attempts)::int as attempts,sum(r.credited_damage)::text as credited_damage,sum(r.impact)::text as impact,'+
    'max(r.best_attempt_damage)::text as best_attempt_damage,max(r.reached_at_ms)::text as reached_at_ms,'+
    '(array_agg(r.party order by r.reached_at_ms desc))[1] as party from '+S+'rankings r join '+S+'events e on e.event_id=r.event_id '+
    'where coalesce(e.season_id,e.event_id)=(select coalesce(season_id,event_id) from '+S+'events where event_id=$1) group by r.account_id',[eventId]);
   return r.rows.map(rankingOf);
  },
  async boardPage({eventId,board,viewerAccountId,pageSize}){
   check(eventId,viewerAccountId);
   if((board!=='damage'&&board!=='season')||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>200)return fail('invalid_page');
   // Ranked in the database: only the page, the viewer and the rows around the viewer travel. Same order as
   // rankWorldBossBoardV108: damage, then who got there first, then account id; equal damage shares a rank.
   const source=board==='damage'
    ?'select account_id::text as account_id,display_name,attempts::int as attempts,credited_damage,impact,best_attempt_damage,reached_at_ms,party from '+
     S+'rankings where event_id=$1'
    :'select r.account_id::text as account_id,(array_agg(r.display_name order by r.reached_at_ms desc))[1] as display_name,sum(r.attempts)::int as attempts,'+
     'sum(r.credited_damage) as credited_damage,sum(r.impact) as impact,max(r.best_attempt_damage) as best_attempt_damage,'+
     'max(r.reached_at_ms) as reached_at_ms,(array_agg(r.party order by r.reached_at_ms desc))[1] as party from '+S+'rankings r join '+S+
     'events e on e.event_id=r.event_id where coalesce(e.season_id,e.event_id)=(select coalesce(season_id,event_id) from '+S+
     'events where event_id=$1) group by r.account_id';
   const r=await pg.query<RankingSqlRow&{rank:string;pos:string;total:string}>('with ranked as (select s.*,rank() over (order by s.credited_damage desc) as rank,'+
    'row_number() over (order by s.credited_damage desc,s.reached_at_ms,s.account_id) as pos,count(*) over () as total from ('+source+') s),'+
    'me as (select pos from ranked where account_id=$2) '+
    'select account_id,display_name,attempts,credited_damage::text,impact::text,best_attempt_damage::text,reached_at_ms::text,party,'+
    'rank::text,pos::text,total::text from ranked where pos<=$3 or pos between (select pos from me)-2 and (select pos from me)+2 order by ranked.pos',
    [eventId,viewerAccountId.toLowerCase(),pageSize]);
   const rows=r.rows.map(x=>({...rankingOf(x),rank:Number(x.rank),isViewer:x.account_id===viewerAccountId.toLowerCase(),pos:Number(x.pos)}));
   const strip=({pos:_pos,...row}:typeof rows[number])=>row;
   const total=r.rows.length?Number(r.rows[0].total):0,me=rows.find(row=>row.isViewer);
   return {board,totalRanked:total,top:rows.filter(row=>row.pos<=pageSize).map(strip),viewer:me?strip(me):null,
    aroundViewer:me&&me.pos>pageSize?rows.filter(row=>row.pos>pageSize).map(strip):[],
    viewerTopPercent:me?Math.max(1,Math.ceil(me.rank*100/total)):null};
  },
  async replay(scope){
   check(scope.eventId,scope.accountId);
   const r=await pg.query<{replay:unknown}>('select replay from '+S+'replays where event_id=$1 and account_id=$2::uuid and ordinal=$3',
    [scope.eventId,scope.accountId,scope.ordinal]);
   return r.rows.length?json<unknown>(r.rows[0].replay):null;
  },
  rosters:{
   async put({accountId,eventId,digest,party}){
    check(eventId,accountId);
    if(!/^[a-f0-9]{64}$/.test(digest))return fail('invalid_roster_digest');
    // A refused reservation leaves its frozen party behind; nothing needs one after its event and shop window are long over.
    await pg.query('delete from '+S+"rosters where account_id=$1::uuid and created_at<now()-interval '30 days'",[accountId]);
    await pg.query('insert into '+S+'rosters(account_id,digest,event_id,snapshots) values($1::uuid,$2,$3,$4::text::jsonb) on conflict do nothing',
     [accountId,digest,eventId,JSON.stringify(party)]);
   },
   async get({accountId,digest}){
    if(!UUID.test(accountId)||!/^[a-f0-9]{64}$/.test(digest))return fail('invalid_roster_digest');
    const r=await pg.query<{snapshots:unknown}>('select snapshots from '+S+'rosters where account_id=$1::uuid and digest=$2',[accountId,digest]);
    return r.rows.length?json<unknown>(r.rows[0].snapshots):null;
   },
  },
  async addEvent(input){
   const made=createWorldBossEventV108(input);
   if(!Number.isSafeInteger(input.shopClosesAtMs)||input.shopClosesAtMs<made.event.endsAtMs)return fail('invalid_event');
   if(input.seasonId!==undefined&&!EVENT.test(input.seasonId))return fail('invalid_event');
   // One event at a time, start to shop close: the current event is the one whose window holds "now", so a
   // second window over the same time would hide the first event's shop and chests.
   const clash=await pg.query<{event_id:string}>('select event_id from '+S+'events where starts_at_ms<$2 and shop_closes_at_ms>$1 limit 1',
    [made.event.startsAtMs,input.shopClosesAtMs]);
   if(clash.rows.length)return fail('event_overlaps');
   // A season is one rotation: each boss once. A fourth event or a repeated boss would break the Season board.
   if(input.seasonId!==undefined){
    const season=await pg.query<{boss_id:string}>('select boss_id from '+S+'events where coalesce(season_id,event_id)=$1',[input.seasonId]);
    if(season.rows.length>=WORLD_BOSS_SEASON_EVENTS_V108)return fail('season_full');
    if(season.rows.some(row=>row.boss_id===made.event.bossId))return fail('season_boss_repeated');
   }
   await pg.query('insert into '+S+'events(event_id,boss_id,starts_at_ms,ends_at_ms,shop_closes_at_ms,world_max_hp,remaining_hp,revision,season_id) '+
    'values($1,$2,$3,$4,$5,$6,$7,$8,$9)',[made.event.eventId,made.event.bossId,made.event.startsAtMs,made.event.endsAtMs,input.shopClosesAtMs,
    made.event.worldMaxHp,made.world.remainingHp,made.world.revision,input.seasonId??null]);
   // Creating the next event is the moment the previous one is over: clear its frozen parties.
   await this.pruneRosters(Date.now());
  },
  async pruneRosters(nowMs){
   if(!Number.isSafeInteger(nowMs)||nowMs<0)return fail('invalid_time');
   const r=await pg.query<{n:string}>('with gone as (delete from '+S+'rosters r where '+
    '(not exists(select 1 from '+S+'events e where e.event_id=r.event_id) or '+
    'exists(select 1 from '+S+'events e where e.event_id=r.event_id and e.ends_at_ms<$1::bigint-86400000)) and '+
    'not exists(select 1 from '+S+"accounts a where a.account_id=r.account_id and a.event_id=r.event_id and a.doc#>>'{reservation,roster,digest}'=r.digest) "+
    'returning 1) select count(*)::text as n from gone',[nowMs]);
   return Number(r.rows[0]?.n??0);
  },
  async currentEventId(nowMs){
   const r=await pg.query<{event_id:string}>('select event_id from '+S+'events where starts_at_ms<=$1 and shop_closes_at_ms>$1 '+
    'order by starts_at_ms desc limit 1',[nowMs]);
   return r.rows.length?r.rows[0].event_id:null;
  },
  async earlierEventIds(accountId,exceptEventId,nowMs){
   if(!UUID.test(accountId)||!Number.isSafeInteger(nowMs))return fail('invalid_scope');
   const r=await pg.query<{event_id:string}>('select a.event_id from '+S+'accounts a join '+S+'events e on e.event_id=a.event_id '+
    "where a.account_id=$1::uuid and a.doc is not null and a.event_id<>$2 and e.ends_at_ms<=$3 and (jsonb_typeof(a.doc->'reservation')='object' or "+
    "(a.doc->>'closedRevision') is distinct from e.revision::text or jsonb_path_exists(a.doc,'$.account.chests[*] ? (@.opened == false)')) "+
    'order by e.starts_at_ms desc limit 20',[accountId,exceptEventId??'',nowMs]);
   return r.rows.map(row=>row.event_id);
  },
  async walletBalance(accountId){
   if(!UUID.test(accountId))return fail('invalid_scope');
   const r=await pg.query<{balance:string}>('select balance::text from '+S+'wallets where account_id=$1::uuid',[accountId]);
   return r.rows.length?whole(r.rows[0].balance,'corrupt_wallet'):0;
  },
  async waitingGrants(accountId){
   if(!UUID.test(accountId))return fail('invalid_scope');
   const r=await pg.query<{n:string}>('select count(*)::text as n from '+S+'grants where account_id=$1::uuid and delivered_at is null',[accountId]);
   return Number(r.rows[0]?.n??0);
  },
  async pendingGrants(limit){
   const r=await pg.query<{grant_key:string;account_id:string;event_id:string;grant_doc:unknown}>('select grant_key,account_id::text,event_id,grant_doc '+
    'from '+S+'grants where delivered_at is null order by created_at,grant_key limit $1',[Math.max(1,Math.min(500,Math.trunc(limit)||1))]);
   return r.rows.map(x=>({key:x.grant_key,accountId:x.account_id,eventId:x.event_id,grant:json<WorldBossGrantV109>(x.grant_doc)}));
  },
  async markGrantDelivered(key){
   const r=await pg.query<{grant_key:string}>('update '+S+'grants set delivered_at=now() where grant_key=$1 and delivered_at is null returning grant_key',[key]);
   return r.rows.length===1;
  },
  async deliverGrants(accountId,deliver,limit=50){
   if(!UUID.test(accountId)||typeof deliver!=='function')return fail('invalid_scope');
   let delivered=0;
   // A reward that cannot be delivered right now is left queued and stepped over, so it never holds back the ones behind it.
   const failed:string[]=[];
   for(let i=0;i<Math.max(1,Math.min(200,Math.trunc(limit)||1));i++){
    let current:string|null=null;
    const done=await pg.transaction(async sql=>{
     await options.enter?.({sql,accountId});
     // SKIP LOCKED: a second request of the same account never waits on, or repeats, a reward in flight.
     const r=await sql.query<{grant_key:string;event_id:string;grant_doc:unknown}>('select grant_key,event_id,grant_doc from '+S+'grants '+
      'where account_id=$1::uuid and delivered_at is null and not (grant_key = any($2::text[])) order by created_at,grant_key limit 1 for update skip locked',[accountId,failed]);
     if(!r.rows.length)return false;
     const row=r.rows[0];
     current=row.grant_key;
     await deliver({sql,accountId,eventId:row.event_id,key:row.grant_key,grant:json<WorldBossGrantV109>(row.grant_doc)});
     await sql.query('update '+S+'grants set delivered_at=now() where grant_key=$1',[row.grant_key]);
     return true;
    }).catch((error:unknown)=>{
     if(current===null)throw error;
     failed.push(current as string);
     console.error('world_boss_grant_not_delivered',current,error instanceof Error?error.message:String(error));
     return null;
    });
    if(done===null)continue;
    if(!done)break;
    delivered++;
   }
   return delivered;
  },
 };
}
