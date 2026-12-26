export interface CombatCandyWindow{startsAtMs:number;endsAtMs:number;}
export interface CombatTimelineSegment{
  startsAtMs:number;
  endsAtMs:number;
  fromFraction:number;
  toFraction:number;
  prepared:boolean;
  candy:boolean;
  cycleSeconds:number;
  encounterIndex:number;
}
/** Advance normalized encounter progress through timed speed changes. Preparation
 * charges expire at completed encounters, never at a claim boundary.
 * Optional segments let combat settle individual attacks even inside an unfinished kill. */
type CombatTimelineInput={startsAtMs:number;elapsedSeconds:number;progressFraction:number;preparationEncounters:number;cycleSeconds:number;preparedCycleSeconds:number;candy?:CombatCandyWindow;candySpeedFactor?:number;minCycleSeconds?:number;trackSegments?:boolean;cycleSecondsForEncounter?:(encounterIndex:number,prepared:boolean)=>number};
export function* combatTimelineSegments(input:CombatTimelineInput):Generator<CombatTimelineSegment&{completed:boolean},number,void>{
 // Use relative milliseconds; repeatedly adding fractional durations to a
 // Unix epoch timestamp can lose a completed encounter at an exact cutoff.
 const end=Math.max(0,input.elapsedSeconds)*1000;
 const candyStart=input.candy?input.candy.startsAtMs-input.startsAtMs:Infinity,candyEnd=input.candy?input.candy.endsAtMs-input.startsAtMs:Infinity;
 const absolute=(offset:number)=>input.startsAtMs+offset;
 let at=0,progress=Math.max(0,Math.min(.999999999,input.progressFraction)),remaining=Math.max(0,Math.floor(input.preparationEncounters));
 let encounterIndex=0;
 while(at<end){
  const prepared=remaining>0,candy=!!input.candy&&at>=candyStart&&at<candyEnd;
  const authoredSeconds=input.cycleSecondsForEncounter?.(encounterIndex,prepared)??(prepared?input.preparedCycleSeconds:input.cycleSeconds);
  const cycleSeconds=Math.max(input.minCycleSeconds??0,authoredSeconds/(candy?(input.candySpeedFactor??1.1):1));
  if(!Number.isFinite(cycleSeconds)||cycleSeconds<=0)throw new Error('Invalid combat cycle');
  const boundary=Math.min(end,...(input.candy?[candyStart,candyEnd].filter(t=>t>at):[]));
  const fromFraction=progress,startsAtMs=absolute(at);
  const needed=(1-progress)*cycleSeconds*1000,available=boundary-at;
  if(needed<=available+1e-6){
   at=Math.min(boundary,at+needed);progress=0;
   yield {startsAtMs,endsAtMs:absolute(at),fromFraction,toFraction:1,prepared,candy,cycleSeconds,encounterIndex,completed:true};
   encounterIndex++;if(prepared)remaining--;
  }else{
   progress+=available/(cycleSeconds*1000);at=boundary;
   yield {startsAtMs,endsAtMs:absolute(at),fromFraction,toFraction:progress,prepared,candy,cycleSeconds,encounterIndex,completed:false};
  }
 }
 return progress;
}

/** Materialized timeline for gathering and other callers that need all
 * completions. Keep its lean allocation path; generator traversal is useful
 * for early-ended combat but measurably slower for large gathering batches.
 * The lazy path is regression-tested against this identical clock arithmetic. */
export function combatTimeline(input:{startsAtMs:number;elapsedSeconds:number;progressFraction:number;preparationEncounters:number;cycleSeconds:number;preparedCycleSeconds:number;candy?:CombatCandyWindow;candySpeedFactor?:number;minCycleSeconds?:number;trackSegments?:boolean;cycleSecondsForEncounter?:(encounterIndex:number,prepared:boolean)=>number}){
 // Use relative milliseconds; repeatedly adding fractional durations to a
 // Unix epoch timestamp can lose a completed encounter at an exact cutoff.
 const end=Math.max(0,input.elapsedSeconds)*1000;
 const candyStart=input.candy?input.candy.startsAtMs-input.startsAtMs:Infinity,candyEnd=input.candy?input.candy.endsAtMs-input.startsAtMs:Infinity;
 const absolute=(offset:number)=>input.startsAtMs+offset;
 let at=0,progress=Math.max(0,Math.min(.999999999,input.progressFraction)),remaining=Math.max(0,Math.floor(input.preparationEncounters));
 const encounters:Array<{atMs:number;prepared:boolean;candy:boolean;cycleSeconds:number}>=[];
 const segments:CombatTimelineSegment[]=[];
 while(at<end){
  const prepared=remaining>0,candy=!!input.candy&&at>=candyStart&&at<candyEnd;
  const authoredSeconds=input.cycleSecondsForEncounter?.(encounters.length,prepared)??(prepared?input.preparedCycleSeconds:input.cycleSeconds);
  const cycleSeconds=Math.max(input.minCycleSeconds??0,authoredSeconds/(candy?(input.candySpeedFactor??1.1):1));
  if(!Number.isFinite(cycleSeconds)||cycleSeconds<=0)throw new Error('Invalid combat cycle');
  const boundary=Math.min(end,...(input.candy?[candyStart,candyEnd].filter(t=>t>at):[]));
  const fromFraction=progress,startsAtMs=absolute(at);
  const needed=(1-progress)*cycleSeconds*1000,available=boundary-at;
  if(needed<=available+1e-6){
   at=Math.min(boundary,at+needed);progress=0;
   if(input.trackSegments)segments.push({startsAtMs,endsAtMs:absolute(at),fromFraction,toFraction:1,prepared,candy,cycleSeconds,encounterIndex:encounters.length});
   encounters.push({atMs:absolute(at),prepared,candy,cycleSeconds});if(prepared)remaining--;
  }else{
   progress+=available/(cycleSeconds*1000);at=boundary;
   if(input.trackSegments)segments.push({startsAtMs,endsAtMs:absolute(at),fromFraction,toFraction:progress,prepared,candy,cycleSeconds,encounterIndex:encounters.length});
  }
 }
 return {encounters,nextProgressFraction:progress,segments};
}
