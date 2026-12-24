import {versionedFetch as fetch} from './versioned-fetch';
import {supabase,supabasePublicEndpoint,supabasePublicKey,edgeFunctionRegionHeaders} from './supabase';
import {guildBossGearAsk,guildBossGearRuleFrom,readGuildBossGear,type GuildBossGearRule,type GuildBossGearView} from '../core/guild-boss-attempt';

let rule:GuildBossGearRule|null=null;
/** True once the server has shown a gear factor: only then does a raid start through the gear route. */
export const guildBossGearCounts=():boolean=>rule?.on===true;
/** The gear factor and build the next Guild boss attempt would use. Null when the server cannot say (an older
 * server, the rule is off, no session, an outage): the screen then shows nothing rather than a guess. */
export async function loadGuildBossGear():Promise<GuildBossGearView|null>{
 try{
  if(!guildBossGearAsk(rule,Date.now()))return null;
  if(!supabase||!supabasePublicEndpoint||!supabasePublicKey)return null;
  const {data:{session}}=await supabase.auth.getSession();
  if(!session)return null;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await fetch(`${supabasePublicEndpoint}/functions/v1/gameplay?view=guild-boss`,{method:'GET',signal:controller.signal,
    headers:{...edgeFunctionRegionHeaders,Authorization:`Bearer ${session.access_token}`,apikey:supabasePublicKey}});
   if(!response.ok)return null;
   const body:unknown=await response.json().catch(()=>null);
   rule=guildBossGearRuleFrom(body,Date.now())??rule;
   return readGuildBossGear(body);
  }finally{clearTimeout(timeout);}
 }catch{return null;}
}
