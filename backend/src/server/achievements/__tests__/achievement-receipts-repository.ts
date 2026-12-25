import {strict as assert} from 'node:assert';
import {SupabaseAchievementRepository,type ServiceRpcClient} from '../supabase-achievement-repository';
async function run(){
 const calls:Array<{name:string,args:Record<string,unknown>}>=[];
 const snapshot={entries:[],score:0,claimedCount:0,showcaseIds:[]};
 const client:ServiceRpcClient={async rpc<T>(name:string,args:Record<string,unknown>){calls.push({name,args});const data=name.includes('claim')?{achievementId:args.p_achievement_id,payout:{gold:0},creditedCharacterId:'hero',claimedAtMs:1,idempotentReplay:false,snapshot}:name.includes('showcase')?{showcaseIds:[],snapshot}:snapshot;return {data:data as T,error:null}}};
 const repo=new SupabaseAchievementRepository(client);
 await repo.snapshot('account');assert.equal(calls.pop()?.name,'achievement_snapshot_receipts_v2');
 await repo.claim('account','receipt_delver_1','request01',1);assert.equal(calls.pop()?.name,'achievement_claim_receipt_v2');
 await repo.claim('account','exploration2_first_report','request02',2);
 assert.deepEqual(calls.splice(0).map(x=>x.name),['achievement_snapshot_receipts_v2','achievement_claim_server_v1','achievement_snapshot_receipts_v2']);
 await repo.setShowcase('account',[],'request03',3);assert.equal(calls.pop()?.name,'achievement_showcase_receipts_v2');
 const review=new SupabaseAchievementRepository(client,true);
 await review.claim('account','exploration2_first_report','request04',4);assert.deepEqual(calls.splice(0).map(x=>x.name),['achievement_snapshot_receipts_v2','scouting_achievement_claim_review_v1','achievement_snapshot_receipts_v2']);
 console.log('PASS new receipt RPC routing preserves the original claim path');
}
void run();
