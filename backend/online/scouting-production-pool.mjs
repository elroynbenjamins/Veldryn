/** Production pool. A request can only bind a server-verified Auth identity. */
import {SCOUTING_PRODUCTION_LOGIN as login,scopedScoutingPool} from './scouting-production-scope';
const project='nyjwigipamnvpdvpauuv';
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
 return {forAccount:accountId=>scopedScoutingPool(raw,accountId),close:()=>raw.end()};
}
