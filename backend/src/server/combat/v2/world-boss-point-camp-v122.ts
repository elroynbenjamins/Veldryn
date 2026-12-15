/** V122 review-only point camp store. No live route or worker. One event
 * row owns all community counters; per-account totals and request receipts
 * are separate relational records, not an unbounded JSON request array.
 * Both currencies, material consumption and milestones commit together.
 */
import type {WorldBossPgV110} from './world-boss-store-pg-v110';
import type {WorldBossSqlV110} from './world-boss-roster-live-v110';
import type {WorldBossAccountRowV109,WorldBossCampTrackV109} from './world-boss-service-v109';
import {createWorldBossEventV108,newWorldBossAccountEventV108,syncWorldBossAccountV108,type WorldBossEventV108,type WorldBossIdV108} from './world-boss-season-v108';
import {creditWorldSigilsV108,newWorldSigilWalletV108,type WorldSigilWalletV108} from './world-boss-sigil-shop-v108';
import {WORLD_BOSS_CONTRIBUTION_VERSION_V121,CONTRIBUTION_TRACKS_V121,campGoalsForPopulationV121,campTierV121,campBonusesV121,campResourcesV121,
 quoteCampContributionV121,personalDonationPremiumV121,personalDonationSigilsV121,campPersonalCatchupAvailableV148,campCanAcceptDonationV148,type CampGoalsV121,type CampCountsV121,type CampTierV121} from './world-boss-contribution-policy-v121';

const S='world_boss_v110.';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EVENT=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const REQUEST=/^[A-Za-z0-9][A-Za-z0-9:._-]{7,127}$/;
const fail=(code:string):never=>{throw Error('world_boss_v110_'+code);};
const whole=(v:unknown,min=0)=>{const n=typeof v==='string'&&/^\d+$/.test(v)?Number(v):v;
 if(typeof n!=='number'||!Number.isSafeInteger(n)||n<min)return fail('invalid_point_camp_data');return n;};
const json=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
const empty=():CampCountsV121=>({fortifications:0,fieldProvisions:0,siegecraft:0});
type Quote=ReturnType<typeof quoteCampContributionV121>;
export interface PointCampDebitReceiptV122{
 characterId:string;gameRevision:number;premiumBefore:number;premiumAfter:number;
}
export type PointCampDebitV122=(input:{sql:WorldBossSqlV110;accountId:string;quote:Quote})=>Promise<PointCampDebitReceiptV122>;
export type PointCampAccountReadV131=(input:{sql:WorldBossSqlV110;accountId:string;itemIds:readonly string[]})=>Promise<{premiumBalance:number;inventory:Readonly<Record<string,number>>}>;
type Command={eventId:string;accountId:string;requestId:string;track:WorldBossCampTrackV109;itemId:string;quantity:number};
export interface PointCampReceiptV122 extends PointCampDebitReceiptV122{
 requestId:string;quote:Quote;premiumAwarded:number;sigilsAwarded:number;atMs:number;
}
interface EventRow{
 event_id:string;boss_id:WorldBossIdV108;starts_at_ms:string;battle_starts_at_ms:string;ends_at_ms:string;
 shop_closes_at_ms:string;world_max_hp:string;remaining_hp:string;revision:string;
 camp_recipe_version:string;point_goals:unknown;point_counts:unknown;
}
const eventSql='select event_id,boss_id,starts_at_ms::text,battle_starts_at_ms::text,ends_at_ms::text,shop_closes_at_ms::text,world_max_hp::text,remaining_hp::text,revision::text,camp_recipe_version,point_goals,point_counts from '+S+'events where event_id=$1';
function eventView(e:EventRow){
 if(!e||e.camp_recipe_version!==WORLD_BOSS_CONTRIBUTION_VERSION_V121)return fail('point_camp_unavailable');
 const goals=json<CampGoalsV121>(e.point_goals),counts=json<CampCountsV121>(e.point_counts);
 if(!counts||Object.keys(counts).length!==3)return fail('invalid_point_camp_data');
 const levels=Object.fromEntries(CONTRIBUTION_TRACKS_V121.map(t=>[t,campTierV121(counts[t],goals)])) as Record<WorldBossCampTrackV109,CampTierV121>;
 return {goals,counts,levels,bonuses:campBonusesV121(levels)};
}
const clock=async(sql:WorldBossSqlV110)=>whole((await sql.query<{now_ms:string}>('select floor(extract(epoch from clock_timestamp())*1000)::bigint::text as now_ms',[])).rows[0]?.now_ms);
const checkScope=(e:string,a:string)=>{if(!EVENT.test(e)||!UUID.test(a))return fail('invalid_scope');};
export function createWorldBossPointCampPgV122(pg:WorldBossPgV110,debit:PointCampDebitV122){
 if(!pg||typeof pg.transaction!=='function'||typeof debit!=='function')return fail('point_camp_unavailable');
 return {
  /** Operator-only provisioning. The old bundle mode cannot be converted in
   * place. Never call for a live event until five-tier battle integration. */
  async provision(input:WorldBossEventV108&{battleStartsAtMs:number;shopClosesAtMs:number;expectedContributors:number}){
   const {event:e}=createWorldBossEventV108(input),goals=campGoalsForPopulationV121(input.expectedContributors);
   if(e.battleStartsAtMs!==e.startsAtMs+432000000||e.endsAtMs!==e.startsAtMs+604800000||input.shopClosesAtMs!==e.startsAtMs+1209600000)return fail('invalid_event');
   const args=[e.eventId,e.bossId,e.startsAtMs,e.battleStartsAtMs,e.endsAtMs,input.shopClosesAtMs,e.worldMaxHp,WORLD_BOSS_CONTRIBUTION_VERSION_V121,JSON.stringify(goals)];
   await pg.transaction(async tx=>{
    await tx.query('insert into '+S+'events(event_id,boss_id,starts_at_ms,battle_starts_at_ms,ends_at_ms,shop_closes_at_ms,world_max_hp,remaining_hp,camp_recipe_version,point_goals,point_counts) values($1,$2,$3,$4,$5,$6,$7,$7,$8,$9::jsonb,$10::jsonb) on conflict(event_id) do nothing',[...args,JSON.stringify(empty())]);
    const r=await tx.query<{event_id:string}>('select event_id from '+S+'events where event_id=$1 and boss_id=$2 and starts_at_ms=$3 and battle_starts_at_ms=$4 and ends_at_ms=$5 and shop_closes_at_ms=$6 and world_max_hp=$7 and camp_recipe_version=$8 and point_goals=$9::jsonb for update',args);
    if(r.rows.length!==1)return fail('scheduled_event_conflict');
   });
  },
  async donate(cmd:Command):Promise<{receipt:PointCampReceiptV122;repeated:boolean}>{
   checkScope(cmd.eventId,cmd.accountId);
   if(!REQUEST.test(cmd.requestId)||!CONTRIBUTION_TRACKS_V121.includes(cmd.track)||typeof cmd.itemId!=='string'||!Number.isSafeInteger(cmd.quantity)||cmd.quantity<1||cmd.quantity>1000000)return fail('invalid_contribution_request');
   return pg.transaction(async tx=>{
    const {eventId,accountId,requestId}=cmd;
    await tx.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
    await tx.query('insert into '+S+'accounts(event_id,account_id) select $1,$2::uuid where exists(select 1 from '+S+'events where event_id=$1 and camp_recipe_version=$3) on conflict do nothing',[eventId,accountId,WORLD_BOSS_CONTRIBUTION_VERSION_V121]);
    const row=(await tx.query<{doc:unknown}>('select doc from '+S+'accounts where event_id=$1 and account_id=$2::uuid for update',[eventId,accountId])).rows[0];
    if(!row)return fail('point_camp_unavailable');
    const previous=(await tx.query<{receipt:unknown}>('select receipt from '+S+'point_donations where event_id=$1 and account_id=$2::uuid and request_id=$3',[eventId,accountId,requestId])).rows[0];
    if(previous){
     const receipt=json<PointCampReceiptV122>(previous.receipt),q=receipt.quote;
     if(q.track!==cmd.track||q.itemId!==cmd.itemId||q.requestedQuantity!==cmd.quantity)return fail('request_reused');
     return {receipt,repeated:true};
    }
    const e=(await tx.query<EventRow>(eventSql+' for update',[eventId])).rows[0],view=eventView(e),now=await clock(tx);
    if(now<whole(e.starts_at_ms)||now>=whole(e.battle_starts_at_ms))return fail('event_closed');
    const p=(await tx.query<{points:string;donations:string}>('select points::text,donations::text from '+S+'point_contributors where event_id=$1 and account_id=$2::uuid',[eventId,accountId])).rows[0];
    const before=whole(p?.points??0),donations=whole(p?.donations??0);
    const quote=quoteCampContributionV121({bossId:e.boss_id,track:cmd.track,itemId:cmd.itemId,quantity:cmd.quantity,
     goals:view.goals,communityPoints:view.counts[cmd.track],personalPoints:before,
     personalCatchup:campPersonalCatchupAvailableV148(view.counts,view.goals,before)});
    const premiumAwarded=quote.premiumAwards.reduce((n,a)=>n+a.premiumCurrency,0),sigilsAwarded=quote.sigilAwards.reduce((n,a)=>n+a.sigils,0);
    const paid=await debit({sql:tx,accountId,quote});
    if(!paid||!UUID.test(paid.characterId)||whole(paid.gameRevision,2)!==paid.gameRevision||
     whole(paid.premiumAfter)-whole(paid.premiumBefore)!==premiumAwarded)return fail('invalid_point_debit_receipt');
    const counts={...view.counts,[cmd.track]:quote.communityPoints},levels={...view.levels,[cmd.track]:quote.tierAfter};
    const event:WorldBossEventV108={eventId,bossId:e.boss_id,startsAtMs:whole(e.starts_at_ms),battleStartsAtMs:whole(e.battle_starts_at_ms),endsAtMs:whole(e.ends_at_ms),worldMaxHp:whole(e.world_max_hp,1)};
    const current:WorldBossAccountRowV109=row.doc===null?{account:newWorldBossAccountEventV108(event,accountId),reservation:null,attacks:[],donationRequests:[],chestReceipts:[]}:json<WorldBossAccountRowV109>(row.doc);
    if(current.account.accountId!==accountId||current.account.eventId!==eventId||current.account.donations!==donations||current.donationRequests.length||current.reservation||current.account.attempts.length)return fail('mixed_camp_authority');
    const sigils=[...current.account.sigils];
    for(const a of quote.sigilAwards){
     if(sigils.some(s=>s.key===a.key))return fail('point_sigil_already_credited');
     sigils.push({key:a.key,sigils:a.sigils,atMs:now});
    }
    const account=syncWorldBossAccountV108({event,world:{eventId,remainingHp:whole(e.remaining_hp),revision:whole(e.revision)},account:{...current.account,donations:donations+1,sigils},
     camp:{tracksAtLeastTier1:CONTRIBUTION_TRACKS_V121.filter(t=>levels[t]>=1).length},nowMs:now});
    // Personal-only catch-up never changes world state or battle snapshot.
    if(quote.communityPointsAdded>0)await tx.query('update '+S+'events set point_counts=$2::jsonb,revision=revision+1 where event_id=$1',[eventId,JSON.stringify(counts)]);
    await tx.query('insert into '+S+'point_contributors(event_id,account_id,points,donations) values($1,$2::uuid,$3,$4) on conflict(event_id,account_id) do update set points=excluded.points,donations=excluded.donations',[eventId,accountId,quote.personalPoints,donations+1]);
    await tx.query('update '+S+'accounts set doc=$3::jsonb,updated_at=now() where event_id=$1 and account_id=$2::uuid',[eventId,accountId,JSON.stringify({...current,account})]);
    // Existing World Sigils wallet, not the premium balance.
    if(sigilsAwarded){
     await tx.query("insert into "+S+"wallets(account_id,balance,doc) values($1::uuid,0,'null'::jsonb) on conflict do nothing",[accountId]);
     const w=(await tx.query<{doc:unknown}>('select doc from '+S+'wallets where account_id=$1::uuid for update',[accountId])).rows[0];
     let wallet=json<WorldSigilWalletV108|null>(w?.doc)??newWorldSigilWalletV108(accountId);
     if(wallet.accountId!==accountId)return fail('invalid_wallet');
     for(const a of quote.sigilAwards)wallet=creditWorldSigilsV108(wallet,eventId+':'+a.key,a.sigils);
     await tx.query('update '+S+'wallets set balance=$2,doc=$3::jsonb,updated_at=now() where account_id=$1::uuid',[accountId,wallet.balance,JSON.stringify(wallet)]);
    }
    const receipt:PointCampReceiptV122={...paid,requestId,quote,premiumAwarded,sigilsAwarded,atMs:now};
    await tx.query('insert into '+S+'point_donations(event_id,account_id,request_id,receipt) values($1,$2::uuid,$3,$4::jsonb)',[eventId,accountId,requestId,JSON.stringify(receipt)]);
    return {receipt,repeated:false};
   });
  },
  /** Prestige only. Bounded top list and viewer rank from a single SQL
   * statement; no account IDs are returned outside the trusted name resolver.
   * Equal point totals use stable account ordering, not a random rank. */
  async rankings(eventId:string,accountId:string,limit=10,displayName:(id:string)=>Promise<string>=async()=> 'Adventurer'){
   checkScope(eventId,accountId);
   if(!Number.isSafeInteger(limit)||limit<1||limit>50)return fail('invalid_rankings_limit');
   const data=await pg.transaction(async tx=>{
    const e=(await tx.query<EventRow>(eventSql,[eventId])).rows[0];eventView(e);
    const r=await tx.query<{kind:'top'|'viewer'|'total';account_id:string|null;points:string;rank:string}>(`
     with top_rows as (
      select account_id,points,row_number() over(order by points desc,account_id) as rank
      from world_boss_v110.point_contributors where event_id=$1
      order by points desc,account_id limit $3
     ), viewer as (
      select p.account_id,p.points,1+(select count(*) from world_boss_v110.point_contributors q
       where q.event_id=p.event_id and (q.points>p.points or (q.points=p.points and q.account_id<p.account_id))) as rank
      from world_boss_v110.point_contributors p where p.event_id=$1 and p.account_id=$2::uuid
     )
     select 'top' as kind,account_id::text,points::text,rank::text from top_rows
     union all select 'viewer',account_id::text,points::text,rank::text from viewer
     union all select 'total',null,count(*)::text,'0' from world_boss_v110.point_contributors where event_id=$1
    `,[eventId,accountId,limit]);
    return r.rows;
   });
   const top=data.filter(r=>r.kind==='top').sort((a,b)=>whole(a.rank)-whole(b.rank));
   const personal=data.find(r=>r.kind==='viewer'),total=data.find(r=>r.kind==='total');
   const names=await Promise.all(top.map(async r=>{
    if(r.account_id===accountId)return 'You';
    if(!r.account_id||!UUID.test(r.account_id))return fail('invalid_rankings_row');
    // Resolver must honor profile privacy. Refuse raw internal IDs as names.
    const value=await displayName(r.account_id);
    const safe=typeof value==='string'?value.trim().replace(/[\x00-\x1f\x7f]/g,'').slice(0,64):'';
    return safe&&!UUID.test(safe)?safe:'Adventurer';
   }));
   return {eventId,totalContributors:whole(total?.points),top:top.map((r,i)=>({rank:whole(r.rank,1),points:whole(r.points,1),
    displayName:names[i],isViewer:r.account_id===accountId})),viewer:personal?{rank:whole(personal.rank,1),points:whole(personal.points,1)}:null};
  },
  /** Read shared progress and personal reward entitlement. No writes. */
  async overview(eventId:string,accountId:string,readAccount?:PointCampAccountReadV131){
   checkScope(eventId,accountId);
   return pg.transaction(async tx=>{
    if(readAccount)await tx.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
    const e=(await tx.query<EventRow>(eventSql+' for share',[eventId])).rows[0],view=eventView(e);
    const p=(await tx.query<{points:string;donations:string}>('select points::text,donations::text from '+S+'point_contributors where event_id=$1 and account_id=$2::uuid',[eventId,accountId])).rows[0];
    const contributors=(await tx.query<{n:string}>('select count(*)::text as n from '+S+'point_contributors where event_id=$1',[eventId])).rows[0];
    const points=whole(p?.points??0),now=await clock(tx);
    const resources=Object.fromEntries(CONTRIBUTION_TRACKS_V121.map(t=>[t,campResourcesV121(e.boss_id,t)])) as Record<WorldBossCampTrackV109,readonly import('./world-boss-contribution-policy-v121').CampResourceV121[]>;
    const itemIds=[...new Set(Object.values(resources).flatMap(rows=>rows.map(r=>r.itemId)))];
    const account=readAccount?await readAccount({sql:tx,accountId,itemIds}):null;
    let privateView:{premiumBalance:number;sigilBalance:number;inventory:Record<string,number>}|null=null;
    if(account){
     const w=(await tx.query<{balance:string}>('select balance::text from '+S+'wallets where account_id=$1::uuid',[accountId])).rows[0];
     privateView={premiumBalance:whole(account.premiumBalance),sigilBalance:whole(w?.balance??0),
      inventory:Object.fromEntries(itemIds.map(id=>[id,whole(account.inventory[id]??0)]))};
    }
    const startsAtMs=whole(e.starts_at_ms),battleStartsAtMs=whole(e.battle_starts_at_ms),endsAtMs=whole(e.ends_at_ms),shopClosesAtMs=whole(e.shop_closes_at_ms);
    const phase=now<startsAtMs?'upcoming':now<battleStartsAtMs?'preparation':now<endsAtMs?'raid':now<shopClosesAtMs?'cooldown':'expired';
    return {eventId,bossId:e.boss_id,...view,contributors:whole(contributors?.n),personalPoints:points,
     startsAtMs,battleStartsAtMs,endsAtMs,shopClosesAtMs,phase,serverNowMs:now,privateView,
     personalDonations:whole(p?.donations??0),premiumEarned:personalDonationPremiumV121(points),sigilsEarned:personalDonationSigilsV121(points),
     canDonate:phase==='preparation'&&campCanAcceptDonationV148(view.counts,view.goals,points),
     resources};
   });
  },
 };
}
