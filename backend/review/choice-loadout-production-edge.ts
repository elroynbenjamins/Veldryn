/** Production save-only pilot, controlled by the existing server-only
 * Operations config. An explicit environment false is an emergency stop.
 * No gameplay/coop deployment, combat activation, or caller-selected identity. */
import postgres from 'npm:postgres@3.4.3';
import {createProductionChoiceHttpV2,PRODUCTION_CHOICE_PROJECT_URL} from './choice-loadout-staging-http';
import {choiceDatabaseMatchesProjectV2} from './choice-loadout-project-scope';
import {CHOICE_PRODUCTION_SAVE_GATE_KEY,CHOICE_PRODUCTION_SAVE_GATE_SQL,parseProductionChoiceSaveGateV2,sameProductionChoiceSaveGateV2} from './choice-loadout-production-gate';
import type {CombatV2SqlPool} from '../src/server/combat/v2/solo-reward-transactional-store';
const deno=(globalThis as unknown as {Deno:{env:{get(name:string):string|undefined};serve(handler:(req:Request)=>Promise<Response>):unknown}}).Deno;
const url=deno.env.get('SUPABASE_URL')??'',dbUrl=deno.env.get('SUPABASE_DB_URL')??'',anonKey=deno.env.get('SUPABASE_ANON_KEY')??'';
const flag=()=>deno.env.get('VELDRYN_PRODUCTION_CHOICE_SAVE_ENABLED')!=='false';
const productionRef='nyjwigipamnvpdvpauuv';
const configured=url===PRODUCTION_CHOICE_PROJECT_URL&&!!anonKey&&choiceDatabaseMatchesProjectV2(dbUrl,productionRef);
const client=configured?postgres(dbUrl,{prepare:false,max:2,connect_timeout:5,idle_timeout:15}):null;
const reject=(status:number,error:string)=>Response.json({ok:false,error,definitive:false},{status,headers:{'Cache-Control':'no-store'}});
deno.serve(async(req)=>{
 if(!client||!flag())return reject(404,'feature_disabled');
 if(req.method!=='POST')return reject(405,'method_not_allowed');
 if(!/^Bearer [^\s]+$/.test(req.headers.get('authorization')??''))return reject(401,'auth_required');
 let gate:Awaited<ReturnType<typeof parseProductionChoiceSaveGateV2>>;
 try{
  gate=parseProductionChoiceSaveGateV2(await client.unsafe(CHOICE_PRODUCTION_SAVE_GATE_SQL,[CHOICE_PRODUCTION_SAVE_GATE_KEY]) as unknown as {current_value:unknown}[]);
 }catch{return reject(503,'loadout_unavailable');}
 if(!gate||!flag())return reject(404,'feature_disabled');
 const pinned=gate;
 const pool:CombatV2SqlPool={async connect(){
  if(!flag())throw Error('choice_production_disabled');
  const conn=await client.reserve();
  return {query:async <Row>(sql:string,args:readonly unknown[]=[])=>{
   const rows=await conn.unsafe(sql,[...args] as never[]) as unknown as Row[];
   if(sql==='BEGIN')try{
    await conn.unsafe("set local lock_timeout='3s'");
    await conn.unsafe("set local statement_timeout='8s'");
    const current=parseProductionChoiceSaveGateV2(await conn.unsafe(CHOICE_PRODUCTION_SAVE_GATE_SQL+' for share',[CHOICE_PRODUCTION_SAVE_GATE_KEY]) as unknown as {current_value:unknown}[]);
    if(!flag()||!sameProductionChoiceSaveGateV2(pinned,current))throw Error('choice_production_gate_changed');
   }catch(e){await conn.unsafe('ROLLBACK').catch(()=>{});throw e;}
   return {rows};
  },release:()=>conn.release()};
 }};
 return createProductionChoiceHttpV2({projectUrl:url,anonKey,enabled:flag,allowlistedAccounts:pinned.accounts,allowAllAccounts:pinned.mode==='all',pool,fetchUser:fetch})(req);
});
