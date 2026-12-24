import {versionedFetch as fetch} from './versioned-fetch';
import {supabase,supabasePublicEndpoint,supabasePublicKey,edgeFunctionRegionHeaders} from './supabase';
import {readGuildBossGear,type GuildBossGearView} from '../core/guild-boss-attempt';

/** The gear factor and build the next Guild boss attempt would use. Null when the server cannot say (an older
 * server, no session, an outage): the screen then shows nothing rather than a guess. */
export async function loadGuildBossGear():Promise<GuildBossGearView|null>{
 try{
  if(!supabase||!supabasePublicEndpoint||!supabasePublicKey)return null;
  const {data:{session}}=await supabase.auth.getSession();
  if(!session)return null;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await fetch(`${supabasePublicEndpoint}/functions/v1/gameplay?view=guild-boss`,{method:'GET',signal:controller.signal,
    headers:{...edgeFunctionRegionHeaders,Authorization:`Bearer ${session.access_token}`,apikey:supabasePublicKey}});
   return response.ok?readGuildBossGear(await response.json().catch(()=>null)):null;
  }finally{clearTimeout(timeout);}
 }catch{return null;}
}
