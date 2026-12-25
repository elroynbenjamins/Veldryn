import {appPolicyFromRow,compareVersions,requiredAppVersion} from '../../apps/mobile/src/core/app-release-policy';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info,x-app-version,x-app-platform,x-veldryn-snapshot-mode,x-veldryn-snapshot-token','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Cache-Control':'no-store'};
const json=(body:unknown,status:number)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
/** Legacy binaries have no version header. Their compatibility baseline is 0.1.0;
 * raising the minimum above that baseline rejects them, including missing headers.
 * Version headers are compatibility metadata, not proof of binary integrity.
 */
export function withReleaseGate(handler:(request:Request)=>Promise<Response>,loadPolicies:()=>Promise<Record<string,unknown>[]>,now=Date.now){
  return async(request:Request):Promise<Response>=>{
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
    if(!request.headers.get('authorization')?.match(/^Bearer (\S+)$/i))return json({error:'auth_required'},401);
    try{
      const platform=request.headers.get('x-app-platform');
      const policies=await loadPolicies();
      // iOS is an explicit opt-in compatibility lane. Old clients send
      // android/other or no platform; adding an iOS policy must not change
      // the legacy all-platform check for those unclassified requests.
      // These headers are not device attestation or an authorization boundary.
      const rows=policies.filter(row=>platform&&['android','other','ios'].includes(platform)
        ?row.platform===platform
        :row.platform!=='ios');
      if(!rows.length||(platform==='ios'&&rows.length!==1))throw new Error('release_policy_unavailable');
      const version=request.headers.get('x-app-version')??'0.1.0';
      for(const row of rows){
        const policy=appPolicyFromRow(row);
        if(policy.maintenanceMode)return json({error:'app_maintenance',policy:row},503);
        if(!/^\d+\.\d+\.\d+$/.test(version)||compareVersions(version,requiredAppVersion(policy,now()))<0)return json({error:'app_update_required',policy:row},426);
      }
    }catch{return json({error:'release_policy_unavailable'},503);}
    const response=await handler(request);
    const headers=new Headers(response.headers);Object.entries(cors).forEach(([key,value])=>headers.set(key,value));
    return new Response(response.body,{status:response.status,headers});
  };
}
/** How long one worker may answer from its last good policy read. Maintenance mode and a new minimum
 * version therefore reach every request within this time; see docs/operations/server-requests.md. */
export const RELEASE_POLICY_TTL_MS=30_000;
export function releasePolicyLoader(url:string,publicKey:string,now:()=>number=Date.now,ttlMs=RELEASE_POLICY_TTL_MS){
  let pending:Promise<Record<string,unknown>[]>|undefined,good:{rows:Record<string,unknown>[];at:number}|undefined;
  const load=async()=>{
    // The age counts from the start of the read, so the answer is never older than ttlMs.
    const at=now(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
    try{
      // The control table deliberately grants SELECT to anon/authenticated,
      // but not service_role. Use its public read policy, never broader grants.
      const response=await fetch(`${url}/rest/v1/app_release_policy?select=*`,{headers:{apikey:publicKey},signal:controller.signal});
      if(!response.ok)throw new Error('release_policy_unavailable');
      const rows=await response.json();if(!Array.isArray(rows))throw new Error('release_policy_unavailable');
      // Keep only a usable policy. A failed, empty or malformed read is asked again by the next request.
      // force_after is not affected: withReleaseGate compares it with the clock on every request.
      if(usablePolicies(rows))good={rows,at};
      return rows as Record<string,unknown>[];
    }finally{clearTimeout(timer);}
  };
  return ()=>{
    const age=good?now()-good.at:Infinity;
    if(good&&age>=0&&age<ttlMs)return Promise.resolve(good.rows);
    if(!pending)pending=load().finally(()=>{pending=undefined;});
    return pending;
  };
}
function usablePolicies(rows:unknown[]):boolean{
  if(!rows.length)return false;
  try{for(const row of rows)appPolicyFromRow(row as Record<string,unknown>);return true;}catch{return false;}
}
