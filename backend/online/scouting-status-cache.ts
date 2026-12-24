/**
 * The scouting availability answer is the same yes/no for every account, so one worker shares it.
 * It only decides whether the app shows the entry. Snapshot, dispatch, claim and resolve read the
 * database gate in their own transaction, so closing scouting stops them at once.
 */
export const SCOUTING_OPEN_TTL_MS=60_000,SCOUTING_CLOSED_TTL_MS=10_000;
export function scoutingStatusCache(now:()=>number=Date.now){
 let last:{available:boolean;at:number}|undefined,pending:Promise<boolean>|undefined;
 return (read:()=>Promise<boolean>):Promise<boolean>=>{
  const age=last?now()-last.at:Infinity;
  if(last&&age>=0&&age<(last.available?SCOUTING_OPEN_TTL_MS:SCOUTING_CLOSED_TTL_MS))return Promise.resolve(last.available);
  if(!pending){
   // The age counts from the start of the read. A failed read is never kept.
   const at=now();
   pending=read().then(available=>{last={available,at};return available;}).finally(()=>{pending=undefined;});
  }
  return pending;
 };
}
