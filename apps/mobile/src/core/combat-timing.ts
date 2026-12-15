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
export interface CombatTimelineInput{startsAtMs:number;elapsedSeconds:number;progressFraction:number;preparationEncounters:number;cycleSeconds:number;preparedCycleSeconds:number;candy?:CombatCandyWindow;candySpeedFactor?:number;minCycleSeconds?:number;trackSegments?:boolean;cycleSecondsForEncounter?:(encounterIndex:number,prepared:boolean,wallOffsetMs:number)=>number}
/** Yield a segment before requesting the next encounter plan. Review callers
 * can commit the actual resolved cast prefix at each reward boundary. */
export function* iterateCombatTimeline(input:CombatTimelineInput):Generator<CombatTimelineSegment,number,void>{
 // Use relative milliseconds; repeatedly adding fractional durations to a
 // Unix epoch timestamp can lose a completed encounter at an exact cutoff.
 const end=Math.max(0,input.elapsedSeconds)*1000;
 const candyStart=input.candy?input.candy.startsAtMs-input.startsAtMs:Infinity,candyEnd=input.candy?input.candy.endsAtMs-input.startsAtMs:Infinity;
 const absolute=(offset:number)=>input.startsAtMs+offset;
 let at=0,progress=Math.max(0,Math.min(.999999999,input.progressFraction)),remaining=Math.max(0,Math.floor(input.preparationEncounters));
 let encounterIndex=0;
 while(at<end){
  const prepared=remaining>0,candy=!!input.candy&&at>=candyStart&&at<candyEnd;
  const authoredSeconds=input.cycleSecondsForEncounter?.(encounterIndex,prepared,at)??(prepared?input.preparedCycleSeconds:input.cycleSeconds);
  const cycleSeconds=Math.max(input.minCycleSeconds??0,authoredSeconds/(candy?(input.candySpeedFactor??1.1):1));
  if(!Number.isFinite(cycleSeconds)||cycleSeconds<=0)throw new Error('Invalid combat cycle');
  const boundary=Math.min(end,...(input.candy?[candyStart,candyEnd].filter(t=>t>at):[]));
  const fromFraction=progress,startsAtMs=absolute(at);
  const needed=(1-progress)*cycleSeconds*1000,available=boundary-at;
  if(needed<=available+1e-6){
   at=Math.min(boundary,at+needed);progress=0;
   yield {startsAtMs,endsAtMs:absolute(at),fromFraction,toFraction:1,prepared,candy,cycleSeconds,encounterIndex};
   encounterIndex++;if(prepared)remaining--;
  }else{
   progress+=available/(cycleSeconds*1000);at=boundary;
   yield {startsAtMs,endsAtMs:absolute(at),fromFraction,toFraction:progress,prepared,candy,cycleSeconds,encounterIndex};
  }
 }
 return progress;
}
export function combatTimeline(input:CombatTimelineInput){
 const encounters:Array<{atMs:number;prepared:boolean;candy:boolean;cycleSeconds:number}>=[];
 const segments:CombatTimelineSegment[]=[];
 const iterator=iterateCombatTimeline(input);
 let next=iterator.next();
 while(next.done!==true){
  const segment=next.value;
  if(input.trackSegments)segments.push(segment);
  if(segment.toFraction===1)encounters.push({atMs:segment.endsAtMs,prepared:segment.prepared,candy:segment.candy,cycleSeconds:segment.cycleSeconds});
  next=iterator.next();
 }
 return {encounters,nextProgressFraction:next.value,segments};
}

/** Private fixed-speed continuation. Integer encounter origins avoid rounding
 * drift at arbitrary split points. The existing live timeline is unchanged.
 * The caller resolves only hits in (startsAtMs, endsAtMs]. */
export function* iteratePartyHuntFixedTimeline23(input:{
 startsAtMs:number;endsAtMs:number;encounterStartedAtMs:number;
 cycleMsForEncounter:(index:number,originMs:number)=>number;
}):Generator<CombatTimelineSegment&{encounterStartedAtMs:number},void,void>{
 let at=input.startsAtMs,origin=input.encounterStartedAtMs,index=0;
 if(![at,origin,input.endsAtMs].every(Number.isSafeInteger)||origin<0||origin>at||input.endsAtMs<at)
  throw Error('party_fixed_timeline_scope');
 while(at<input.endsAtMs){
  const cycleMs=input.cycleMsForEncounter(index,origin);
  if(!Number.isSafeInteger(cycleMs)||cycleMs<=0||at>=origin+cycleMs)
   throw Error('party_fixed_timeline_cycle');
  const end=Math.min(origin+cycleMs,input.endsAtMs);
  yield {startsAtMs:at,endsAtMs:end,fromFraction:(at-origin)/cycleMs,toFraction:(end-origin)/cycleMs,
   prepared:false,candy:false,cycleSeconds:cycleMs/1000,encounterIndex:index,encounterStartedAtMs:origin};
  at=end;
  if(at===origin+cycleMs){origin=at;index++;}
 }
}
