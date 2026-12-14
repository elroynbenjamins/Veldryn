import {coopHandler} from './coop';
import {withReleaseGate,releasePolicyLoader} from './release-gate';
import {GameplayError} from './gameplay';
import {gameplayCompactSkillCompilerAvailableV2} from './gameplay-tree-authority-v2';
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
const skillAuthority=Deno.env.get('COOP_SKILL_TREE_AUTHORITY')==='true'&&gameplayCompactSkillCompilerAvailableV2();
if((treeAuthority||skillAuthority)&&(!Number.isSafeInteger(treeFrom)||treeFrom<=0))throw Error('coop_choice_activation_configuration');
if(skillAuthority&&!treeAuthority)throw Error('coop_choice_skills_requires_tree_authority');
// Share only in-flight verification for the exact same bearer token.
// A subsequent request still verifies with Auth; never cache successful identity.
const authReads=new RequestSingleflight<string|null>();
Deno.serve(withReleaseGate(coopHandler({
 statTreeAuthorityFromMs:treeAuthority?treeFrom:undefined,
 coopSkillTreeAuthorityFromMs:skillAuthority?treeFrom:undefined,
 authenticate:token=>authReads.run(token,async()=>{const response=await fetch(`${url}/auth/v1/user`,{headers:{apikey:anonKey,Authorization:`Bearer ${token}`}});if(!response.ok)return null;const user=await response.json();return typeof user.id==='string'?user.id:null;}),
 rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{const response=await fetch(`${url}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:serviceKey,Authorization:`Bearer ${serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args)});const body=await response.json();if(!response.ok){if(body.code==='P0001')throw new GameplayError(body.message);throw new Error('database_unavailable');}return body as T;},
 randomId:()=>crypto.randomUUID(),randomRoll:()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296,
}),releasePolicyLoader(url,anonKey)));
