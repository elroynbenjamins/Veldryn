/** Diagnostic only: no weighted combat power score or automatic balance changes. */
export type TradeoffOutcomeDraft={beforeReason:'victory'|'wipe'|'timeout';afterReason:'victory'|'wipe'|'timeout';killTimeDeltaMs:number|null;teamSurvivorsDelta:number;teamHpFractionDelta:number;enemyHpFractionDelta:number};
export type TradeoffVerdictDraft='advantage'|'disadvantage'|'tradeoff'|'tie'|'inconclusive';
export function classifyMasteryTradeoffDraft(o:TradeoffOutcomeDraft):TradeoffVerdictDraft{
 if(o.beforeReason!==o.afterReason){
  if(o.afterReason==='victory')return 'advantage';
  if(o.beforeReason==='victory')return 'disadvantage';
  return 'inconclusive'; // Wipe vs timeout is not a measured kill-time comparison.
 }
 if(o.afterReason==='wipe')return 'inconclusive'; // Never reward faster defeats.
 const progress=o.afterReason==='victory'?-(o.killTimeDeltaMs??NaN):-o.enemyHpFractionDelta;
 const axes=[progress,o.teamSurvivorsDelta,o.teamHpFractionDelta];
 if(!axes.every(Number.isFinite))throw Error('mastery_tradeoff_axes');
 const better=axes.some(n=>n>0),worse=axes.some(n=>n<0);
 return better&&worse?'tradeoff':better?'advantage':worse?'disadvantage':'tie';
}
export type MasteryTradeoffPairDraft={build:string;comparator:string;specializationId:string;scenario:string;points:number;seed:number;delta:{outcome:TradeoffOutcomeDraft}};
export function summarizeMasteryTradeoffsDraft(rows:readonly MasteryTradeoffPairDraft[]){
 const groups=new Map<string,{build:string;comparator:string;specializationId:string;scenario:string;points:number;seeds:Set<number>;counts:Record<TradeoffVerdictDraft,number>}>();
 for(const row of rows){
  if(row.build===row.comparator||!Number.isSafeInteger(row.points)||row.points<1||!Number.isSafeInteger(row.seed)||row.seed<0)throw Error('mastery_tradeoff_identity');
  const key=JSON.stringify([row.build,row.comparator,row.specializationId,row.scenario,row.points]);
  const entry=groups.get(key)??{build:row.build,comparator:row.comparator,specializationId:row.specializationId,scenario:row.scenario,points:row.points,seeds:new Set<number>(),counts:{advantage:0,disadvantage:0,tradeoff:0,tie:0,inconclusive:0}};
  if(entry.seeds.has(row.seed))throw Error('mastery_tradeoff_duplicate_seed');
  entry.seeds.add(row.seed);entry.counts[classifyMasteryTradeoffDraft(row.delta.outcome)]++;groups.set(key,entry);
 }
 return [...groups.values()].map(({seeds,counts,...identity})=>{
  // Three distinct seeds is a minimum diagnostic sample, not significance.
  const consistentAdvantage=seeds.size>=3&&counts.advantage>0&&counts.advantage+counts.tie===seeds.size;
  const consistentDisadvantage=seeds.size>=3&&counts.disadvantage>0&&counts.disadvantage+counts.tie===seeds.size;
  return {...identity,seeds:[...seeds].sort((a,b)=>a-b),counts,consistentAdvantage,consistentDisadvantage};
 });
}
