/**
 * When each scouting trip of the signed-in account ends, taken from scouting answers the app
 * receives anyway. It lets Home say that a report is waiting without asking the server again.
 * Kept on the device, because most trips end while the app is closed. Only a reminder: opening
 * Scouting always shows the server's own answer and corrects this list.
 */
export interface ScoutingReport{characterId:string;endsAtMs:number}
export interface ReportStorage{getItem(key:string):Promise<string|null>;setItem(key:string,value:string):Promise<unknown>;removeItem(key:string):Promise<unknown>}
const NONE:readonly ScoutingReport[]=Object.freeze([]) as readonly ScoutingReport[];
const MAX_REPORTS=20;
let current:{accountId:string;reports:readonly ScoutingReport[]}={accountId:'',reports:NONE};
const listeners=new Set<()=>void>();
const storageKey=(accountId:string)=>'veldryn.scouting.reports.v1:'+accountId;

function put(accountId:string,reports:readonly ScoutingReport[]){
 const next=[...reports].sort((a,b)=>a.endsAtMs-b.endsAtMs||a.characterId.localeCompare(b.characterId)).slice(0,MAX_REPORTS);
 if(current.accountId===accountId&&JSON.stringify(next)===JSON.stringify(current.reports))return false;
 current={accountId,reports:next.length?next:NONE};
 listeners.forEach(listener=>listener());
 return true;
}
/** Every scouting answer lists the trips of all characters; a claimed one is no longer waiting. */
export async function rememberScoutingReports(accountId:string,assignments:readonly {status:string;characterId:string;endsAt:string}[],storage:ReportStorage):Promise<void>{
 const reports=assignments.flatMap(row=>{
  const endsAtMs=Date.parse(row.endsAt);
  return (row.status==='active'||row.status==='completed')&&Number.isFinite(endsAtMs)?[{characterId:row.characterId,endsAtMs}]:[];
 });
 if(!put(accountId,reports))return;
 try{await(current.reports.length?storage.setItem(storageKey(accountId),JSON.stringify(current.reports)):storage.removeItem(storageKey(accountId)));}
 catch{/* The reminder still works until the app closes. */}
}
/** Reads the list of an earlier session. An answer that arrived in the meantime wins. */
export async function restoreScoutingReports(accountId:string,storage:ReportStorage):Promise<void>{
 if(current.accountId===accountId)return;
 let saved:unknown;
 try{saved=JSON.parse(await storage.getItem(storageKey(accountId))??'[]');}catch{return;}
 if(current.accountId===accountId||!Array.isArray(saved))return;
 put(accountId,saved.filter((row):row is ScoutingReport=>typeof row?.characterId==='string'&&Number.isFinite(row?.endsAtMs)).map(({characterId,endsAtMs})=>({characterId,endsAtMs})));
}
export function scoutingReportsFor(accountId:string|undefined):readonly ScoutingReport[]{return accountId&&current.accountId===accountId?current.reports:NONE;}
export function subscribeScoutingReports(listener:()=>void):()=>void{listeners.add(listener);return()=>{listeners.delete(listener);};}
/** Reports the shown character can collect now. */
export function scoutingReportsReady(state:{character?:{id:string}|null;scoutingCustody?:{reports?:readonly ScoutingReport[]}},nowMs:number):number{
 const id=state.character?.id;
 return id?(state.scoutingCustody?.reports??NONE).filter(row=>row.characterId===id&&row.endsAtMs<=nowMs).length:0;
}
