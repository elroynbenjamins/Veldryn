// Post-commit recovery sidecar for the disposable training pilot only.
// No client endpoint, live DB, real grant authority or production import.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {applyFixture,emptyLedger} from './review-eq2-blueprint-gathering-ledger.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const safe=x=>Number.isSafeInteger(x)&&x>=0;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(x);
const skills=['mining','woodcutting','herbalism','fishing'];
const fail=x=>{throw Error('eq2_blueprint_handoff_'+x);};
export function createHandoff({registry,serviceKey}){
 const {digest,...body}=registry;
 assert.equal(hash(body),digest);
 assert.equal(body.status,'STAGED_DISABLED_NOT_AUTHORIZED');assert(!body.releaseEnabled);
 assert(typeof serviceKey==='string'&&serviceKey.length>=16);
 const pools=new Map();
 for(const p of body.pools.filter(x=>skills.includes(x.family))){
  assert(!p.enabled);
  for(const node of p.sources){assert(!pools.has(node.id));pools.set(node.id,p);}
 }
 // Freeze the source index and trusted key within the service constructor.
 const index=new Map([...pools].map(([k,v])=>[k,structuredClone(v)]));
 return async function settle(db,principal,activityId,revision){
  const {accountId,characterId}=principal;
  if(![accountId,characterId,activityId].every(id)||!safe(revision))fail('invalid_request');
  return db.transaction(async sql=>{
   const owner=await sql.query('select a.id from eq2_starter_qa.accounts a join eq2_starter_qa.characters c on c.account_id=a.id where a.id=$1 and c.id=$2 and a.activated_at_ms is not null for update of a,c',[accountId,characterId]);
   if(owner.rows.length!==1)fail('foreign_or_inactive');
   const source=(await sql.query("select r.receipt,g.run,g.character_id from eq2_starter_qa.training_gather_receipts r join eq2_starter_qa.training_gather_runs g on g.account_id=r.account_id and g.activity_id=r.activity_id where r.account_id=$1 and r.activity_id=$2 and r.revision=$3",[accountId,activityId,revision])).rows[0];
   if(!source||source.character_id!==characterId)fail('missing_committed_receipt');
   const v=source.receipt,n=v.next;
   if(!n||n.accountId!==accountId||n.characterId!==characterId||n.activityId!==activityId||n.revision!==revision+1||!safe(v.actions)||!safe(n.ordinal)||n.ordinal<v.actions||!safe(n.cycleMs)||n.cycleMs<1||!safe(n.lastClaimAtMs)||!safe(n.startedAtMs)||n.startedAtMs>n.lastClaimAtMs||source.run.source.nodeId!==n.source.nodeId||source.run.startedAtMs!==n.startedAtMs||source.run.cycleMs!==n.cycleMs||source.run.revision<n.revision||source.run.ordinal<n.ordinal)fail('invalid_snapshot');
   const receiptDigest=hash(v);
   const old=(await sql.query('select receipt_digest,result from eq2_blueprint_qa.gather_handoffs where account_id=$1 and activity_id=$2 and revision=$3',[accountId,activityId,revision])).rows[0];
   if(old){if(old.receipt_digest!==receiptDigest)fail('receipt_changed');return {...old.result,replayed:true};}
   // Process earlier committed receipts first, including noneligible nodes.
   // Source activities are already serialized by the training pilot; the
   // order is stable even if multiple receipts have the same finish time.
   const pending=(await sql.query("select r.activity_id,r.revision::text as revision from eq2_starter_qa.training_gather_receipts r join eq2_starter_qa.training_gather_runs g on g.account_id=r.account_id and g.activity_id=r.activity_id left join eq2_blueprint_qa.gather_handoffs h on h.account_id=r.account_id and h.activity_id=r.activity_id and h.revision=r.revision where r.account_id=$1 and g.character_id=$2 and h.activity_id is null order by (r.receipt->'next'->>'lastClaimAtMs')::bigint,(r.receipt->'next'->>'startedAtMs')::bigint,r.activity_id,r.revision limit 1",[accountId,characterId])).rows[0];
   if(!pending||pending.activity_id!==activityId||Number(pending.revision)!==revision)fail('earlier_receipt_pending');
   const p=index.get(n.source.nodeId);
   let result={copyIds:[],eligible:false,releaseEnabled:false};
   if(p){
    if(n.source.skill!==p.family)fail('source_skill_mismatch');
    const stored=(await sql.query('select state from eq2_blueprint_qa.gather_ledger where account_id=$1 and character_id=$2 for update',[accountId,characterId])).rows[0];
    const calculated=applyFixture(stored?.state??emptyLedger(),p,{accountId,characterId,activityId,nodeId:n.source.nodeId,revision,startOrdinal:n.ordinal-v.actions,actions:v.actions,cycleMs:n.cycleMs},serviceKey);
    if(calculated.replayed)fail('inconsistent_ledger');
    const copyIds=[];
    for(const a of calculated.awards){
     await sql.query('insert into eq2_blueprint_qa.awards values($1,$2,$3,$4)',[a.id,accountId,characterId,a.blueprintId]);
     const issued=(await sql.query('select eq2_blueprint_qa.claim_award($1,$2,$3) as id',[accountId,characterId,a.id])).rows[0];
     assert.equal(issued.id,'bp:'+a.id);copyIds.push(issued.id);
    }
    await sql.query('insert into eq2_blueprint_qa.gather_ledger values($1,$2,$3::jsonb) on conflict(account_id,character_id) do update set state=excluded.state',[accountId,characterId,JSON.stringify(calculated.state)]);
    result={copyIds,eligible:true,releaseEnabled:false};
   }
   await sql.query('insert into eq2_blueprint_qa.gather_handoffs values($1,$2,$3,$4,$5,$6::jsonb)',[accountId,characterId,activityId,revision,receiptDigest,JSON.stringify(result)]);
   return {...result,replayed:false};
  });
 };
}
