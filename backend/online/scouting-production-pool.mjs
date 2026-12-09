/** Production pool. A request can only bind a server-verified Auth identity. */
const project='nyjwigipamnvpdvpauuv';
const login='veldryn_scouting_production_login';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function assertScoutingProductionDbUrl(value){
 let valid=false;
 try{
  const u=new URL(value),user=decodeURIComponent(u.username);
  const direct=u.hostname==='db.'+project+'.supabase.co'&&user===login;
  const pooler=/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(u.hostname)&&user===login+'.'+project;
  valid=['postgres:','postgresql:'].includes(u.protocol)&&!!u.password&&u.pathname==='/postgres'&&!u.search&&!u.hash&&(u.port===''||u.port==='5432'||(pooler&&u.port==='6543'))&&(direct||pooler);
 }catch{/* never log credentials */}
 if(!valid)throw Error('scouting_production_db_target');
}
export async function openScoutingProductionPool(connectionString,ca){
 assertScoutingProductionDbUrl(connectionString);
 if(!ca||!ca.includes('-----BEGIN CERTIFICATE-----'))throw Error('scouting_production_ca_missing');
 const {default:pg}=await import('npm:pg@8.16.3');
 const raw=new pg.Pool({connectionString,max:2,connectionTimeoutMillis:5000,idleTimeoutMillis:10000,ssl:{ca,rejectUnauthorized:true}});
 return {forAccount(accountId){
  if(!uuid.test(accountId))throw Error('scouting_production_account');
  return {async connect(){
   const c=await raw.connect();
   return {async query(sql,params){
    const r=await c.query(sql,params);
    if(sql==='BEGIN'){
     const identity=await c.query('select current_user::text as role_name,session_user::text as login_name');
     if(identity.rows.length!==1||identity.rows[0].role_name!==login||identity.rows[0].login_name!==login)throw Error('scouting_production_login_identity');
     await c.query('SET LOCAL ROLE veldryn_scouting_production');
     await c.query("select set_config('veldryn.scouting_account_id',$1,true)",[accountId]);
    }
    return r;
   },release(discard){c.release(discard===true);}};
  }};
 },close:()=>raw.end()};
}
