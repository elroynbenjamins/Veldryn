/** Atomic shadow rehearsal only. Never invoke a canonical gameplay RPC
 * with a QA projection. The caller holds the disposable fixture transaction,
 * original account fence and canonical save lock. This writes ONLY private
 * shadow tables and never modifies a live player, wallet or receipt. */
import type {ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import type {GameState} from '../../apps/mobile/src/core/types';
import type {PartySettledActivitySegment23} from '../../apps/mobile/src/core/game';
import {planPartyMixedCommitReview23,type PartyMixedCommitScope23} from './party-event-mixed-commit-plan-23';
import {partyEventSaveDigest23 as digest} from './party-event-save-digest-23';
type Proof={sessionId:string;checkpointDigest:string;partitionDigest:string};
type Head={character_id:string;source_digest:string;revision:string;wallet_gold:string;state:unknown;state_digest:string}&Record<string,unknown>;
type Receipt={character_id:string;source_revision:string;source_digest:string;command_digest:string;plan_digest:string;result:unknown}&Record<string,unknown>;
const sha=/^[a-f0-9]{64}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const decode=<T>(value:unknown):T=>(typeof value==='string'?JSON.parse(value):value) as T;
const fail=(reason:string):never=>{throw Error('party_mixed_atomic_review_23_'+reason);};
const pack=(value:unknown,max=2*1024*1024)=>{
 const json=JSON.stringify(value);
 if(typeof json!=='string'||Buffer.byteLength(json,'utf8')>max)fail('storage_budget');
 return json;
};
export async function rehearsePartyMixedAtomicCommit23(tx:ChestSqlV70,input:{
 requestId:string;scope:PartyMixedCommitScope23;source:GameState;projected:GameState;
 journal:readonly PartySettledActivitySegment23[];proof:readonly [Proof,Proof];
}){
 if(process.env.NODE_ENV==='production')fail('unreleased');
 const {requestId,scope,source,projected,journal,proof}=input;
 if(typeof requestId!=='string'||!/^[A-Za-z0-9_-]{8,128}$/.test(requestId)||!Array.isArray(proof)||proof.length!==2||
  proof.some(p=>!uuid.test(p.sessionId)||!sha.test(p.checkpointDigest)||!sha.test(p.partitionDigest))||
  proof[0].sessionId===proof[1].sessionId||proof[0].partitionDigest===proof[1].partitionDigest)fail('invalid_proof');
 // Defense in depth: the outer coordinator authenticated the complete
 // chains and compared terminal projections/journals. Also bind this shadow
 // command to actual latest rows of both immutable private review sessions.
 const proofRows=(await tx.query<{id:string;snapshot:unknown;snapshot_digest:string;checkpoint_digest:string}>(
  'SELECT s.id::text AS id,s.snapshot,s.snapshot_digest,h.checkpoint_digest FROM private.party_event_mixed_review_sessions_23 s '+
  'JOIN LATERAL (SELECT checkpoint_digest FROM private.party_event_mixed_review_steps_23 WHERE session_id=s.id ORDER BY sequence DESC LIMIT 1) h ON true '+
  'WHERE s.account_id=$1::uuid AND s.character_id=$2::uuid AND s.source_revision=$3 AND s.id=ANY($4::uuid[])',
  [scope.accountId,scope.characterId,scope.expectedRevision,proof.map(p=>p.sessionId)])).rows;
 const partitions=new Set<string>();
 if(proofRows.length!==2)fail('proof_rows_missing');
 for(const row of proofRows){
  const p=proof.find(x=>x.sessionId===row.id);
  const snapshot=decode<{version:string;scope:{accountId:string;characterId:string;expectedRevision:number};
   sourceDigest:string;equipmentDigest:string;buildDigest:string;startedAtMs:number;endMs:number;partition:string}>(row.snapshot);
  if(!p||!snapshot||!snapshot.scope||digest(snapshot)!==row.snapshot_digest||row.checkpoint_digest!==p.checkpointDigest||
   snapshot.version!=='party-mixed-checkpoint-23-review-v8-rebase-review'||
   snapshot.scope.accountId!==scope.accountId||snapshot.scope.characterId!==scope.characterId||snapshot.scope.expectedRevision!==scope.expectedRevision||
   snapshot.sourceDigest!==scope.sourceDigest||snapshot.equipmentDigest!==scope.equipmentDigest||snapshot.buildDigest!==scope.buildDigest||
   snapshot.startedAtMs!==scope.startedAtMs||snapshot.endMs!==scope.endMs||
   (snapshot.partition!=='standard'&&snapshot.partition!=='offset'))fail('proof_row_scope');
  partitions.add(snapshot.partition);
 }
 if(partitions.size!==2)fail('proof_partitions');
 const plan=planPartyMixedCommitReview23(scope,source,projected,journal);
 const commandDigest=digest({requestId,scope,proof,operation:'party-mixed-shadow-commit-23'});
 const planDigest=digest(plan);
 const readHead=()=>tx.query<Head>('SELECT character_id::text AS character_id,source_digest,revision::text AS revision,wallet_gold::text AS wallet_gold,state,state_digest FROM private.party_event_mixed_shadow_heads_23 WHERE account_id=$1::uuid AND source_revision=$2 FOR UPDATE',[scope.accountId,scope.expectedRevision]);
 const readSegments=()=>tx.query<{segment_index:number;source_key:string;packet_digest:string;packet:unknown}>(
  'SELECT segment_index,source_key,packet_digest,packet FROM private.party_event_mixed_shadow_segments_23 WHERE account_id=$1::uuid AND source_revision=$2 ORDER BY segment_index LIMIT 97',[scope.accountId,scope.expectedRevision]);
 const checkSegments=async()=>{
  const rows=(await readSegments()).rows;
  if(rows.length!==plan.segmentReceipts.length||rows.some((row,i)=>row.segment_index!==i||row.source_key!==plan.segmentReceipts[i].sourceKey||
   row.packet_digest!==plan.segmentReceipts[i].entryDigest||digest(decode(row.packet))!==digest(plan.segmentReceipts[i]))||
   digest(rows.map(row=>decode(row.packet)))!==plan.segmentPacketDigest)fail('segment_readback');
 };
 const readReceipt=()=>tx.query<Receipt>('SELECT character_id::text AS character_id,source_revision::text AS source_revision,source_digest,command_digest,plan_digest,result FROM private.party_event_mixed_shadow_receipts_23 WHERE account_id=$1::uuid AND request_id=$2',[scope.accountId,requestId]);
 // Re-read canonical state and wallet under locks. The source must not
 // have advanced, including a same-revision mutation. Never seed the
 // shadow wallet from a client or merely from the projected save.
 const canonical=(await tx.query<{character_id:string;revision:string;state:unknown;gold:string}>(
  'SELECT s.character_id::text AS character_id,s.revision::text AS revision,s.state,w.gold::text AS gold FROM public.online_game_states s JOIN public.character_wallets w ON w.character_id=s.character_id WHERE s.account_id=$1::uuid AND s.character_id=$2::uuid FOR SHARE OF s,w',
  [scope.accountId,scope.characterId])).rows;
 if(canonical.length!==1||canonical[0].character_id!==scope.characterId||Number(canonical[0].revision)!==scope.expectedRevision||
  digest(decode(canonical[0].state))!==scope.sourceDigest||Number(canonical[0].gold)!==plan.expectedWalletGold)fail('canonical_source_changed');
 const checkHead=(h:Head,revision:number,gold:number,stateDigest:string)=>{
  if(h.character_id!==scope.characterId||h.source_digest!==scope.sourceDigest||Number(h.revision)!==revision||
   Number(h.wallet_gold)!==gold||h.state_digest!==stateDigest||digest(decode(h.state))!==stateDigest)fail('shadow_head_conflict');
 };
 const response={schema:'party-mixed-shadow-receipt-23' as const,requestId,accountId:scope.accountId,characterId:scope.characterId,
  sourceRevision:scope.expectedRevision,nextRevision:plan.nextRevision,sourceDigest:scope.sourceDigest,projectedSaveDigest:plan.projectedSaveDigest,
  journalDigest:plan.journalDigest,planDigest,commandDigest,equipmentDigest:scope.equipmentDigest,buildDigest:scope.buildDigest,
  startedAtMs:scope.startedAtMs,endMs:scope.endMs,reviewProof:proof,expectedWalletGold:plan.expectedWalletGold,nextWalletGold:plan.nextWalletGold,
  combatXp:plan.combatXp,combatGold:plan.combatGold,combatKills:plan.combatKills,canonicalBlockers:plan.blockers,
  segmentCount:plan.segmentReceipts.length,segmentPacketDigest:plan.segmentPacketDigest,
  shadowOnly:true as const,canonicalCommitAuthorized:false as const,rewardsGranted:false as const,saveChanged:false as const};
 const prior=(await readReceipt()).rows;
 if(prior.length>1)fail('ambiguous_receipt');
 if(prior.length){
  const row=prior[0];
  if(row.character_id!==scope.characterId||Number(row.source_revision)!==scope.expectedRevision||row.source_digest!==scope.sourceDigest||
   row.command_digest!==commandDigest||row.plan_digest!==planDigest||digest(decode(row.result))!==digest(response))fail('idempotency_conflict');
  const heads=(await readHead()).rows;
  if(heads.length!==1)fail('missing_replayed_head');
  checkHead(heads[0],plan.nextRevision,plan.nextWalletGold,plan.projectedSaveDigest);
  await checkSegments();
  return {receipt:response,replayed:true,wrote:false};
 }
 let heads=(await readHead()).rows;
 if(heads.length>1)fail('ambiguous_shadow_head');
 if(!heads.length){
  await tx.query('INSERT INTO private.party_event_mixed_shadow_heads_23(account_id,source_revision,character_id,source_digest,revision,wallet_gold,state,state_digest) VALUES($1::uuid,$2,$3::uuid,$4,$2,$5,$6::jsonb,$4)',
   [scope.accountId,scope.expectedRevision,scope.characterId,scope.sourceDigest,plan.expectedWalletGold,pack(source)]);
  heads=(await readHead()).rows;
 }
 if(heads.length!==1)fail('missing_initial_head');
 checkHead(heads[0],scope.expectedRevision,plan.expectedWalletGold,scope.sourceDigest);
 // Compare-and-swap only the shadow row. Both state and wallet change
 // together, followed by one unique receipt within this SAME transaction.
 const updated=(await tx.query<{revision:string}>(
  'UPDATE private.party_event_mixed_shadow_heads_23 SET revision=$3,wallet_gold=$4,state=$5::jsonb,state_digest=$6 WHERE account_id=$1::uuid AND source_revision=$2 AND revision=$2 AND wallet_gold=$7 AND state_digest=$8 RETURNING revision::text AS revision',
  [scope.accountId,scope.expectedRevision,plan.nextRevision,plan.nextWalletGold,pack(projected),plan.projectedSaveDigest,plan.expectedWalletGold,scope.sourceDigest])).rows;
 if(updated.length!==1||Number(updated[0].revision)!==plan.nextRevision)fail('shadow_cas_failed');
 await tx.query('INSERT INTO private.party_event_mixed_shadow_receipts_23(account_id,request_id,source_revision,character_id,source_digest,command_digest,plan_digest,result) VALUES($1::uuid,$2,$3,$4::uuid,$5,$6,$7,$8::jsonb)',
  [scope.accountId,requestId,scope.expectedRevision,scope.characterId,scope.sourceDigest,commandDigest,planDigest,pack(response,65536)]);
 await tx.query(
  `INSERT INTO private.party_event_mixed_shadow_segments_23(account_id,source_revision,request_id,segment_index,source_key,started_ms,settled_ms,packet,packet_digest)
   SELECT $1::uuid,$2,$3,(e.ordinal-1)::integer,e.packet->>'sourceKey',(e.packet->>'startedAtMs')::bigint,(e.packet->>'settledAtMs')::bigint,e.packet,e.packet->>'entryDigest' FROM jsonb_array_elements($4::jsonb) WITH ORDINALITY AS e(packet,ordinal)`,
  [scope.accountId,scope.expectedRevision,requestId,pack(plan.segmentReceipts,256*1024)]);
 await checkSegments();
 const after=(await readHead()).rows,receipt=(await readReceipt()).rows;
 if(after.length!==1||receipt.length!==1||receipt[0].command_digest!==commandDigest||receipt[0].plan_digest!==planDigest||
  digest(decode(receipt[0].result))!==digest(response))fail('shadow_readback_failed');
 checkHead(after[0],plan.nextRevision,plan.nextWalletGold,plan.projectedSaveDigest);
 return {receipt:response,replayed:false,wrote:true};
}
