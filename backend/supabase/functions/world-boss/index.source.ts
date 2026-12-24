/**
 * World Boss Edge function (`/functions/v1/world-boss`).
 *
 * One POST per command: {action:'overview'|'attack'|'donate'|'open_chest'|'buy'|'rankings'|'replay',...}.
 * The account is the verified session's user; nothing in the body can choose it.
 *
 * Release switch (both must allow it):
 *   - environment `VELDRYN_WORLD_BOSS_ENABLED` — anything but "false";
 *   - `public.ops_remote_config` row `feature.world_boss.live`, server_only json:
 *       {"mode":"all"}  or  {"mode":"accounts","accounts":["<uuid>",...]}
 * Without the row the function answers 404 `feature_disabled` to everyone.
 * Secret `WORLD_BOSS_CHEST_SECRET` (64 hex characters) decides chest rolls and
 * must never change while an event is open.
 */
import postgres from 'npm:postgres@3.4.3';
import type {WorldBossPgV110,WorldBossSqlV110} from '../../../src/server/combat/v2/world-boss-store-pg-v110';
import {createWorldBossLiveRuntimeV112} from '../../../online/world-boss-runtime-live-v112';
import {parseWorldBossGateV112,worldBossGateAllowsV112,type WorldBossGateV112} from '../../../online/world-boss-gate-v112';

export const WORLD_BOSS_GATE_KEY_V112='feature.world_boss.live';
const GATE_SQL="select current_value from public.ops_remote_config where config_key=$1 and enabled is true and exposure='server_only' and value_type='json' "+
 "and rollout_percent=100 and (active_from is null or active_from<=statement_timestamp()) and (active_until is null or active_until>statement_timestamp())";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[89ab0-9a-f]{12}$/i;

const deno=(globalThis as unknown as {Deno:{env:{get(name:string):string|undefined};serve(handler:(req:Request)=>Promise<Response>):unknown}}).Deno;
const url=deno.env.get('SUPABASE_URL')??'',dbUrl=deno.env.get('SUPABASE_DB_URL')??'',anonKey=deno.env.get('SUPABASE_ANON_KEY')??'';
const secretHex=deno.env.get('WORLD_BOSS_CHEST_SECRET')??'';
const flag=()=>deno.env.get('VELDRYN_WORLD_BOSS_ENABLED')!=='false';
const chestSecret=/^[0-9a-f]{64}$/i.test(secretHex)?Uint8Array.from(secretHex.match(/../g)!,byte=>parseInt(byte,16)):null;
const client=url&&dbUrl&&anonKey&&chestSecret?postgres(dbUrl,{prepare:false,max:3,connect_timeout:5,idle_timeout:15}):null;
const reply=(status:number,body:unknown)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const reject=(status:number,error:string)=>reply(status,{ok:false,error});

type Conn={unsafe(sql:string,args?:never[]):Promise<unknown>};
const sqlOn=(conn:Conn):WorldBossSqlV110=>({query:async <T extends object>(statement:string,parameters:readonly unknown[])=>
 ({rows:await conn.unsafe(statement,[...parameters] as never[]) as T[]})});
const pg:WorldBossPgV110|null=client?{...sqlOn(client as unknown as Conn),
 async transaction<T>(work:(sql:WorldBossSqlV110)=>Promise<T>):Promise<T>{
  const conn=await client.reserve();
  try{
   await conn.unsafe('BEGIN');
   try{
    await conn.unsafe("set local lock_timeout='4s'");
    await conn.unsafe("set local statement_timeout='20s'");
    const result=await work(sqlOn(conn as unknown as Conn));
    await conn.unsafe('COMMIT');
    return result;
   }catch(error){await conn.unsafe('ROLLBACK').catch(()=>{});throw error;}
  }finally{conn.release();}
 }}:null;
const runtime=pg&&chestSecret?createWorldBossLiveRuntimeV112({pg,chestSecret}):null;

deno.serve(async(req)=>{
 if(!client||!runtime||!flag())return reject(404,'feature_disabled');
 if(req.method!=='POST')return reject(405,'method_not_allowed');
 const authorization=req.headers.get('authorization')??'';
 if(authorization.length>8192||!/^Bearer [^\s]+$/.test(authorization))return reject(401,'auth_required');
 let gate:WorldBossGateV112|null;
 try{gate=parseWorldBossGateV112(await client.unsafe(GATE_SQL,[WORLD_BOSS_GATE_KEY_V112]) as unknown as {current_value:unknown}[]);}
 catch{return reject(503,'world_boss_unavailable');}
 if(!gate)return reject(404,'feature_disabled');
 let accountId:string;
 try{
  const user=await fetch(url+'/auth/v1/user',{headers:{Authorization:authorization,apikey:anonKey},signal:AbortSignal.timeout(8000)});
  if(!user.ok)return user.status===401||user.status===403?reject(401,'auth_required'):reject(503,'world_boss_unavailable');
  const identity:unknown=await user.json();
  if(!identity||typeof identity!=='object'||!('id' in identity)||typeof identity.id!=='string'||!UUID.test(identity.id))return reject(401,'auth_required');
  accountId=identity.id.toLowerCase();
 }catch{return reject(503,'world_boss_unavailable');}
 // A tester-only release answers everyone else exactly as if the feature did not exist.
 if(!worldBossGateAllowsV112(gate,accountId))return reject(404,'feature_disabled');
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reject(415,'invalid_content_type');
 let body:unknown;
 try{
  const text=await req.text();
  if(text.length>4096)return reject(413,'request_too_large');
  body=JSON.parse(text);
 }catch{return reject(400,'invalid_json');}
 try{
  const result=await runtime.handle({accountId},body);
  // A rule violation is an answer the screen shows, not a failure of the service.
  return result.ok?reply(200,{ok:true,data:result.data}):reply(409,{ok:false,error:result.code});
 }catch(error){
  console.error('world_boss_command_failed',error instanceof Error?error.message:'unknown');
  return reject(503,'world_boss_unavailable');
 }
});
