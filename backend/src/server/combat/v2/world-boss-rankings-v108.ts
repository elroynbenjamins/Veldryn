/**
 * Hidden World Boss V108 — per-event rankings shown inside the World Boss
 * screen. Independent of the global Rankings feature.
 *
 * Two boards:
 *  - `damage`: total credited damage of the account's attempts on this boss.
 *  - `season`: the same total added up over one rotation of the three bosses.
 *    It starts again with every new rotation. The store hands in rows that
 *    are already summed per account.
 * Every account brings at least two characters, so there is no board that
 * evens out party size. Each row carries the party of its latest attempt.
 *
 * Ranks are standard competition ranks over settled attempts only. Ties go to
 * whoever reached the score first, then to the lower account ID, so the order
 * is total and reproducible. Rankings are prestige only: they pay nothing.
 */
import {WORLD_BOSS_IMPACT_CAP_V108} from './world-boss-balance-v108';
import {WORLD_BOSS_TEST_ATTEMPTS_MAX_V108,type WorldBossIdV108} from './world-boss-season-v108';

export const WORLD_BOSS_RANKINGS_V108_LIVE=false as const;
export const WORLD_BOSS_RANKINGS_PAY_REWARDS_V108=false as const;
export const WORLD_BOSS_RANKINGS_PAGE_V108=50 as const;
export type WorldBossBoardV108='damage'|'season';
export const WORLD_BOSS_SEASON_EVENTS_V108=3 as const;
/** One character of the party an account last attacked with, shown when a row is opened. */
export interface WorldBossRankingFighterV108{readonly classId:string;readonly level:number;}
export interface WorldBossRankingRowV108{
 readonly accountId:string;readonly displayName:string;
 readonly attempts:number;
 readonly creditedDamage:number;readonly impact:number;
 readonly bestAttemptDamage:number;
 /** When the account's current score was reached (its last settled attempt). */
 readonly reachedAtMs:number;
 readonly party?:readonly WorldBossRankingFighterV108[];
}
export interface WorldBossRankedRowV108 extends WorldBossRankingRowV108{readonly rank:number;readonly isViewer:boolean;}
const ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const fail=(code:string):never=>{throw Error('world_boss_rankings_v108_'+code);};
const score=(row:WorldBossRankingRowV108)=>row.creditedDamage;
function validate(rows:readonly WorldBossRankingRowV108[],events:number){
 if(!Array.isArray(rows)||rows.length>1_000_000)fail('invalid_rows');
 const seen=new Set<string>();
 for(const r of rows){
  if(!r||!ID.test(r.accountId)||seen.has(r.accountId)||typeof r.displayName!=='string'||r.displayName.length<1||r.displayName.length>24||
   !Number.isSafeInteger(r.attempts)||r.attempts<0||r.attempts>WORLD_BOSS_TEST_ATTEMPTS_MAX_V108*events||!Number.isSafeInteger(r.creditedDamage)||r.creditedDamage<0||
   !Number.isFinite(r.impact)||r.impact<0||r.impact>WORLD_BOSS_IMPACT_CAP_V108*r.attempts+1e-9||!Number.isSafeInteger(r.bestAttemptDamage)||r.bestAttemptDamage<0||
   r.bestAttemptDamage>r.creditedDamage||!Number.isSafeInteger(r.reachedAtMs)||r.reachedAtMs<0||
   (r.party!==undefined&&(!Array.isArray(r.party)||r.party.length>5||r.party.some(f=>!f||!/^[A-Z][A-Z0-9_]{1,31}$/.test(f.classId)||
    !Number.isSafeInteger(f.level)||f.level<1||f.level>999))))fail('invalid_row');
  seen.add(r.accountId);
 }
}
/** Ordered board. Accounts without a settled attempt are not ranked. */
export function rankWorldBossBoardV108(rows:readonly WorldBossRankingRowV108[],board:WorldBossBoardV108,viewerAccountId:string|null=null):WorldBossRankedRowV108[]{
 if(board!=='damage'&&board!=='season')fail('invalid_board');
 validate(rows,board==='season'?WORLD_BOSS_SEASON_EVENTS_V108:1);
 const ordered=rows.filter(r=>r.attempts>=1).sort((a,b)=>score(b)-score(a)||a.reachedAtMs-b.reachedAtMs||
  (a.accountId<b.accountId?-1:a.accountId>b.accountId?1:0));
 let rank=0,last=-1;
 return ordered.map((row,i)=>{
  const s=score(row);
  if(s!==last){rank=i+1;last=s;}
  return {...row,rank,isViewer:row.accountId===viewerAccountId};
 });
}
export interface WorldBossBoardViewV108{
 readonly board:WorldBossBoardV108;readonly totalRanked:number;
 readonly top:readonly WorldBossRankedRowV108[];
 /** The viewer's own row, also when outside the visible page; null until their first attempt settles. */
 readonly viewer:WorldBossRankedRowV108|null;
 /** Rows directly around the viewer when they are outside the page. */
 readonly aroundViewer:readonly WorldBossRankedRowV108[];
 /** "Top N%" of ranked accounts, rounded up; null without a viewer rank. */
 readonly viewerTopPercent:number|null;
}
export function worldBossBoardViewV108(rows:readonly WorldBossRankingRowV108[],board:WorldBossBoardV108,
 viewerAccountId:string|null,pageSize:number=WORLD_BOSS_RANKINGS_PAGE_V108):WorldBossBoardViewV108{
 if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>200)fail('invalid_page');
 const ranked=rankWorldBossBoardV108(rows,board,viewerAccountId);
 const index=ranked.findIndex(r=>r.isViewer),viewer=index<0?null:ranked[index];
 return {board,totalRanked:ranked.length,top:ranked.slice(0,pageSize),viewer,
  aroundViewer:index>=pageSize?ranked.slice(Math.max(pageSize,index-2),index+3):[],
  viewerTopPercent:viewer?Math.max(1,Math.ceil(viewer.rank*100/ranked.length)):null};
}
/** Frozen result of a finished event, kept for the "Past events" list. */
export interface WorldBossPastEventV108{
 readonly eventId:string;readonly bossId:WorldBossIdV108;readonly endedAtMs:number;readonly defeated:boolean;
 readonly participants:number;readonly communityDamage:number;
 readonly podium:{readonly damage:readonly WorldBossRankedRowV108[]};
 readonly viewer:{readonly damage:WorldBossRankedRowV108|null};
}
export function archiveWorldBossEventV108(input:{eventId:string;bossId:WorldBossIdV108;endedAtMs:number;defeated:boolean;
 rows:readonly WorldBossRankingRowV108[];viewerAccountId:string|null}):WorldBossPastEventV108{
 const damage=worldBossBoardViewV108(input.rows,'damage',input.viewerAccountId,3);
 if(!ID.test(input.eventId)||!Number.isSafeInteger(input.endedAtMs)||input.endedAtMs<0)fail('invalid_event');
 return {eventId:input.eventId,bossId:input.bossId,endedAtMs:input.endedAtMs,defeated:input.defeated===true,
  participants:damage.totalRanked,communityDamage:input.rows.reduce((n,r)=>n+r.creditedDamage,0),
  podium:{damage:damage.top},viewer:{damage:damage.viewer}};
}
