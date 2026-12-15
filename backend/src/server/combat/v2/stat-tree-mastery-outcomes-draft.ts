/** Private review metrics: compare identical encounters, never rank unlike roles. */
export type MasteryOutcomeReasonDraft='victory'|'wipe'|'timeout';
type ActorDraft=Readonly<{hp:number;alive:boolean;definition:{stats:{maxHp:number}};damageDone:number;healingDone:number}>;
type EncounterDraft=Readonly<{reason:MasteryOutcomeReasonDraft;victory:boolean;durationMs:number;players:readonly ActorDraft[];enemies:readonly ActorDraft[]}>;
const round=(n:number)=>Math.round(n*1000)/1000;
function healthFraction(actors:readonly ActorDraft[]){
 const max=actors.reduce((n,a)=>n+a.definition.stats.maxHp,0);
 if(!Number.isFinite(max)||max<=0||actors.some(a=>!Number.isFinite(a.hp)||!Number.isFinite(a.definition.stats.maxHp)||a.definition.stats.maxHp<=0||a.hp<0||a.hp>a.definition.stats.maxHp+1e-6))throw Error('mastery_outcome_health');
 return round(actors.reduce((n,a)=>n+a.hp,0)/max);
}
export function summarizeMasteryOutcomeDraft(result:EncounterDraft){
 if(!Number.isFinite(result.durationMs)||result.durationMs<0||!['victory','wipe','timeout'].includes(result.reason)||result.victory!==(result.reason==='victory'))throw Error('mastery_outcome_result');
 if(result.players.some(a=>![a.damageDone,a.healingDone].every(n=>Number.isFinite(n)&&n>=0)))throw Error('mastery_outcome_totals');
 return {reason:result.reason,durationMs:result.durationMs,teamSurvivors:result.players.filter(a=>a.alive).length,
  teamHpFraction:healthFraction(result.players),enemyHpFraction:healthFraction(result.enemies),
  teamDamage:round(result.players.reduce((n,a)=>n+a.damageDone,0)),teamHealing:round(result.players.reduce((n,a)=>n+a.healingDone,0))};
}
export type MasteryOutcomeDraft=ReturnType<typeof summarizeMasteryOutcomeDraft>;
/** Signed after-minus-before values. Kill time and wipe time are comparable
 * only when both arms have that same outcome. Timeout is not a kill or wipe. */
export function compareMasteryOutcomeDraft(after:MasteryOutcomeDraft,before:MasteryOutcomeDraft){
 const durationDeltaMs=after.durationMs-before.durationMs;
 return {beforeReason:before.reason,afterReason:after.reason,durationDeltaMs,
  killTimeDeltaMs:after.reason==='victory'&&before.reason==='victory'?durationDeltaMs:null,
  wipeTimeDeltaMs:after.reason==='wipe'&&before.reason==='wipe'?durationDeltaMs:null,
  teamSurvivorsDelta:after.teamSurvivors-before.teamSurvivors,
  teamHpFractionDelta:round(after.teamHpFraction-before.teamHpFraction),enemyHpFractionDelta:round(after.enemyHpFraction-before.enemyHpFraction),
  teamDamageDelta:round(after.teamDamage-before.teamDamage),teamHealingDelta:round(after.teamHealing-before.teamHealing)};
}
