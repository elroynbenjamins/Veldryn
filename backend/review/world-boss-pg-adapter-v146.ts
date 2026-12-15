/** V146 private PostgreSQL connection adapter. No dependency, connection URL,
 * environment secret, service registration or pool construction in this file.
 * The deployment host must supply a real dedicated-connection pool with
 * PostgreSQL command tags and destruction of unusable connections.
 * An RPC-per-statement adapter cannot implement this contract.
 */
import type {WorldBossPgV110} from '../src/server/combat/v2/world-boss-store-pg-v110';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
export const WORLD_BOSS_TRANSACTION_ADAPTER_V146_LIVE=false as const;
type QueryResult<T extends object>={rows:T[];command:string};
export interface WorldBossPrivateConnectionV146{
 query<T extends object>(statement:string,parameters:unknown[]):Promise<QueryResult<T>>;
 /** true discards the connection rather than returning it to the pool. */
 release(destroy?:boolean):void;
}
export interface WorldBossPrivatePoolV146{
 connect():Promise<WorldBossPrivateConnectionV146>;
}
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
export function createWorldBossPgAdapterV146(pool:WorldBossPrivatePoolV146,options:{lockTimeoutMs?:number;statementTimeoutMs?:number;idleTransactionTimeoutMs?:number}={}):WorldBossPgV110{
 if(!pool||typeof pool.connect!=='function')return fail('private_pool_unavailable');
 const lock=options.lockTimeoutMs??3000,statement=options.statementTimeoutMs??15000,idle=options.idleTransactionTimeoutMs??20000;
 if([lock,statement,idle].some(n=>!Number.isSafeInteger(n)||n<100||n>60000)||lock>statement)return fail('invalid_transaction_timeout');
 const checked=async<T extends object>(connection:WorldBossPrivateConnectionV146,sql:string,parameters:readonly unknown[])=>{
  const r=await connection.query<T>(sql,[...parameters]);
  if(!r||!Array.isArray(r.rows)||typeof r.command!=='string')return fail('invalid_postgres_result');
  return r;
 };
 const control=async(connection:WorldBossPrivateConnectionV146,sql:string,expected:string)=>{
  const r=await checked(connection,sql,[]);
  if(r.command!==expected)return fail('transaction_command_unverified');
 };
 return {
  async query<T extends object>(sql:string,parameters:readonly unknown[]){
   // Standalone statements are allowed for existing reads and worker retry
   // metadata. A trusted host never exposes this raw method to player input.
   const connection=await pool.connect();let destroy=true;
   try{const r=await checked<T>(connection,sql,parameters);destroy=false;return {rows:r.rows};}
   finally{connection.release(destroy);}
  },
  async transaction<T>(work:(sql:WorldBossSqlV110)=>Promise<T>):Promise<T>{
   const connection=await pool.connect();
   let destroy=true,open=false,accepting=false,failed=false,inFlight:Promise<unknown>|null=null,committing=false;
   const tx:WorldBossSqlV110={
    async query<R extends object>(sql:string,parameters:readonly unknown[]){
     if(!accepting||failed||inFlight){failed=true;return fail('transaction_connection_unavailable');}
     // The review modules use sequential awaited statements. Reject escaped
     // or concurrent connection use instead of pretending it is isolated.
     const operation=checked<R>(connection,sql,parameters);
     inFlight=operation;
     try{const r=await operation;return {rows:r.rows};}
     catch(error){failed=true;throw error;}
     finally{inFlight=null;}
    }
   };
   try{
    await control(connection,'BEGIN ISOLATION LEVEL READ COMMITTED','BEGIN');open=true;
    await checked(connection,"select set_config('lock_timeout',$1,true),set_config('statement_timeout',$2,true),set_config('idle_in_transaction_session_timeout',$3,true)",[lock+'ms',statement+'ms',idle+'ms']);
    accepting=true;
    const value=await work(tx);
    accepting=false;
    if(inFlight||failed)return fail('transaction_work_incomplete');
    // A disconnected or uncertain COMMIT is NOT retried here. Only the
    // normal authoritative request receipt may resolve a subsequent retry.
    committing=true;
    await control(connection,'COMMIT','COMMIT');
    open=false;destroy=false;
    return value;
   }catch(error){
    accepting=false;
    if(inFlight){try{await inFlight;}catch{/* original failure is authoritative */}}
    if(open&&!committing){
     try{await control(connection,'ROLLBACK','ROLLBACK');open=false;destroy=false;}
     catch{/* connection must be destroyed */}
    }
    // When COMMIT outcome is unknown, discard the connection and let the
    // caller recover using its idempotent request. Do not mask the error.
    throw error;
   }finally{
    accepting=false;connection.release(destroy);
   }
  }
 };
}
