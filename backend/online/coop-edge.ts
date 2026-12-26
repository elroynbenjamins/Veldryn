import {coopHandler} from './coop';
import {coopSavedSkillCompilerAvailableV2} from './coop-loadout';
import {withReleaseGate,releasePolicyLoader} from './release-gate';
import {GameplayError} from './gameplay';
import {RequestSingleflight} from '../../apps/mobile/src/core/request-singleflight';
declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(request:Request)=>Promise<Response>):void};
const url=Deno.env.get('SUPABASE_URL')!,serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,anonKey=Deno.env.get('SUPABASE_ANON_KEY')!;
if(!url||!serviceKey||!anonKey)throw new Error('server_configuration_missing');
const treeFrom=Number(Deno.env.get('COOP_STAT_TREE_ACTIVE_FROM_MS')??'0');
const treeAuthority=Deno.env.get('COOP_STAT_TREE_AUTHORITY')==='true';
/** This bundle is built with the legacy Edge isolation plugin and no compact
 * skill mode, so its class catalogue is empty and its skill compiler is a
 * throwing shim. gameplay's edge.ts already refuses to arm skills against such
 * a bundle; co-op did not, so setting the flag here would have broken every
 * co-op loadout derivation rather than simply leaving skills off. */
const skillAuthority=Deno.env.get('COOP_SKILL_TREE_AUTHORITY')==='true'&&coopSavedSkillCompilerAvailableV2();
if((treeAuthority||skillAuthority)&&(!Number.isSafeInteger(treeFrom)||treeFrom<=0))throw Error('coop_choice_activation_configuration');
if(skillAuthority&&!treeAuthority)throw Error('coop_choice_skills_requires_tree_authority');
// Independent co-op keystone gate, layered on the skill lane it needs. Like
// gameplay's talent gate this is deliberately not a single switch: the saved
// Stat Tree must be live with a valid active-from timestamp, and the compiled
// 2.0 skill lane must genuinely be armed in this bundle, before a keystone is
// published onto a loadout or executed in a run. Keystones are Gems 2.0
// effects, so without that runtime there is nothing to execute them. A stale
// deployment secret on a bundle whose compiler is still a shim stays dark
// rather than throwing, exactly as the skill flag above does.
const keystoneRequested=Deno.env.get('COOP_KEYSTONE_AUTHORITY')==='true';
const keystoneAuthority=keystoneRequested&&treeAuthority&&skillAuthority&&Number.isSafeInteger(treeFrom)&&treeFrom>0;
if(keystoneRequested&&!keystoneAuthority)console.warn('coop_keystone_authority_disabled_missing_prerequisite');
// Share only in-flight verification for the exact same bearer token.
// A subsequent request still verifies with Auth; never cache successful identity.
const authReads=new RequestSingleflight<string|null>();
Deno.serve(withReleaseGate(coopHandler({
 achievementReceiptsEnabled:Deno.env.get('ACHIEVEMENTS_RECEIPTS_ENABLED')==='true',
 partySigilGearSecretV1:Deno.env.get('PARTY_SIGIL_GEAR_SECRET_V1'),
 statTreeAuthorityFromMs:treeAuthority?treeFrom:undefined,
 coopSkillTreeAuthorityFromMs:skillAuthority?treeFrom:undefined,
 coopKeystoneAuthorityFromMs:keystoneAuthority?treeFrom:undefined,
 authenticate:token=>authReads.run(token,async()=>{const response=await fetch(`${url}/auth/v1/user`,{headers:{apikey:anonKey,Authorization:`Bearer ${token}`}});if(!response.ok)return null;const user=await response.json();return typeof user.id==='string'?user.id:null;}),
 rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{const response=await fetch(`${url}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:serviceKey,Authorization:`Bearer ${serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args)});const body=await response.json();if(!response.ok){if(body.code==='P0001')throw new GameplayError(body.message);throw new Error('database_unavailable');}return body as T;},
 randomId:()=>crypto.randomUUID(),randomRoll:()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296,
}),releasePolicyLoader(url,anonKey)));
