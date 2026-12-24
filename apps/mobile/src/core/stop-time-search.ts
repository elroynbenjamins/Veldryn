/**
 * Finds the first whole millisecond at which an activity must stop.
 *
 * Every probe replays the activity from its last claim, so probes are the cost.
 * Stop conditions only change when something happens (a kill, a meal, the end of
 * a timer), so those moments are tried before falling back to plain bisection.
 * Event times and hints only choose where to look. A result is returned only
 * when `stopAtMs` stops and `stopAtMs-1` does not, both by real probes, so a
 * wrong hint costs time and can never change what a player is paid.
 */
export interface StopProbe{
  stops:boolean;
  /** When something happened in this replay. Order does not matter. */
  eventTimesMs?:readonly number[];
  /** Progress towards a numeric target, used to guess which event reaches it. */
  progress?:{value:number;target:number};
}
export interface StopTimeSearchInput<T extends StopProbe>{
  /** Must not stop. */
  low:{atMs:number;probe:T};
  /** Must stop. */
  high:{atMs:number;probe:T};
  evaluate:(atMs:number)=>T;
  hintsMs?:readonly number[];
}
/** Event clocks are Unix milliseconds with a fraction; doubles hold those to
 * about a quarter of a microsecond, so a time that close to a whole one is it. */
export const eventMillisecond=(atMs:number)=>Math.ceil(atMs-1e-3);

export function findFirstStop<T extends StopProbe>(input:StopTimeSearchInput<T>){
  let low=input.low.atMs,below=input.low.probe,high=input.high.atMs,final=input.high.probe;
  const probe=(atMs:number)=>{
    const result=input.evaluate(atMs);
    if(result.stops){high=atMs;final=result;}else{low=atMs;below=result;}
  };
  for(const hint of [...(input.hintsMs??[])].filter(Number.isFinite).map(eventMillisecond).sort((a,b)=>a-b)){
    if(high-low<=1)break;
    if(hint<=low||hint>high)continue;
    if(hint<high)probe(hint);
    if(high===hint&&high-low>1)probe(hint-1);
    // A hit counts just after its own instant, so the next millisecond can be it.
    else if(low===hint&&high-low>1)probe(hint+1);
  }
  let source:T|undefined,events:number[]=[],guess=true,edgeTried=false;
  while(high-low>1){
    // The timeline can depend on the length of the claim, so always use the
    // events of the replay closest to the answer.
    if(source!==final){source=final;events=[...new Set((final.eventTimesMs??[]).map(eventMillisecond))].sort((a,b)=>a-b);}
    events=events.filter(atMs=>atMs>low&&atMs<high);
    if(events.length){
      const count=events.length,from=below.progress,to=final.progress;
      let index=count>>1;
      if(guess&&from&&to&&to.value>from.value){
        const share=(to.target-from.value)/(to.value-from.value);
        if(Number.isFinite(share))index=Math.max(0,Math.min(count-1,Math.floor(share*count)));
      }
      const lowBefore=low;
      probe(events[index]);
      const left=low>lowBefore?count-index-1:index;
      // A guess that did not halve the candidates is followed by a middle probe.
      guess=!guess||left*2<=count;
    }else if(!edgeTried){edgeTried=true;probe(high-1);}
    else probe(low+Math.floor((high-low)/2));
  }
  return {stopAtMs:high,final,beforeMs:low,before:below};
}
