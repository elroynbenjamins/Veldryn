/** Correlation only, never authorization. No QA marker in ordinary or production builds. */
export function iosSmokeGuestMetadata(platform:string|undefined,channel:string|undefined,endpoint:string|undefined,runId:string|undefined):Record<string,string>|undefined{
 if(platform!=='ios'||channel!=='staging'||endpoint!=='https://iqfmmpvwanvvmxcftfxw.supabase.co'||!runId||!/^ios-[0-9]+-[0-9]+-[a-f0-9]{32}$/.test(runId))return undefined;
 return {veldryn_ios_smoke_run:runId};
}
