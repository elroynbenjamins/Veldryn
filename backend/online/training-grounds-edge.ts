/** Explicit development-only Training Grounds entry. This file is NOT part
 * of canonical game deployments. It has no production origin support. */
import {trainingGroundsHandler,type TrainingSaved} from './training-grounds';
declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(request:Request)=>Promise<Response>):void};
const origin=Deno.env.get('SUPABASE_URL')??'',configured=Deno.env.get('TRAINING_GROUNDS_PREVIEW_ORIGIN')??'';
const production='https://nyjwigipamnvpdvpauuv.supabase.co';
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'',anon=Deno.env.get('SUPABASE_ANON_KEY')??'';
const allowed=new Set((Deno.env.get('TRAINING_GROUNDS_PREVIEW_ACCOUNTS')??'').split(',').map(x=>x.trim()).filter(x=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)));
const enabled=Deno.env.get('TRAINING_GROUNDS_PREVIEW_ENABLED')==='true'&&origin===configured&&origin!==production&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(origin)&&Boolean(service&&anon&&allowed.size);
const read=async(path:string,init?:RequestInit)=>{
 const r=await fetch(origin+path,{...init,headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'}});
 if(!r.ok)throw Error('training_unavailable');return r.json();
};
const handler=trainingGroundsHandler({
 authenticate:async token=>{
  const r=await fetch(origin+'/auth/v1/user',{headers:{apikey:anon,Authorization:'Bearer '+token}});if(!r.ok)return null;
  const u=await r.json();return typeof u.id==='string'?u.id:null;
 },
 readSaved:async account=>{
  // A GET on the existing row, never the canonical load RPC (which may
  // insert a missing save) or a state-changing gameplay command.
  const rows=await read('/rest/v1/online_game_states?select=account_id,character_id,revision,state&account_id=eq.'+encodeURIComponent(account));
  if(!Array.isArray(rows)||rows.length!==1)return null;
  const r=rows[0];return {accountId:r.account_id,characterId:r.character_id,revision:r.revision,state:r.state} as TrainingSaved;
 },
 readTree:args=>read('/rest/v1/rpc/read_gameplay_tree_server_v2',{method:'POST',body:JSON.stringify(args)}),
 now:Date.now,authorityFromMs:Number(Deno.env.get('TRAINING_GROUNDS_TREE_FROM_MS')??'0'),keystonesEnabled:Deno.env.get('TRAINING_GROUNDS_KEYSTONES')==='true',
},enabled,allowed);
Deno.serve(request=>new URL(request.url).origin!==origin?Promise.resolve(new Response(null,{status:404})):handler(request));
