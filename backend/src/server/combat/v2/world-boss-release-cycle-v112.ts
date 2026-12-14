/**
 * Veldryn 2.2 / World Boss V112 — hidden canonical cycle construction.
 * V50 owns the calendar; V108-V110 own combat, rewards and persistence.
 * No routes or jobs are activated. Epoch and HP policy are server configuration.
 */
import {worldBossRotationForCycleV50,worldBossRotationAtV50} from '../world-boss-weekend-v22';
import {createWorldBossEventV108,type WorldBossIdV108,type WorldBossEventV108} from './world-boss-season-v108';
import type {WorldBossStorePgV110} from './world-boss-store-pg-v110';
import type {CampGoalsV113} from './world-boss-camp-v113';
import type {createWorldBossPointCampPgV122} from './world-boss-point-camp-v122';
import {firstWorldBossHpTargetV121} from './world-boss-contribution-policy-v121';

export const WORLD_BOSS_RELEASE_CYCLE_V112_LIVE=false as const;
export type WorldBossScheduledEventV112=WorldBossEventV108&{
 readonly battleStartsAtMs:number;readonly shopClosesAtMs:number;
};
export type WorldBossCalendarPhaseV112='upcoming'|'preparation'|'raid'|'cooldown'|'expired';

export function worldBossScheduledEventV112(launchMondayUtcMs:number,index:number,
 worldMaxHp:Readonly<Record<WorldBossIdV108,number>>):WorldBossScheduledEventV112{
 const cycle=worldBossRotationForCycleV50(launchMondayUtcMs,index);
 const input={eventId:'wb2-'+cycle.startsAtUtcMs,bossId:cycle.bossId,
  startsAtMs:cycle.startsAtUtcMs,battleStartsAtMs:cycle.battleStartsAtUtcMs,
  endsAtMs:cycle.battleEndsAtUtcMs,shopClosesAtMs:cycle.cycleEndsAtUtcMs,
  worldMaxHp:worldMaxHp[cycle.bossId]};
 createWorldBossEventV108(input);
 return input;
}
export function currentWorldBossScheduledEventV112(launchMondayUtcMs:number,nowMs:number,
 worldMaxHp:Readonly<Record<WorldBossIdV108,number>>):WorldBossScheduledEventV112{
 return worldBossScheduledEventV112(launchMondayUtcMs,
  worldBossRotationAtV50(launchMondayUtcMs,nowMs).index,worldMaxHp);
}
export function worldBossCalendarPhaseV112(event:WorldBossScheduledEventV112,nowMs:number):WorldBossCalendarPhaseV112{
 if(!Number.isSafeInteger(nowMs)||nowMs<0)throw Error('world_boss_v112_invalid_clock');
 return nowMs<event.startsAtMs?'upcoming':nowMs<event.battleStartsAtMs?'preparation':
  nowMs<event.endsAtMs?'raid':nowMs<event.shopClosesAtMs?'cooldown':'expired';
}
/** Operator-only candidate provisioning; identical retries preserve progress. */
export async function provisionWorldBossCycleV112(store:Pick<WorldBossStorePgV110,'ensureScheduledEvent'>,
 launchMondayUtcMs:number,index:number,worldMaxHp:Readonly<Record<WorldBossIdV108,number>>,campGoals:CampGoalsV113){
 const event=worldBossScheduledEventV112(launchMondayUtcMs,index,worldMaxHp);
 await store.ensureScheduledEvent({...event,campGoals});
 return event;
}

/** Hidden point-mode launch path. First cycle HP is deliberately 125% of
 * the operator's forecast; subsequent cycles use explicit configured HP.
 * Reprovisioning with different goals or HP fails instead of moving targets. */
export async function provisionPointWorldBossCycleV123(store:Pick<ReturnType<typeof createWorldBossPointCampPgV122>,'provision'>,
 launchMondayUtcMs:number,index:number,worldMaxHp:Readonly<Record<WorldBossIdV108,number>>,
 expectedContributors:number,firstCycleForecastDamage?:number){
 const rotation=worldBossRotationForCycleV50(launchMondayUtcMs,index);
 if(index===0&&firstCycleForecastDamage===undefined)throw Error('world_boss_v110_launch_forecast_required');
 const hp=index===0?{...worldMaxHp,[rotation.bossId]:firstWorldBossHpTargetV121(firstCycleForecastDamage!)}:worldMaxHp;
 const event=worldBossScheduledEventV112(launchMondayUtcMs,index,hp);
 await store.provision({...event,expectedContributors});
 return event;
}
