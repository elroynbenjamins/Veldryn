/**
 * World Boss V112 — propose the health pool of the next event.
 *
 * Reads the result of `supabase/ops/world-boss-sizing-activity-preview.sql` (and, from the second event on, of
 * `world-boss-sizing-previous-event-preview.sql`) from files and prints a proposal. It connects to nothing and
 * creates nothing. With `--strength` (written by `world-boss-measure-strength-v112`) the damage per attempt is the one
 * measured by fighting a sample of real saves, not the level-based estimate. Either way the owner confirms the number and passes it to `store.addEvent` as `worldMaxHp`.
 *
 * Build with tsconfig.online.json, then from `backend`:
 *   node dist/online/backend/online/world-boss-size-event-v112.js --boss hollowroot --activity activity.json
 *     [--strength strength.json] [--previous previous.json] [--participation 0.5] [--attempts 2.4] [--on-band-impact 0.9]
 *     [--under-band-impact 0.3] [--kill-share 0.75] [--json]
 */
import {readFileSync} from 'node:fs';
import {deriveRole} from '../src/server/coop/role-readiness';
import type {WorldBossRoleV108} from '../src/server/combat/v2/world-boss-balance-v108';
import {WORLD_BOSS_ROTATION_V108,type WorldBossIdV108} from '../src/server/combat/v2/world-boss-season-v108';
import {WORLD_BOSS_SIZING_MIN_SAMPLE_V112,sizeWorldBossEventV112,summariseWorldBossActivityV112,worldBossAssumptionsFromPreviousV112,
 worldBossMeasuredStrengthV112,worldBossSizingAverageImpactV112,worldBossStrengthScaleFromPreviousV112,
 type WorldBossSizingActivityV112,type WorldBossSizingAssumptionsV112,type WorldBossSizingPreviousEventV112,
 type WorldBossSizingProposalV112,type WorldBossSizingStrengthV112} from '../src/server/combat/v2/world-boss-sizing-v112';

/** A query result as the SQL editor or the CLI saves it: the object itself, `{column: object}` or `[{column: object}]`. */
function unwrap<T>(raw:unknown,column:string):T{
 let value:unknown=typeof raw==='string'?JSON.parse(raw):raw;
 if(Array.isArray(value))value=value[0];
 if(value&&typeof value==='object'&&column in value)value=(value as Record<string,unknown>)[column];
 if(typeof value==='string')value=JSON.parse(value);
 if(!value||typeof value!=='object')throw Error('world_boss_v112_sizing_unreadable_'+column);
 return value as T;
}
/** A class the role table does not know counts as damage: it only shifts the reference mix slightly. */
const roleOf=(classId:string):WorldBossRoleV108=>{try{return deriveRole(classId);}catch{return 'damage';}};

export interface WorldBossSizeEventOptionsV112{
 readonly bossId:WorldBossIdV108;
 readonly activity:unknown;
 readonly previous?:unknown;
 /** The measured strength file; without it the damage is estimated from party level. */
 readonly strength?:unknown;
 readonly assumptions?:Partial<WorldBossSizingAssumptionsV112>;
}
export interface WorldBossSizeEventReportV112{
 readonly proposal:WorldBossSizingProposalV112;
 readonly eligibleAccounts:number;readonly fourWeekAverage:number;readonly trendWarning:boolean;
 readonly partyOfThreeShare:number;readonly onBandShare:number;
 /** Where participation, attempts and Impact came from. */
 readonly basis:'first_event_assumptions'|'previous_event';
 readonly previousEventId:string|null;
 /** Set when the damage was measured on sample saves. */
 readonly strength:{readonly measuredParties:number;readonly skippedSaves:number;readonly averagePartySize:number;readonly averageLevel:number;
  readonly averageCombatPower:number;
  /** Real damage of the previous event against the measurement of it; 1 when there is nothing to compare. */
  readonly scale:number;readonly smallSample:boolean}|null;
}
export function proposeWorldBossEventSizeV112(options:WorldBossSizeEventOptionsV112):WorldBossSizeEventReportV112{
 const activity=unwrap<WorldBossSizingActivityV112>(options.activity,'sizing');
 const summary=summariseWorldBossActivityV112(activity,options.bossId,roleOf);
 const strength=options.strength===undefined?null:unwrap<WorldBossSizingStrengthV112>(options.strength,'strength');
 const measured=strength?worldBossMeasuredStrengthV112(strength,options.bossId):null;
 let assumptions=options.assumptions,previousEventId:string|null=null,scale=1;
 if(options.previous!==undefined){
  const previous=unwrap<WorldBossSizingPreviousEventV112>(options.previous,'previous');
  // Measured strength of the previous boss on the same sample: how far the real event was from the measurement.
  if(strength?.bosses?.[previous.bossId]&&previous.creditedDamage!==undefined)
   scale=worldBossStrengthScaleFromPreviousV112(previous,worldBossMeasuredStrengthV112(strength,previous.bossId));
  // Today's level spread stands in for the spread at the previous event; it is the only one on hand.
  const then=summariseWorldBossActivityV112(activity,previous.bossId,roleOf);
  const real=worldBossAssumptionsFromPreviousV112(previous,
   {eligibleAccounts:summary.eligibleAccounts,averageImpact:worldBossSizingAverageImpactV112(then.onBandShare,options.assumptions)},options.assumptions);
  // An assumption given on the command line still wins over the measured one.
  assumptions={...real,...Object.fromEntries(Object.entries(options.assumptions??{}).filter(([,v])=>v!==undefined))};
  previousEventId=previous.eventId;
 }
 const proposal=sizeWorldBossEventV112({bossId:options.bossId,eligibleAccounts:summary.eligibleAccounts,
  partyOfThreeShare:summary.partyOfThreeShare,onBandShare:summary.onBandShare,roleMix:summary.roleMix,assumptions,
  measured:measured?{...measured,scale}:undefined});
 return {proposal,eligibleAccounts:summary.eligibleAccounts,fourWeekAverage:summary.fourWeekAverage,trendWarning:summary.trendWarning,
  partyOfThreeShare:Math.round(summary.partyOfThreeShare*100)/100,onBandShare:Math.round(summary.onBandShare*100)/100,
  basis:previousEventId?'previous_event':'first_event_assumptions',previousEventId,
  strength:strength?{measuredParties:strength.measuredParties,skippedSaves:strength.skippedSaves,averagePartySize:strength.averagePartySize,
   averageLevel:strength.averageLevel,averageCombatPower:strength.averageCombatPower,scale,
   smallSample:strength.measuredParties<WORLD_BOSS_SIZING_MIN_SAMPLE_V112}:null};
}

const n=(value:number)=>Math.round(value).toLocaleString('en-US');
const pct=(value:number)=>Math.round(value*100)+'%';
export function formatWorldBossEventSizeV112(report:WorldBossSizeEventReportV112):string{
 const p=report.proposal,a=p.assumptions,st=report.strength;
 return [
  `World Boss sizing — ${p.bossId}`,
  '',
  `Proposed worldMaxHp: ${n(p.worldMaxHp)}`,
  '',
  `Eligible accounts, last 7 days:  ${n(report.eligibleAccounts)}  (4-week average ${n(report.fourWeekAverage)})`,
  ...(report.trendWarning?['  WARNING: the last week and the 4-week average differ by more than 25%. Check which one reflects the event week.']:[]),
  `  bring three characters:        ${pct(report.partyOfThreeShare)}`,
  `  party at the boss's level:     ${pct(report.onBandShare)}`,
  '',
  report.basis==='previous_event'?`Based on the real turnout of ${report.previousEventId}:`:'First event, no turnout history. These are assumptions:',
  `  take part:                     ${pct(a.participationRate)} of eligible accounts  -> ${n(p.expectedParticipants)}`,
  `  attempts each:                 ${a.attemptsPerParticipant} of 3  -> ${n(p.expectedAttempts)} attempts`,
  `  boss falls at:                 ${pct(a.killShare)} of the expected damage (${n(p.expectedDamage)})`,
  '',
  ...(st?[
   `Strength: MEASURED by fighting ${n(st.measuredParties)} sampled parties (average ${st.averagePartySize} characters, level ${st.averageLevel}, combat power ${n(st.averageCombatPower)}).`,
   `  Impact per attempt:            ${p.averageImpact} on average`,
   ...(st.scale!==1?[`  adjusted by:                   x${st.scale}, the previous event's real damage against the same measurement`]:[]),
   ...(st.smallSample?['  WARNING: fewer than '+WORLD_BOSS_SIZING_MIN_SAMPLE_V112+' parties were measured. The average is unreliable; take a larger sample.']:[]),
   ...(st.skippedSaves>st.measuredParties/4?[`  WARNING: ${n(st.skippedSaves)} sampled saves could not be read. The measured parties may not represent everyone.`]:[]),
  ]:[
   'Strength: ESTIMATED from party level only (no --strength file). Gear and builds are not counted.',
   `  Impact per attempt:            ${a.onBandImpact} at level, ${a.underBandImpact} below  -> ${p.averageImpact} on average`,
  ]),
  'Damage per attempt:  '+(['armored','exposed','enraged'] as const).map(phase=>`${phase} ${n(p.damagePerAttempt[phase])}`).join(', '),
  '',
  'If turnout differs from the expectation:',
  ...p.scenarios.map(s=>`  ${String(s.turnout).padEnd(4)}x  `+(s.defeated?`falls after ${pct(s.defeatedAfterShare??0)} of the attempts`:
   `survives with ${(s.remainingBps/100).toFixed(1)}% health`)),
 ].join('\n');
}

function main(argv:readonly string[]):void{
 const flag=(name:string)=>{const i=argv.indexOf('--'+name);return i>=0?argv[i+1]:undefined;};
 const number=(name:string)=>{const v=flag(name);if(v===undefined)return undefined;const x=Number(v);if(!Number.isFinite(x))throw Error('invalid --'+name);return x;};
 const bossId=flag('boss') as WorldBossIdV108|undefined,activityFile=flag('activity'),previousFile=flag('previous'),strengthFile=flag('strength');
 if(!bossId||!WORLD_BOSS_ROTATION_V108.includes(bossId)||!activityFile){
  console.error('usage: world-boss-size-event-v112 --boss <'+WORLD_BOSS_ROTATION_V108.join('|')+'> --activity <file> [--previous <file>] '+
   '[--strength <file>] [--participation n] [--attempts n] [--on-band-impact n] [--under-band-impact n] [--kill-share n] [--json]');
  process.exitCode=2;return;
 }
 const report=proposeWorldBossEventSizeV112({bossId,activity:readFileSync(activityFile,'utf8'),
  previous:previousFile?readFileSync(previousFile,'utf8'):undefined,strength:strengthFile?readFileSync(strengthFile,'utf8'):undefined,
  assumptions:{participationRate:number('participation'),attemptsPerParticipant:number('attempts'),onBandImpact:number('on-band-impact'),
   underBandImpact:number('under-band-impact'),killShare:number('kill-share')}});
 console.log(argv.includes('--json')?JSON.stringify(report,null,1):formatWorldBossEventSizeV112(report));
}
if(require.main===module)main(process.argv.slice(2));
