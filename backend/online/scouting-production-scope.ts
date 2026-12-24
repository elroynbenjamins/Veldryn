/** Binds one pooled connection to a server-verified account for the length of a transaction. */
import type {ScoutingPgPool} from './scouting-hosted-db-candidate';
export const SCOUTING_PRODUCTION_LOGIN='veldryn_scouting_production_login';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Result={rows:unknown[];command?:string};
export type RawPgPool={connect():Promise<{query(sql:string,params?:unknown[]):Promise<Result|Result[]>;release(discard?:boolean):void}>};
/** One message instead of three. A batch takes no parameters, so only a strict UUID may be written into it. */
export function scoutingAccountScopeSql(accountId:string):string{
 if(!uuid.test(accountId))throw Error('scouting_production_account');
 return 'select current_user::text as role_name,session_user::text as login_name;'+
  'SET LOCAL ROLE veldryn_scouting_production;'+
  `select set_config('veldryn.scouting_account_id','${accountId}',true)`;
}
export function scopedScoutingPool(raw:RawPgPool,accountId:string):ScoutingPgPool{
 const scope=scoutingAccountScopeSql(accountId);
 return {async connect(){
  const c=await raw.connect();
  return {async query(sql:string,params?:unknown[]){
   const r=await c.query(sql,params) as Result;
   if(sql==='BEGIN'){
    // SET LOCAL and set_config(...,true) end with this transaction. If the identity is wrong, the caller
    // discards the connection before any work ran on it.
    const batch=await c.query(scope);
    const identity=(Array.isArray(batch)?batch[0]?.rows:undefined) as {role_name?:unknown;login_name?:unknown}[]|undefined;
    if(!Array.isArray(batch)||batch.length!==3||identity?.length!==1||identity[0].role_name!==SCOUTING_PRODUCTION_LOGIN||identity[0].login_name!==SCOUTING_PRODUCTION_LOGIN)throw Error('scouting_production_login_identity');
   }
   return r;
  },release(discard?:boolean){c.release(discard===true);}};
 }};
}
