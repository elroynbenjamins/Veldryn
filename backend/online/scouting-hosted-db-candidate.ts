/** Server-side candidate only. No pool credentials or router registration.
 * The deployment must supply a real pinned PostgreSQL pool and a dedicated
 * login with the account-scoped QA role set by its trusted connection setup. */
import type {StarterSqlDatabase,StarterSqlTransaction} from '../src/server/equipment/equipment-crafting-v2-starter-material-sql-adapter';
export type ScoutingPgClient={query(sql:string,params?:unknown[]):Promise<{rows:unknown[];command?:string}>;release(discard?:boolean):void};
export type ScoutingPgPool={connect():Promise<ScoutingPgClient>};
export function createScoutingHostedDatabaseCandidate(pool:ScoutingPgPool,target:'qa'|'production'='qa'):StarterSqlDatabase{
 return {async transaction<T>(work:(tx:StarterSqlTransaction)=>Promise<T>):Promise<T>{
  const c=await pool.connect();let begun=false,committing=false,discard=false;
  try{
   const begin=await c.query('BEGIN');if(begin.command!=='BEGIN')throw Error('scouting_begin_unconfirmed');begun=true;
   await c.query("SET LOCAL statement_timeout = '10s'");
   await c.query("SET LOCAL lock_timeout = '3s'");
   const identity=await c.query('select current_user::text as role_name,session_user::text as login_name');
   const row=identity.rows[0] as {role_name?:string;login_name?:string}|undefined;
   const expected=target==='production'?{role:'veldryn_scouting_production',login:'veldryn_scouting_production_login'}:{role:'veldryn_scouting_hosted_qa',login:'veldryn_scouting_hosted_login'};
   if(identity.rows.length!==1||row?.role_name!==expected.role||row.login_name!==expected.login)throw Error('scouting_database_identity');
   const tx:StarterSqlTransaction={async query<Row>(sql:string,params?:unknown[]){const result=await c.query(sql,params);return {rows:result.rows as Row[]};}};
   const value=await work(tx);
   committing=true;
   const commit=await c.query('COMMIT');
   if(commit.command!=='COMMIT')throw Error('scouting_commit_unconfirmed');
   begun=false;return value;
  }catch(error){
   discard=true;
   if(begun&&!committing){try{await c.query('ROLLBACK')}catch{/* discard connection */}}
   if(committing)throw Error('scouting_commit_unconfirmed');
   throw error;
  }finally{try{c.release(discard)}catch{/* do not invalidate confirmed commit */}}
 }};
}
