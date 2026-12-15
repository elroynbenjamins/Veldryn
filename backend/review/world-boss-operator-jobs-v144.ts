/** V144 operator-owned bounded job callbacks. No timers, cron registration,
 * public route or production access. The caller must enforce trusted
 * operator identity and explicitly enable scheduling after staging QA.
 */
import type {WorldBossPgV110} from '../src/server/combat/v2/world-boss-store-pg-v110';
import type {WorldBossIdV108} from '../src/server/combat/v2/world-boss-season-v108';
import {worldBossRotationAtV50,worldBossRotationForCycleV50} from '../src/server/combat/world-boss-weekend-v22';
import {worldBossScheduledEventV112,type WorldBossScheduledEventV112} from '../src/server/combat/v2/world-boss-release-cycle-v112';
import {campGoalsForPopulationV121,firstWorldBossHpTargetV121,WORLD_BOSS_CONTRIBUTION_VERSION_V121} from '../src/server/combat/v2/world-boss-contribution-policy-v121';
export const WORLD_BOSS_OPERATOR_JOBS_V144_LIVE=false as const;
const DAY=86400000;
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
export interface WorldBossJobCalendarV144{
 launchMondayUtcMs:number;
 worldMaxHp:Readonly<Record<WorldBossIdV108,number>>;
 expectedContributors:number;
 firstCycleForecastDamage:number;
}
type Drain=()=>Promise<{selected:number;delivered:number;repeated:number;deferred:number;blocked:number;metadataFailed:number;faultReportingFailed:number}>;
async function dbClock(pg:WorldBossPgV110){
 const r=await pg.query<{now_ms:string}>('select floor(extract(epoch from clock_timestamp())*1000)::bigint::text as now_ms',[]);
 const now=Number(r.rows[0]?.now_ms);
 if(r.rows.length!==1||!Number.isSafeInteger(now)||now<0)return fail('invalid_clock');
 return now;
}
export function createWorldBossOperatorJobsV144(deps:{
 enabled:boolean;pg:WorldBossPgV110;calendar:WorldBossJobCalendarV144;
 provision:(index:number)=>Promise<WorldBossScheduledEventV112>;
 drain:Drain;requireOperatorAuthority:()=>Promise<void>;
}){
 // Freeze this process's policy. Changing a provisioned cycle's policy
 // requires an operator review, never a tick that overwrites its counters.
 const c={...deps.calendar,worldMaxHp:{...deps.calendar.worldMaxHp}};
 worldBossRotationForCycleV50(c.launchMondayUtcMs,0);
 const goals=campGoalsForPopulationV121(c.expectedContributors);
 const firstHp=firstWorldBossHpTargetV121(c.firstCycleForecastDamage);
 const expected=(index:number)=>{
  const hp=index===0?{...c.worldMaxHp,hollowroot:firstHp}:c.worldMaxHp;
  return worldBossScheduledEventV112(c.launchMondayUtcMs,index,hp);
 };
 const requireEnabled=async()=>{
  if(deps.enabled!==true)return fail('operator_jobs_disabled');
  await deps.requireOperatorAuthority();
 };
 let calendarBusy=false,rewardBusy=false;
 async function checkExisting(event:WorldBossScheduledEventV112){
  const r=await deps.pg.query<{matches:boolean}>(
   `select (boss_id=$2 and starts_at_ms=$3 and battle_starts_at_ms=$4 and ends_at_ms=$5
    and shop_closes_at_ms=$6 and world_max_hp=$7 and camp_recipe_version=$8
    and point_goals=$9::jsonb) is true as matches
    from world_boss_v110.events where event_id=$1`,
   [event.eventId,event.bossId,event.startsAtMs,event.battleStartsAtMs,event.endsAtMs,event.shopClosesAtMs,event.worldMaxHp,WORLD_BOSS_CONTRIBUTION_VERSION_V121,JSON.stringify(goals)]);
  if(r.rows.length>1)return fail('scheduled_event_conflict');
  return r.rows.length===0?'missing':r.rows[0].matches===true?'present':'conflict';
 }
 return {
  /** Check only the current cycle and the immediately following cycle when
   * within a day of launch. No replay/backfill of missed historical events. */
  async calendarTick(){
   await requireEnabled();
   if(calendarBusy)return fail('calendar_job_busy');
   calendarBusy=true;
   try{
    const now=await dbClock(deps.pg),current=worldBossRotationAtV50(c.launchMondayUtcMs,now);
    const indices:number[]=[];
    if(now>=current.startsAtUtcMs-DAY)indices.push(current.index);
    if(now>=current.cycleEndsAtUtcMs-DAY)indices.push(current.index+1);
    const results:{index:number;eventId:string;status:'present'|'provisioned'|'missed_preparation'|'policy_conflict'}[]=[];
    for(const index of indices){
     const event=expected(index),existing=await checkExisting(event);
     if(existing==='conflict'){results.push({index,eventId:event.eventId,status:'policy_conflict'});continue;}
     if(existing==='present'){results.push({index,eventId:event.eventId,status:'present'});continue;}
     // Don't create an event with no preparation left. An operator must
     // review the missed cycle; reward draining continues independently.
     if(now>=event.battleStartsAtMs){results.push({index,eventId:event.eventId,status:'missed_preparation'});continue;}
     // Refresh the clock immediately before provisioning to avoid a late
     // creation after a slow read; the host must validate clock races.
     if(await dbClock(deps.pg)>=event.battleStartsAtMs){results.push({index,eventId:event.eventId,status:'missed_preparation'});continue;}
     await deps.provision(index);
     if(await checkExisting(event)!=='present')return fail('scheduled_event_readback_failed');
     results.push({index,eventId:event.eventId,status:'provisioned'});
    }
    return {serverNowMs:now,results,healthy:results.every(r=>r.status==='present'||r.status==='provisioned')};
   }finally{calendarBusy=false;}
  },
  async rewardTick(){
   await requireEnabled();
   if(rewardBusy)return fail('reward_worker_busy');
   rewardBusy=true;
   try{return await deps.drain();}finally{rewardBusy=false;}
  },
  /** Read-only aggregate diagnostics; no account IDs, grant keys or payloads. */
  async health(){
   await deps.requireOperatorAuthority();
   const r=await deps.pg.query<{pending:string;due:string;blocked:string;oldest_due_seconds:string|null}>(
    `with pending as (
      select g.created_at,g.next_attempt_at,world_boss_v110.reward_account_eligible_v144(g.account_id) as eligible
      from world_boss_v110.grants g join world_boss_v110.events e on e.event_id=g.event_id
      where g.delivered_at is null and e.camp_recipe_version='wb_contribution_v121' and e.battle_starts_at_ms is not null
     ) select count(*)::text as pending,
      count(*) filter(where eligible and next_attempt_at<=clock_timestamp())::text as due,
      count(*) filter(where not eligible)::text as blocked,
      floor(extract(epoch from clock_timestamp()-min(created_at) filter(where eligible and next_attempt_at<=clock_timestamp())))::bigint::text as oldest_due_seconds
     from pending`,[]);
   const row=r.rows[0];
   if(r.rows.length!==1||!row)return fail('reward_health_unavailable');
   const pending=Number(row.pending),due=Number(row.due),blocked=Number(row.blocked),oldestDueSeconds=row.oldest_due_seconds===null?null:Number(row.oldest_due_seconds);
   if([pending,due,blocked,...(oldestDueSeconds===null?[]:[oldestDueSeconds])].some(n=>!Number.isSafeInteger(n)||n<0)||due+blocked>pending)return fail('reward_health_unavailable');
   return {jobsEnabled:deps.enabled===true,pending,due,blocked,oldestDueSeconds};
  }
 };
}
