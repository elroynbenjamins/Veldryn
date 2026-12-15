/** Private 2.3 objective-credit composition for the existing V47/V50 outboxes.
 * No scheduler or public command. An outbox ACK may occur only after both
 * recurring activity and any eligible one-time objective commit together. */
import type {ChestPoolV70,ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import {createPrivatePartyActivityCreditWorkerV43,privatePartyActivityKeyV43,
 type TrustedCommittedPartyActivityV43,type PartyEventCreditResultV43} from './party-event-activity-credit-worker-v43';
export const PARTY_OBJECTIVE_WORKER_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function fail(reason:string):never{throw Error('party_objective_worker_23_'+reason);}
const decode=(v:unknown):unknown=>typeof v==='string'?JSON.parse(v):v;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
type Action='scout_route'|'secure_approach'|'support_expedition'|'prepare_finale';
export type ObjectiveCredit23={
 readonly status:'completed'|'already_completed'|'awaiting_vote'|'before_vote'|'stage_closed'|'awaiting_receipt_source';
 readonly actionId:Action;readonly pointsAdded:0|5;readonly receiptId?:string;
};
function parseObjective(value:unknown,expected:Action):ObjectiveCredit23{
 const v=decode(value);
 if(!record(v)||v.actionId!==expected||
  !['completed','already_completed','awaiting_vote','before_vote','stage_closed','awaiting_receipt_source'] .includes(typeof v.status==='string'?v.status:'')||
  (v.pointsAdded!==0&&v.pointsAdded!==5))fail('malformed_objective_result');
 const done=v.status==='completed'||v.status==='already_completed';
 if(done?(typeof v.receiptId!=='string'||!uuid.test(v.receiptId)):(v.receiptId!==undefined||v.pointsAdded!==0))
  fail('malformed_objective_receipt');
 return {status:v.status as ObjectiveCredit23['status'],actionId:expected,pointsAdded:v.pointsAdded,
  ...(done?{receiptId:v.receiptId as string}:{})};
}
interface ActivityRow extends Record<string,unknown>{id:string;stage:number;source_type:string;source_ref:string;node_id:string|null;account_id:string}
export function createPartyObjectiveWorker23(pool:ChestPoolV70,ports:{
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
},qaEnabled=false){
 if(!qaEnabled||PARTY_OBJECTIVE_WORKER_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(typeof pool?.connect!=='function'||typeof ports?.verifyDisposableFixture!=='function')fail('missing_private_ports');
 async function creditWithObjective(source:TrustedCommittedPartyActivityV43):Promise<{
  activity:PartyEventCreditResultV43;objective:ObjectiveCredit23|null
 }>{
  // Exact V43 source key: only canonical source IDs chosen by trusted worker.
  const key=privatePartyActivityKeyV43(source);
  const tx=await pool.connect();let began=false;
  try{
   await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
   await tx.query("SET LOCAL lock_timeout='5s'");
   if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
   const worker=createPrivatePartyActivityCreditWorkerV43({
    async queryOne(sql,params){
     // The V43 adapter still owns request identities and result validation.
     // Only this private review worker opts into historical stage credit.
     if(sql.split('private.credit_party_event_activity_v14(').length!==2)
      fail('unexpected_activity_sql');
     const sourceTimeSql=sql.replace('private.credit_party_event_activity_v14(',
      'private.credit_party_event_activity_23_review(');
     const rows=(await tx.query<{credit:unknown}>(sourceTimeSql,params)).rows;
     if(rows.length>1)fail('ambiguous_activity_credit');
     // A null credit means the actual receipt was outside the eligible
     // source-time stage/type interval. SQL errors still force retry.
     return rows.length&&rows[0].credit!==null?{credit:decode(rows[0].credit)}:null;
    },
   });
   const activity=await worker.creditCommittedSource(source);
   let objective:ObjectiveCredit23|null=null;
   if(activity.credited){
    const rows=(await tx.query<ActivityRow>(
     'SELECT id::text AS id,stage,source_type,source_ref::text AS source_ref,node_id,account_id::text AS account_id '+
     'FROM private.party_event_activity_credits_v14 WHERE request_id=$1 FOR SHARE',[key])).rows;
    const a=rows[0];
    const ref=source.kind==='idle'?source.claimId:source.kind==='craft'?source.receiptId:source.runId;
    if(rows.length!==1||!uuid.test(a.id)||a.stage!==activity.stage||a.source_type!==source.kind||
     a.source_ref!==ref.toLowerCase()||
     (source.kind==='coop_node'?(a.node_id!==source.nodeId||a.account_id!==source.actorAccountId.toLowerCase()):a.node_id!==null))
     fail('activity_receipt_mismatch');
    const action:Action|null=a.stage===1&&source.kind==='idle'?'scout_route':
     a.stage===2&&source.kind==='coop_node'?'secure_approach':
     a.stage===2&&source.kind==='craft'?'support_expedition':
     a.stage===3&&source.kind==='craft'?'prepare_finale':null;
    if(!action)fail('unexpected_activity_stage');
    const results=(await tx.query<{result:unknown}>(
     'SELECT private.credit_party_event_verified_objective_23_review($1::uuid) AS result',[a.id])).rows;
    if(results.length!==1)fail('missing_objective_result');
    objective=parseObjective(results[0].result,action);
   }
   await tx.query('COMMIT');began=false;return {activity,objective};
  }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
 }
 return {
  creditWithObjective,
  /** Structurally compatible with V47 and V50 credit ports. Their existing
   * lease-token ACK logic runs after this promise resolves and commits. */
  async creditCommittedSource(source:TrustedCommittedPartyActivityV43){
   return (await creditWithObjective(source)).activity;
  },
 };
}
