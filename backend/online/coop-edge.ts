import {coopHandler} from './coop';
import {withReleaseGate,releasePolicyLoader} from './release-gate';
import {GameplayError} from './gameplay';
declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(request:Request)=>Promise<Response>):void};
const url=Deno.env.get('SUPABASE_URL')!,serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,anonKey=Deno.env.get('SUPABASE_ANON_KEY')!;
if(!url||!serviceKey||!anonKey)throw new Error('server_configuration_missing');
const treeFrom=Number(Deno.env.get('GAMEPLAY_STAT_TREE_ACTIVE_FROM_MS')??'0');
if(Deno.env.get('GAMEPLAY_STAT_TREE_AUTHORITY')==='true'&&(!Number.isSafeInteger(treeFrom)||treeFrom<=0))throw Error('choice_stats_activation_configuration');
Deno.serve(withReleaseGate(coopHandler({
 statTreeAuthorityFromMs:Deno.env.get('GAMEPLAY_STAT_TREE_AUTHORITY')==='true'?treeFrom:undefined,
 authenticate:async token=>{const response=await fetch(`${url}/auth/v1/user`,{headers:{apikey:anonKey,Authorization:`Bearer ${token}`}});if(!response.ok)return null;const user=await response.json();return typeof user.id==='string'?user.id:null;},
 rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{const response=await fetch(`${url}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:serviceKey,Authorization:`Bearer ${serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args)});const body=await response.json();if(!response.ok){if(body.code==='P0001')throw new GameplayError(body.message);throw new Error('database_unavailable');}return body as T;},
 randomId:()=>crypto.randomUUID(),randomRoll:()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296,
}),releasePolicyLoader(url,anonKey)));
