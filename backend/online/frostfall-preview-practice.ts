import type {GameplayServices} from './gameplay';

export const FROSTFALL_PRACTICE_EVENT_ID='EVT_ANNUAL_012_2026';

/** The database owns identity, grant expiry and prelaunch time. No client clock or fallback. */
export async function readFrostfallPracticeEventId(services:Pick<GameplayServices,'rpc'>,accountId:string):Promise<string|undefined>{
 try{
  const result=await services.rpc<unknown>('frostfall_prelaunch_practice_event_server_v1',{p_account_id:accountId});
  return result===FROSTFALL_PRACTICE_EVENT_ID?FROSTFALL_PRACTICE_EVENT_ID:undefined;
 }catch{return undefined;}
}
