import type {AchievementRepository} from './achievement-persistence';
import type {AchievementClaimResult,AchievementShowcaseResult,AchievementSnapshotProjection} from './achievement-types';
export interface ServiceRpcClient{rpc<T=unknown>(name:string,args:Record<string,unknown>):Promise<{data:T|null;error:{message:string;code?:string}|null}>}
function result<T>(response:{data:T|null;error:{message:string;code?:string}|null}){if(response.error)throw new Error(`achievement_persistence:${response.error.code??'unknown'}:${response.error.message}`);if(!response.data)throw new Error('achievement_empty_response');return structuredClone(response.data)}
export class SupabaseAchievementRepository implements AchievementRepository{
 constructor(private readonly client:ServiceRpcClient,private readonly scoutingReview=false){}
 async snapshot(accountId:string){return result(await this.client.rpc<AchievementSnapshotProjection>('achievement_snapshot_receipts_v2',{p_account_id:accountId}))}
 async claim(accountId:string,achievementId:string,requestId:string,nowMs:number){
  const receipt=achievementId.startsWith('receipt_');
  if(!receipt)await this.snapshot(accountId);
  const claimed=result(await this.client.rpc<AchievementClaimResult>(receipt?'achievement_claim_receipt_v2':this.scoutingReview?'scouting_achievement_claim_review_v1':'achievement_claim_server_v1',{p_account_id:accountId,p_achievement_id:achievementId,p_request_id:requestId,...(this.scoutingReview&&!receipt?{}:{p_now:new Date(nowMs).toISOString()})}));
  return receipt?claimed:{...claimed,snapshot:await this.snapshot(accountId)};
 }
 async setShowcase(accountId:string,achievementIds:string[],requestId:string,nowMs:number){
  return result(await this.client.rpc<AchievementShowcaseResult>('achievement_showcase_receipts_v2',{p_account_id:accountId,p_achievement_ids:achievementIds,p_request_id:requestId,p_now:new Date(nowMs).toISOString()}));
 }
}
