// Read-only preflight: independent iOS policy must be unique and allow the pinned build.
// Keep all errors free of server payloads and credentials.
export function assertIndependentIosPolicy(rows,version,now=Date.now()){
 const valid=v=>typeof v==='string'&&/^\d+\.\d+\.\d+$/.test(v)&&v.split('.').every(p=>Number.isSafeInteger(Number(p)));
 const compare=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]<y[i]?-1:1;}return 0;};
 if(!valid(version)||!Number.isFinite(now))throw Error('invalid candidate version or time');
 if(!Array.isArray(rows)||rows.length!==1||rows[0]?.platform!=='ios'||rows[0]?.channel!=='staging-ios')throw Error('unique explicit staging iOS policy required');
 const row=rows[0];
 if(!valid(row.minimum_version)||!valid(row.latest_version)||compare(row.latest_version,row.minimum_version)<0||row.maintenance_mode!==false)throw Error('invalid or maintenance-held iOS policy');
 const force=row.force_after===null?null:typeof row.force_after==='string'?Date.parse(row.force_after):NaN;
 if(force!==null&&!Number.isFinite(force))throw Error('invalid iOS force date');
 const minimum=force!==null&&now>=force?row.latest_version:row.minimum_version;
 if(compare(version,minimum)<0)throw Error('pinned iOS version below required minimum');
 return true;
}
export async function preflightIndependentIosPolicy({origin,anonKey,version,fetcher=fetch}){
 if(origin!=='https://iqfmmpvwanvvmxcftfxw.supabase.co'||typeof anonKey!=='string'||!anonKey)throw Error('staging iOS preflight origin/key missing');
 const response=await fetcher(origin+'/rest/v1/app_release_policy?select=channel,platform,minimum_version,latest_version,force_after,maintenance_mode&platform=eq.ios',{method:'GET',headers:{apikey:anonKey},signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('staging iOS policy read failed: HTTP '+response.status);
 return assertIndependentIosPolicy(await response.json(),version);
}
