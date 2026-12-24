/**
 * Companions the signed-in account has away on a scouting trip, in memory only.
 * Filled from scouting answers the app receives anyway and from server refusals,
 * so nothing here asks the server. It only disables buttons; the server decides.
 */
import type {ScoutingReport} from './scouting-reports';
const NONE:readonly string[]=Object.freeze([]) as readonly string[];
let current:{accountId:string;ids:readonly string[]}={accountId:'',ids:NONE};
const listeners=new Set<()=>void>();
function store(accountId:string,ids:readonly string[]){
 const next=[...new Set(ids)].sort();
 if(current.accountId===accountId&&next.length===current.ids.length&&next.every((id,index)=>id===current.ids[index]))return;
 current={accountId,ids:next.length?next:NONE};
 listeners.forEach(listener=>listener());
}
/** Every scouting answer lists the assignments of all characters. A companion is free again once its report is collected. */
export function rememberScoutingAssignments(accountId:string,assignments:readonly {status:string;companionIds:readonly string[]}[]):void{
 store(accountId,assignments.flatMap(row=>row.status==='active'||row.status==='completed'?row.companionIds:[]));
}
/** The server just refused this companion because it is away. */
export function rememberReservedCompanion(accountId:string,id:string):void{
 store(accountId,[...scoutingReservationsFor(accountId),id]);
}
export function scoutingReservationsFor(accountId:string|undefined):readonly string[]{return accountId&&current.accountId===accountId?current.ids:NONE;}
export function subscribeScoutingReservations(listener:()=>void):()=>void{listeners.add(listener);return()=>{listeners.delete(listener);};}
/** Puts the reservations and running trips on the state every screen reads; the same object when there are none. */
export function withScoutingReservations<T extends {scoutingCustody?:{reservedCompanionIds:readonly string[];reports?:readonly ScoutingReport[]}}>(state:T|null,ids:readonly string[],reports:readonly ScoutingReport[]=[]):T|null{
 if(!state||(!ids.length&&!reports.length&&!state.scoutingCustody))return state;
 return {...state,scoutingCustody:ids.length||reports.length?{reservedCompanionIds:ids,...(reports.length?{reports}:{})}:undefined};
}
