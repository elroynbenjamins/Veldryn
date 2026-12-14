// Explicit activation, exact project and disposable-account allowlist required.
// Production additionally requires the independent production-pilot gate.
// Never uses SUPABASE_DB_URL (administrator) or a service-role key.
import {createClient} from 'npm:@supabase/supabase-js@2.115.0';
import postgres from 'npm:postgres@3.4.3';
import {createAppleErasureEdgeHost} from '../_shared/apple-erasure-edge-host.mjs';

const host=createAppleErasureEdgeHost({
 env:(name:string)=>Deno.env.get(name),
 createAuth:(url:string,key:string)=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}).auth,
 openPool:(url:string)=>{
  const sql=postgres(url,{prepare:false,max:2,ssl:'require',connect_timeout:5,idle_timeout:15,max_lifetime:300});
  return {query:async(statement:string,args:unknown[])=>({rows:await sql.unsafe(statement,args as never[])}),close:()=>sql.end({timeout:1})};
 }
});
Deno.serve(host);
