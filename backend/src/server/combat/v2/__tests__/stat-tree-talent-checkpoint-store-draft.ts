import assert from 'node:assert/strict';
import type {CombatV2RewardSqlTransaction} from '../solo-reward-transactional-store';
import {TALENT_CHECKPOINT_SCHEMA,checkpointDigestDraft,type DurableTalentCheckpointDraft,type TalentCheckpointBindingDraft} from '../stat-tree-talent-checkpoint-contract-draft';
import {appendTalentCheckpointDraft,readLatestTalentCheckpointDraft} from '../stat-tree-talent-checkpoint-store-draft';
const binding:TalentCheckpointBindingDraft={runId:'qa-run',buildDigest:checkpointDigestDraft('frozen'),actors:[],players:[]};
const initial:DurableTalentCheckpointDraft={schema:TALENT_CHECKPOINT_SCHEMA,runId:binding.runId,buildDigest:binding.buildDigest,
 completedRoom:0,receiptId:'r0',previousReceiptId:null,durationMs:1000,actors:[],players:{}};
const next={...initial,completedRoom:1,receiptId:'r1',previousReceiptId:'r0'};
type Stored={room_index:number;receipt_id:string;payload:unknown;payload_digest:string};
const rows:Stored[]=[],log:string[]=[];
const tx:CombatV2RewardSqlTransaction={async query<Row>(sql:string,p:readonly unknown[]=[]){
 log.push(sql);assert.equal(p[0],binding.runId);
 if(sql.startsWith('select '))return {rows:rows.slice(-1) as Row[]};
 if(!sql.startsWith('insert into private.stat_tree_mastery_room_checkpoints_draft'))throw Error('unexpected_sql');
 const row={room_index:Number(p[1]),receipt_id:String(p[2]),payload:JSON.parse(String(p[5])),payload_digest:String(p[6])};
 rows.push(row);return {rows:[row] as Row[]};
}};
async function main(){
 assert.equal(await readLatestTalentCheckpointDraft(tx,binding),null);
 await assert.rejects(appendTalentCheckpointDraft(tx,binding,initial,async()=>false),/fence/);
 assert.equal(rows.length,0);
 const proof=async(t:CombatV2RewardSqlTransaction)=>t===tx;
 assert.equal((await appendTalentCheckpointDraft(tx,binding,initial,proof)).status,'appended');
 assert.equal((await appendTalentCheckpointDraft(tx,binding,initial,proof)).status,'replayed');
 assert.equal(rows.length,1);
 await assert.rejects(appendTalentCheckpointDraft(tx,binding,{...initial,durationMs:1001},proof),/receipt_conflict/);
 await assert.rejects(appendTalentCheckpointDraft(tx,binding,{...next,completedRoom:2},proof),/sequence/);
 assert.equal((await appendTalentCheckpointDraft(tx,binding,next,proof)).status,'appended');
 assert.deepEqual(await readLatestTalentCheckpointDraft(tx,binding),next);
 await assert.rejects(appendTalentCheckpointDraft(tx,binding,initial,proof),/sequence/);
 assert.equal(rows.length,2);
 rows[1].payload_digest='0'.repeat(64);
 await assert.rejects(readLatestTalentCheckpointDraft(tx,binding),/row_corrupt/);
 assert.ok(log.every(s=>!/^(commit|begin|rollback|update|delete)\b/i.test(s)));
 console.log('PASS: checkpoint store fence, append, exact retry, sequence and readback corruption checks');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
