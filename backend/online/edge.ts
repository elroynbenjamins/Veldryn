import {gameplayHandler,GameplayError,type GameplayServices} from './gameplay';
import {supportStopAllHandler} from './support-stop-all-activities';
import {gameplayCompactSkillCompilerAvailableV2} from './gameplay-tree-authority-v2';
import type {ChronicleSnapshot} from './remembrance-chronicle';
import {withReleaseGate,releasePolicyLoader} from './release-gate';
import {regionalCombatHandlerV1} from './regional-combat';
import {guildShopReadHandler,guildShopDailyClaimHandler,guildShopPurchaseHandler,guildShopEventClaimHandler,guildConstructionDonationHandler,guildBankDepositHandler,guildShopWeeklyClaimHandler,type GuildShopReadServices} from './guild-shop-read';
import {guildSkillsReadHandler,guildSkillsUpgradeHandler,type GuildSkillsServices} from './guild-skills-read';
import {guildBossAttemptHandlerV1,guildBossGearReadHandlerV1} from './guild-boss-gear-v1';
import {LIVE_MODE_GATE_KEYS_V1,liveModesLoaderV1,type TesterGateRowV1} from './tester-gate-v1';
import {soloHuntTalentRuntimeFactoryV2} from './solo-hunt-talent-authority-v2';
// Supabase Edge keeps the worker alive for promises passed here after the response is sent.
declare const EdgeRuntime:{waitUntil?(work:Promise<unknown>):void}|undefined;
declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(request:Request)=>Promise<Response>):void};
const url=Deno.env.get('SUPABASE_URL')!,serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,anonKey=Deno.env.get('SUPABASE_ANON_KEY')!;
if(!url||!serviceKey||!anonKey)throw new Error('server_configuration_missing');
type SessionUser={id?:unknown;app_metadata?:{admin_qa?:unknown;roles?:unknown}};
// Concurrent handlers for the same token share only the in-flight Auth lookup. The entry is
// removed as soon as it settles, so later requests still revalidate revoked sessions.
const sessionLookups=new Map<string,Promise<SessionUser|null>>();
const sessionUser=(token:string):Promise<SessionUser|null>=>{
 const pending=sessionLookups.get(token);if(pending)return pending;
 const lookup=(async()=>{try{const response=await fetch(`${url}/auth/v1/user`,{headers:{apikey:anonKey,Authorization:`Bearer ${token}`}});if(!response.ok)return null;return await response.json() as SessionUser;}finally{sessionLookups.delete(token);}})();
 sessionLookups.set(token,lookup);return lookup;
};
async function authenticatePlayer(token:string){
 const user=await sessionUser(token);
 if(typeof user?.id!=='string'||!user.id)return null;
 const meta=user.app_metadata??{};
 return {accountId:user.id,adminQa:meta.admin_qa===true||(Array.isArray(meta.roles)&&meta.roles.includes('admin_qa'))};
}
// Separate regional-only gate. General hunt/Co-op settlement is not activated here.
const treeFrom=Number(Deno.env.get('REGIONAL_STAT_TREE_ACTIVE_FROM_MS')??'0');
if(Deno.env.get('REGIONAL_STAT_TREE_AUTHORITY')==='true'&&(!Number.isSafeInteger(treeFrom)||treeFrom<=0))throw Error('choice_stats_activation_configuration');
// Saved 2.0.1 skills use the same reviewed cutover as the Stat Tree. The
// compiler is bundled from the shared engine; the flags remain independent so
// a rollback can disable skill execution without disabling saved Stat Trees.
// Both current gameplay bundle modes isolate the full regional skill engine.
// A stale deployment secret must not route regional combat into its throwing shim.
const regionalSkillRequested=Deno.env.get('REGIONAL_SKILL_TREE_AUTHORITY')==='true';
const regionalSkillAuthority=false;
if(regionalSkillRequested)console.warn('gameplay_regional_skill_authority_disabled_missing_engine');
const compactSkillRequested=Deno.env.get('COMPACT_SKILL_TREE_AUTHORITY')==='true';
const compactSkillAuthority=compactSkillRequested&&gameplayCompactSkillCompilerAvailableV2();
if(compactSkillRequested&&!compactSkillAuthority)console.warn('gameplay_compact_skill_authority_disabled_missing_compiler');
if((regionalSkillAuthority||compactSkillAuthority)&&(!Number.isSafeInteger(treeFrom)||treeFrom<=0))throw Error('choice_skills_activation_configuration');
const soloTreeFrom=Number(Deno.env.get('SOLO_STAT_TREE_ACTIVE_FROM_MS')??'0');
if(Deno.env.get('SOLO_STAT_TREE_AUTHORITY')==='true'&&(!Number.isSafeInteger(soloTreeFrom)||soloTreeFrom<=0))throw Error('solo_choice_stats_activation_configuration');
// Independent 2.0.6 ordinary-hunt talent gate. It is deliberately not a
// single switch: the frozen solo Stat Tree must be live with a valid
// active-from timestamp, and the compact skill compiler must really be in
// this bundle, before any settlement executes a talent. A stale deployment
// secret on a bundle without the compiler must stay dark rather than throw.
const soloTalentRequested=Deno.env.get('SOLO_TALENT_AUTHORITY')==='true';
const soloTalentAuthority=soloTalentRequested&&Deno.env.get('SOLO_STAT_TREE_AUTHORITY')==='true'&&Number.isSafeInteger(soloTreeFrom)&&soloTreeFrom>0&&compactSkillAuthority;
if(soloTalentRequested&&!soloTalentAuthority)console.warn('gameplay_solo_talent_authority_disabled_missing_prerequisite');
// Menu visibility of the hidden modes travels with the game load every signed-in client already does.
const liveModes=liveModesLoaderV1(async()=>{
 const response=await fetch(`${url}/rest/v1/ops_remote_config?select=config_key,current_value,enabled,exposure,value_type,rollout_percent,active_from,active_until&config_key=in.(${Object.values(LIVE_MODE_GATE_KEYS_V1).join(',')})`,
  {headers:{apikey:serviceKey,Authorization:`Bearer ${serviceKey}`},signal:AbortSignal.timeout(1000)});
 if(!response.ok)throw Error('live_modes_unavailable');
 return await response.json() as TesterGateRowV1[];
});
const services:GameplayServices={
 liveModes,
 soloStatTreeAuthorityFromMs:Deno.env.get('SOLO_STAT_TREE_AUTHORITY')==='true'?soloTreeFrom:undefined,
 soloTalentAuthority,
 soloTalentRuntimeFactory:soloHuntTalentRuntimeFactoryV2,
 soloStatTreeLiveRefresh:Deno.env.get('SOLO_STAT_TREE_LIVE_REFRESH')==='true',
 statTreeAuthorityFromMs:Deno.env.get('REGIONAL_STAT_TREE_AUTHORITY')==='true'?treeFrom:undefined,
 regionalSkillTreeAuthorityFromMs:regionalSkillAuthority?treeFrom:undefined,
 compactSkillTreeAuthorityFromMs:compactSkillAuthority?treeFrom:undefined,
 compactSnapshotWireV1:Deno.env.get('GAMEPLAY_COMPACT_WIRE_V1')==='true',
 // Both opt-in flags require the unified server schema and completed rendering QA.
 ultraLuxeGrantAuthority:Deno.env.get('ULTRA_LUXE_GRANT_AUTHORITY')==='true',
 ultraLuxeFullSetAuthority:Deno.env.get('ULTRA_LUXE_FULL_SET_AUTHORITY')==='true',
 // The 2.0 starter handoff is a server-owned release policy, never client-controlled.
 earlyStarterChoiceAuthority:true,
 authenticate:async token=>(await authenticatePlayer(token))?.accountId??null,
 rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{const response=await fetch(`${url}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:serviceKey,Authorization:`Bearer ${serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args)});const body=await response.json();if(!response.ok){if(body.code==='P0001')throw new GameplayError(body.message);if(body.code==='23505')throw new GameplayError('This character name is already used on your account.');throw new Error('database_unavailable');}return body as T;},
 background:typeof EdgeRuntime!=='undefined'&&typeof EdgeRuntime?.waitUntil==='function'?work=>EdgeRuntime!.waitUntil!(work):undefined,
 randomId:()=>crypto.randomUUID(),randomRoll:()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296,
};
// Default off. Enable only after the cutover and custody migrations, and
// regenerate the committed gameplay Edge bundle before deployment.
if(Deno.env.get('SCOUTING_HOSTED_GATEWAY_V1')==='true'){
 services.scoutingCutoverPhase=async accountId=>{
  try{
   const phase=await services.rpc<unknown>('scouting_cutover_phase_server_v1',{p_account_id:accountId});
   if(phase==='legacy'||phase==='drain'||phase==='scouting')return phase;
  }catch{/* fail closed for new legacy dispatch only */}
  throw new GameplayError('scouting_cutover_unavailable',503);
 };
 services.scoutingHostedCustodyAuthority=true;
}
// Off until the reviewed service-only RPCs and storage are installed and tested.
if(Deno.env.get('REMEMBRANCE_2026_AUTHORITY')==='true'){
 services.remembranceAuthority=async accountId=>{
  const value=await services.rpc<{accountCreatedAtMs:number;releasedSourceEventIds:string[];festivalReleased:boolean}>('remembrance_authority_server_2026',{p_account_id:accountId});
  if(!value||!Number.isSafeInteger(value.accountCreatedAtMs)||value.accountCreatedAtMs<0||
   typeof value.festivalReleased!=='boolean'||!Array.isArray(value.releasedSourceEventIds)||value.releasedSourceEventIds.some(id=>typeof id!=='string'))throw Error('remembrance_authority_invalid');
  return value;
 };
 services.remembranceChronicleRepository={readFrozen:(accountId,year)=>services.rpc<ChronicleSnapshot|null>('remembrance_chronicle_read_server_2026',{p_account_id:accountId,p_year:year})};
}
const gameplay=gameplayHandler(services,authenticatePlayer),regionalCombat=regionalCombatHandlerV1(services);
const guildShopServices:GuildShopReadServices={
 authenticate:services.authenticate,
 rpc:services.rpc,
 batchSnapshotEnabled:Deno.env.get('GUILD_SHOP_BATCH_SNAPSHOT_V1')==='true',
 guildLevelForAccount:accountId=>services.rpc<number|null>('guild_shop_guild_level_server_v1',{p_account_id:accountId}),
};
const guildShop=guildShopReadHandler(guildShopServices);
const guildShopClaim=guildShopDailyClaimHandler(guildShopServices);
const guildShopPurchase=guildShopPurchaseHandler(guildShopServices);
const guildShopEventClaim=guildShopEventClaimHandler(guildShopServices);
const guildConstructionDonation=guildConstructionDonationHandler(guildShopServices);
const guildBankDeposit=guildBankDepositHandler(guildShopServices);
const guildShopWeeklyClaim=guildShopWeeklyClaimHandler(guildShopServices);
const guildSkillsServices:GuildSkillsServices={authenticate:services.authenticate,rpc:services.rpc};
const guildSkillsRead=guildSkillsReadHandler(guildSkillsServices);
const guildSkillsUpgrade=guildSkillsUpgradeHandler(guildSkillsServices);
const guildBossGearServices={authenticate:services.authenticate,rpc:services.rpc,enabled:Deno.env.get('GUILD_BOSS_GEAR_V1')==='true'};
const guildBossAttempt=guildBossAttemptHandlerV1(guildBossGearServices);
const guildBossGearRead=guildBossGearReadHandlerV1(guildBossGearServices);
const supportStopAll=supportStopAllHandler(services,serviceKey,Deno.env.get('SUPPORT_ACTIVITY_RECOVERY_V1')==='true');
const playerRoutes=withReleaseGate(async request=>{
 const route=new URL(request.url);
 if(route.pathname.includes('/regional-combat'))return regionalCombat(request);
 if(route.searchParams.get('view')==='guild-shop'){
  if(route.searchParams.get('action')==='purchase')return guildShopPurchase(request);
  if(route.searchParams.get('action')==='event-claim')return guildShopEventClaim(request);
  if(route.searchParams.get('action')==='donate')return guildConstructionDonation(request);
  if(route.searchParams.get('action')==='bank-deposit')return guildBankDeposit(request);
  if(route.searchParams.get('action')==='weekly-claim')return guildShopWeeklyClaim(request);
  return request.method==='POST'?guildShopClaim(request):guildShop(request);
 }
 if(route.searchParams.get('view')==='guild-boss')return route.searchParams.get('action')==='attempt'?guildBossAttempt(request):guildBossGearRead(request);
 if(route.searchParams.get('view')==='guild-skills'){
  if(route.searchParams.get('action')==='upgrade')return guildSkillsUpgrade(request);
  return guildSkillsRead(request);
 }
 return gameplay(request);
},releasePolicyLoader(url,anonKey));
Deno.serve(request=>new URL(request.url).searchParams.get('view')==='support-stop-all'?supportStopAll(request):playerRoutes(request));
