/** Production-scoped SAVE-ONLY pilot candidate. Disabled by default; no gameplay or auto deploy. */
import postgres from 'npm:postgres@3.4.3';
import {createProductionChoiceHttpV2,PRODUCTION_CHOICE_PROJECT_URL} from './choice-loadout-staging-http';
import {choiceDatabaseMatchesProjectV2} from './choice-loadout-project-scope';
import type {CombatV2SqlPool} from '../src/server/combat/v2/solo-reward-transactional-store';
const deno=(globalThis as unknown as {Deno:{env:{get(name:string):string|undefined};serve(handler:(req:Request)=>Promise<Response>):unknown}}).Deno;
const url=deno.env.get('SUPABASE_URL')??'',dbUrl=deno.env.get('SUPABASE_DB_URL')??'';
const flag=()=>deno.env.get('VELDRYN_PRODUCTION_CHOICE_SAVE_ENABLED')==='true';
const accounts=(deno.env.get('VELDRYN_PRODUCTION_CHOICE_ACCOUNT_IDS')??'').split(',').map(s=>s.trim()).filter(Boolean);
// Reject any staging or mismatched database even if the pilot flag is set.
const productionRef='nyjwigipamnvpdvpauuv';
function isProductionConnection(){return choiceDatabaseMatchesProjectV2(dbUrl,productionRef);}
const configured=url===PRODUCTION_CHOICE_PROJECT_URL&&isProductionConnection();
const client=configured?postgres(dbUrl,{prepare:false,max:2,connect_timeout:5,idle_timeout:15}):null;
const pool:CombatV2SqlPool={async connect(){
 if(!client||!flag())throw Error('choice_production_disabled');
 const conn=await client.reserve();
 return {query:async <Row>(sql:string,args:readonly unknown[]=[])=>{
  const rows=await conn.unsafe(sql,[...args] as never[]) as unknown as Row[];
  if(sql==='BEGIN')try{await conn.unsafe("set local lock_timeout='3s'");await conn.unsafe("set local statement_timeout='8s'");}catch(e){await conn.unsafe('ROLLBACK').catch(()=>{});throw e;}
  return {rows};
 },release:()=>conn.release()};
}};
deno.serve(createProductionChoiceHttpV2({projectUrl:url,anonKey:deno.env.get('SUPABASE_ANON_KEY')??'',enabled:()=>configured&&flag(),allowlistedAccounts:accounts,pool,fetchUser:fetch}));
