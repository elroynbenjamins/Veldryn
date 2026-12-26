/** Production-only dedicated Party formation function. Never add this entry
 * to canonical co-op build or the private staging rehearsal tool. */
import {partyFormationProductionHandler,partyFormationProductionHost,partyFormationProductionPath,PARTY_FORMATION_PRODUCTION_ORIGIN} from './party-formation-production';
import {withReleaseGate,releasePolicyLoader} from './release-gate';
import {GameplayError} from './gameplay';
import {RequestSingleflight} from '../../apps/mobile/src/core/request-singleflight';
declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(request:Request)=>Promise<Response>):void};
const url=Deno.env.get('SUPABASE_URL'),serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anonKey=Deno.env.get('SUPABASE_ANON_KEY');
if(url!==PARTY_FORMATION_PRODUCTION_ORIGIN)throw Error('party_formation_production_origin_required');
if(!serviceKey||!anonKey)throw Error('server_configuration_missing');
// Dedicated private switches, not the generic production co-op flags.
const enabled=Deno.env.get('PARTY_FORMATION_AUTHORITY_V1')==='true';
const from=Number(Deno.env.get('PARTY_FORMATION_TREE_ACTIVE_FROM_MS')??'0');
if(enabled&&(!Number.isSafeInteger(from)||from<=0))throw Error('party_formation_authority_configuration');
const keystones=enabled&&Deno.env.get('PARTY_FORMATION_KEYSTONE_AUTHORITY_V1')==='true';
// Tester controls are not released unless explicitly enabled. The existing
// tester RPC has no receipt id; status read is required after uncertain actions.
const tests=enabled&&Deno.env.get('PARTY_FORMATION_TEST_CONTROLS_V1')==='true';
const authReads=new RequestSingleflight<string|null>();
const handler=withReleaseGate(partyFormationProductionHandler({
 statTreeAuthorityFromMs:enabled?from:undefined,coopSkillTreeAuthorityFromMs:enabled?from:undefined,
 coopKeystoneAuthorityFromMs:keystones?from:undefined,
 authenticate:token=>authReads.run(token,async()=>{const r=await fetch(`${url}/auth/v1/user`,{headers:{apikey:anonKey,Authorization:`Bearer ${token}`}});if(!r.ok)return null;const user=await r.json();return typeof user.id==='string'?user.id:null;}),
 rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{const r=await fetch(`${url}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:serviceKey,Authorization:`Bearer ${serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args)});const body=await r.json();if(!r.ok){if(body.code==='P0001')throw new GameplayError(body.message);throw Error('database_unavailable');}return body as T;},
 randomId:()=>crypto.randomUUID(),randomRoll:()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296,
},enabled,tests),releasePolicyLoader(url,anonKey));
Deno.serve(async(request:Request)=>{
 const ingress=new URL(request.url);
 if(!partyFormationProductionHost(ingress.host)||!partyFormationProductionPath(ingress.pathname))return new Response(JSON.stringify({error:'party_formation_route_only'}),{status:404,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 return handler(request);
});
