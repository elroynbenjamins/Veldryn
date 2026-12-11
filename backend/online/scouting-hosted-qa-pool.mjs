/** Shared staging-only connection factory for the HTTP alias and offline operator.
 * No owner credentials, no service_role escalation, no password in output. */
import {assertScoutingQaDatabaseUrl} from './scouting-hosted-route-candidate';
export async function openScoutingQaPool(connectionString,ca){
 assertScoutingQaDatabaseUrl(connectionString);
 if(!ca||!ca.includes('-----BEGIN CERTIFICATE-----'))throw Error('scouting_qa_database_ca_missing');
 const {default:pg}=await import('npm:pg@8.16.3');
 const raw=new pg.Pool({connectionString,max:1,connectionTimeoutMillis:5000,idleTimeoutMillis:10000,ssl:{ca,rejectUnauthorized:true}});
 const pool={async connect(){
  const c=await raw.connect();
  return {async query(sql,params){
   const r=await c.query(sql,params);
   if(sql==='BEGIN'){
    const identity=await c.query('select current_user::text as role_name,session_user::text as login_name');
    if(identity.rows.length!==1||identity.rows[0].role_name!=='veldryn_scouting_hosted_login'||identity.rows[0].login_name!=='veldryn_scouting_hosted_login')throw Error('scouting_qa_login_identity');
    await c.query('SET LOCAL ROLE veldryn_scouting_hosted_qa');
   }
   return r;
  },release(discard){c.release(discard===true);}};
 }};
 return {pool,close:()=>raw.end()};
}
