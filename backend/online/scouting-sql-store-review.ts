import {accountExplorationLevelFromXp} from '../../apps/mobile/src/core/progression';
import {isDeepStrictEqual} from 'node:util';
/** Full-catalogue durable adapter, disposable PostgreSQL only.
 * One pinned connection; all writes rollback together. No hosted deployment.
 * The canonical account save, wallet and character are locked BEFORE
 * reconstructing the reference ledger. Never store duplicate spendable balances. */
import type {StarterSqlDatabase,StarterSqlTransaction} from '../src/server/equipment/equipment-crafting-v2-starter-material-sql-adapter';
import type {GameState} from '../../apps/mobile/src/core/types';
import type {ScoutState} from '../../apps/mobile/src/core/exploration-scouting-review';
import type {AccountExploration} from '../../apps/mobile/src/core/exploration-account-review';
import type {ScoutingTransactionState,ScoutingTransactionStore} from './scouting-settlement-transaction-review';
import {applyScoutingGameReview,durableScoutingHistory,emptyScoutingHistory,loadScoutingGameReview,type ScoutingDurableHistory} from './scouting-game-save-codec-review';
const fail=(s:string):never=>{throw Error('scouting_sql_'+s);};
const same=isDeepStrictEqual;
function one<T>(rows:T[]):T{if(rows.length!==1)return fail('row_count');return rows[0];}
function safe(n:string|number){const v=Number(n);if(!Number.isSafeInteger(v)||v<0)return fail('unsafe_integer');return v;}
const uuid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
type Access={character_id:string;retained_region_ids:string[];retained_area_ids:string[];prerequisite_route_ids:string[];completed_route_ids:string[]};
type AccountRow={xp:string;level:number;credited_discovery_ids:string[];retained_slots:number;source_character_ids:string[]};
const iso=(ms:number)=>new Date(ms).toISOString();
const policy='full-scouting-transaction-review-v1';
async function persistAssignments(sql:StarterSqlTransaction,accountId:string,b:ScoutingTransactionState,a:ScoutingTransactionState,now:number){
 const rows=(s:ScoutingTransactionState)=>[
  ...s.ledger.training.map(r=>({id:r.requestId,characterId:r.characterId,kind:r.kind,route:r.routeId.replace(/^scout2:/,''),mission:null,companions:[...r.companionIds],minutes:r.trainingMinutes??null,start:r.startedAt,end:r.endsAt,status:r.status,xp:r.xp})),
  ...[...s.ledger.camps,...(s.ledger.specialMissions??[])].map(r=>({id:r.assignmentId,characterId:r.characterId,kind:'camp',route:null,mission:r.missionId,companions:[...r.companionIds],minutes:null,start:r.startedAt,end:r.endsAt,status:r.status,xp:r.explorationXp})),
 ];
 const previous=rows(b),next=rows(a);
 if(previous.some(p=>!next.some(n=>n.id===p.id))||new Set(next.map(n=>n.id)).size!==next.length)return fail('assignment_identity');
 for(const n of next){
  const p=previous.find(r=>r.id===n.id);
  if(!p){
   one((await sql.query('insert into public.scouting_assignments_v1(account_id,assignment_id,request_id,character_id,kind,route_id,mission_id,companion_ids,training_minutes,started_at,ends_at,status,exploration_xp,quote,policy_version) values($1,$2,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,jsonb_build_object(\'slice\',$13::text),$13) returning assignment_id',[accountId,n.id,n.characterId,n.kind,n.route,n.mission,n.companions,n.minutes,iso(n.start),iso(n.end),n.status,n.xp,policy])).rows);
  }else if(!same({...p,status:n.status},n))return fail('immutable_assignment');
  if(p&&p.status!==n.status){
   if(p.status!=='active'||n.status!=='claimed')return fail('invalid_status_transition');
   const claim=a.claims[n.id],binding=a.claimRequests.find(r=>r.assignmentId===n.id&&r.characterId===n.characterId);
   if(!claim||!binding)return fail('claim_missing');
   one((await sql.query('insert into public.scouting_claims_v1(account_id,request_id,assignment_id,character_id,exploration_xp_awarded,reward,created_at) values($1,$2,$3,$4,$5,$6::jsonb,$7) returning assignment_id',[accountId,binding.requestId,n.id,n.characterId,claim.explorationXpAwarded,JSON.stringify(claim.reward),iso(now)])).rows);
   one((await sql.query('update public.scouting_assignments_v1 set status=\'claimed\',claimed_at=$3,reward_snapshot=$4::jsonb,updated_at=$3 where account_id=$1 and assignment_id=$2 and status=\'active\' and policy_version=$5 returning assignment_id',[accountId,n.id,iso(now),JSON.stringify(claim.reward),policy])).rows);
  }
 }
}
// The existing disposable factory retains its original hard fence. The hosted
// candidate has a separate, database-owned cutover gate and private storage.
export function createScoutingSqlStoreReview(db:StarterSqlDatabase):ScoutingTransactionStore{
 return createScoutingSqlStore(db,'review');
}
/** Optional staging-only reciprocal guard, invoked inside the locked write transaction. */
export type ScoutingCandidateWriteFence=(sql:StarterSqlTransaction,accountId:string,state:GameState)=>Promise<void>;
/** Optional V160 staged write boundary. A returned save is the already
 * settled canonical revision on this SAME connection. The store recomputes
 * the pure Scouting operation from it; a failure rolls both writes back. */
export type ScoutingCandidatePrepareWrite=(sql:StarterSqlTransaction,accountId:string,input:{state:GameState;proposed:GameState;revision:number;now:number;walletGold:number;registerFinalCheck:(check:(before:GameState,after:GameState)=>void)=>void})=>Promise<{state:GameState;revision:number;now:number;walletGold:number;settlementSteps?:number}|undefined>;
export function createScoutingSqlStoreHostedCandidate(db:StarterSqlDatabase,writeFence?:ScoutingCandidateWriteFence,prepareWrite?:ScoutingCandidatePrepareWrite):ScoutingTransactionStore{
 if(writeFence&&prepareWrite)throw Error('scouting_candidate_write_boundary_conflict');
 return createScoutingSqlStore(db,'hosted-candidate',writeFence,prepareWrite);
}
export function createScoutingSqlStoreProduction(db:StarterSqlDatabase):ScoutingTransactionStore{
 return createScoutingSqlStore(db,'production');
}
function createScoutingSqlStore(db:StarterSqlDatabase,target:'review'|'hosted-candidate'|'production',writeFence?:ScoutingCandidateWriteFence,prepareWrite?:ScoutingCandidatePrepareWrite):ScoutingTransactionStore{
 const historyTable=target==='review'?'scouting_qa.full_history_v1':'private.scouting_full_history_v1';
 return {transact<T>(accountId:string,work:(state:ScoutingTransactionState,now:number)=>{state:ScoutingTransactionState;value:T}){
  if(!uuid(accountId))return Promise.reject(Error('scouting_sql_owner'));
  return db.transaction(async sql=>{
   if(target==='review'){
   const guard=one((await sql.query<{db:string;released:boolean}>('select current_database() as db,coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) as released')).rows);
   if(guard.db!=='scouting_review_ci'||guard.released!==true)return fail('disposable_only');
   }else if(target==='production'){
    await sql.query("select pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0))");
    const scope=one((await sql.query<{account_id:string}>("select private.scouting_production_account_v1()::text as account_id")).rows);
    if(scope.account_id!==accountId)return fail('production_account_scope');
    const gate=one((await sql.query<{phase:string;gates_passed:boolean}>('select phase,gates_passed from private.scouting_hosted_cutover_v1 where singleton')).rows);
    const runtime=one((await sql.query<{released:boolean;policy_version:string}>('select released,policy_version from public.scouting_runtime_config_v1 where singleton')).rows);
    if(gate.phase!=='scouting'||gate.gates_passed!==true||runtime.released!==true||runtime.policy_version!=='full-scouting-hosted-v1')return fail('production_cutover_closed');
   }else{
    // Coordinate with the operator's exclusive cutover advisory lock.
    await sql.query("select pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0))");
    const scope=one((await sql.query<{account_id:string;phase:string}>('select account_id,phase from private.scouting_hosted_qa_scope_v1 where singleton')).rows);
    if(scope.account_id!==accountId)return fail('hosted_qa_account_scope');
    const gate=one((await sql.query<{phase:string;gates_passed:boolean}>('select phase,gates_passed from private.scouting_hosted_cutover_v1 where singleton')).rows);
    const runtime=one((await sql.query<{released:boolean;policy_version:string}>('select released,policy_version from public.scouting_runtime_config_v1 where singleton')).rows);
    if(scope.phase!=='scouting'||gate.phase!=='legacy'||gate.gates_passed!==false||runtime.released!==false)return fail('hosted_qa_cutover_closed');
   }
   await sql.query('select pg_advisory_xact_lock(hashtextextended(\'party-account:\'||$1::text,0))',[accountId]);
   let save=one((await sql.query<{state:GameState;character_id:string;revision:string}>('select state,character_id,revision::text from public.online_game_states where account_id=$1 for update',[accountId])).rows);
   if(!save.state?.character||save.state.character.id!==save.character_id)return fail('active_character');
   const char=one((await sql.query<{gold:string}>('select gold::text from public.characters where id=$1 and account_id=$2 for update',[save.character_id,accountId])).rows);
   const wallet=one((await sql.query<{gold:string}>('select gold::text from public.character_wallets where character_id=$1 for update',[save.character_id])).rows);
   if(safe(char.gold)!==safe(wallet.gold)||!Number.isSafeInteger(save.state.character.gold)||save.state.character.gold!==safe(wallet.gold))return fail('wallet_reconciliation_required');
   let revision=safe(save.revision),walletGold=safe(wallet.gold);
   const ar=one((await sql.query<AccountRow>('select xp::text,level,credited_discovery_ids,retained_slots,source_character_ids from public.account_exploration_v1 where account_id=$1 for update',[accountId])).rows);
   const account:AccountExploration={version:'account-exploration-v1',accountId,xp:safe(ar.xp),level:ar.level,creditedDiscoveryIds:ar.credited_discovery_ids,retainedSlots:ar.retained_slots,sourceCharacterIds:ar.source_character_ids};
   if(account.level!==accountExplorationLevelFromXp(account.xp))return fail('account_exploration_curve_cutover_required');
   const mirror=save.state.account.explorationProgress;
   if(!mirror||mirror.version!==1||mirror.accountId!==accountId||mirror.xp!==account.xp||mirror.retainedSlots!==account.retainedSlots)return fail('xp_projection_reconciliation_required');
   const access=(await sql.query<Access>('select character_id,retained_region_ids,retained_area_ids,prerequisite_route_ids,completed_route_ids from public.character_scouting_access_v1 where account_id=$1 for update',[accountId])).rows;
   const characters:Record<string,ScoutState>=Object.fromEntries(access.map(c=>[c.character_id,{accountId,characterId:c.character_id,explorationLevel:account.level,explorationXp:account.xp,discoveredRouteIds:c.completed_route_ids,visitedZoneIds:c.retained_region_ids,retainedPrerequisiteRouteIds:c.prerequisite_route_ids}]));
   const areas=Object.fromEntries(access.map(c=>[c.character_id,c.retained_area_ids]));
   const h=(await sql.query<{payload:ScoutingDurableHistory}>('select payload from '+historyTable+' where account_id=$1 for update',[accountId])).rows;
   if(h.length>1)return fail('history_duplicate');
   const history=h[0]?.payload??emptyScoutingHistory();
   const mirrored=(await sql.query<{assignment_id:string;status:string;policy_version:string}>('select assignment_id,status,policy_version from public.scouting_assignments_v1 where account_id=$1 for update',[accountId])).rows;
   const expected=[...history.ledger.training.map(r=>({id:r.requestId,status:r.status})),...[...history.ledger.camps,...(history.ledger.specialMissions??[])].map(r=>({id:r.assignmentId,status:r.status}))];
   if(mirrored.length!==expected.length||mirrored.some(r=>r.policy_version!==policy||!expected.some(e=>e.id===r.assignment_id&&e.status===r.status)))return fail('mixed_or_inconsistent_history');
   let now=safe(one((await sql.query<{ms:string}>('select floor(extract(epoch from clock_timestamp())*1000)::bigint::text as ms')).rows).ms);
   let before=loadScoutingGameReview(save.state,account,characters,areas,history,walletGold);
   let result=work(structuredClone(before),now),after=result.state,updated=durableScoutingHistory(after);
   // A replay or snapshot does not advance the save revision or touch balances.
   if(same(history,updated)&&same(before.ledger.account,after.ledger.account)&&same(before.ledger.characters,after.ledger.characters)&&same(before.ledger.wallets,after.ledger.wallets))return result.value;
   if(writeFence)await writeFence(sql,accountId,save.state);
   let next=applyScoutingGameReview(save.state,before,after,now);
   if(prepareWrite){
    const checks:((before:GameState,after:GameState)=>void)[]=[];
    const original=structuredClone(save.state);
    const boundary=await prepareWrite(sql,accountId,{state:save.state,proposed:next,revision,now,walletGold,registerFinalCheck:check=>{if(typeof check!=='function')return fail('settlement_check_invalid');checks.push(check);}});
    if(boundary){
     const steps=boundary.settlementSteps??1;
     // V167 internal roster traversal has at most three selections and three
     // claims; the final active identity and canonical revision must match.
     if(!Number.isSafeInteger(steps)||steps<1||steps>6||boundary.state.character?.id!==save.character_id||boundary.revision!==revision+steps||!Number.isSafeInteger(boundary.now)||boundary.now<now||boundary.state.character.gold!==boundary.walletGold||!same(boundary.state.account.explorationProgress,save.state.account.explorationProgress))return fail('settlement_boundary_unverified');
     const readback=one((await sql.query<{state:GameState;character_id:string;revision:string}>('select state,character_id,revision::text from public.online_game_states where account_id=$1 for update',[accountId])).rows);
     if(readback.character_id!==save.character_id||safe(readback.revision)!==boundary.revision||!same(readback.state,boundary.state))return fail('settlement_boundary_unverified');
     const newChar=one((await sql.query<{gold:string}>('select gold::text from public.characters where id=$1 and account_id=$2 for update',[save.character_id,accountId])).rows);
     const newWallet=one((await sql.query<{gold:string}>('select gold::text from public.character_wallets where character_id=$1 for update',[save.character_id])).rows);
     if(safe(newChar.gold)!==boundary.walletGold||safe(newWallet.gold)!==boundary.walletGold)return fail('settlement_wallet_unverified');
     save=readback;revision=boundary.revision;walletGold=boundary.walletGold;now=boundary.now;
     // The first simulation was never published or persisted. All affordability,
     // custody, rewards and quote decisions use the freshly settled state.
     before=loadScoutingGameReview(save.state,account,characters,areas,history,walletGold);
     result=work(structuredClone(before),now);after=result.state;updated=durableScoutingHistory(after);
     if(same(history,updated)&&same(before.ledger.account,after.ledger.account)&&same(before.ledger.characters,after.ledger.characters)&&same(before.ledger.wallets,after.ledger.wallets))return fail('settlement_operation_changed');
     next=applyScoutingGameReview(save.state,before,after,now);
    }
    // Scouting is never a foreground activity replacement or cursor writer.
    if(!same(next.activity,save.state.activity)||!same(next.otherCharacters,save.state.otherCharacters)||!same(next.character?.activityQueue,save.state.character?.activityQueue)||!same(next.character?.activityQueueCombatRecovery,save.state.character?.activityQueueCombatRecovery)||next.character?.activityQueuePausedReason!==save.state.character?.activityQueuePausedReason||next.character?.equippedCombatCompanionId!==save.state.character?.equippedCombatCompanionId)return fail('scouting_foreground_changed');
    // Verify the actual recomputed mutation, not just its initial quote. Both
    // foreground settlement and this write roll back if shared inputs change.
    for(const check of checks){check(original,save.state);check(save.state,next);check(original,next);}
   }
   await persistAssignments(sql,accountId,before,after,now);
   const a=after.ledger.account;
   if(a.accountId!==accountId||!same(a.sourceCharacterIds,account.sourceCharacterIds)||a.retainedSlots!==account.retainedSlots)return fail('account_identity');
   one((await sql.query('update public.account_exploration_v1 set xp=$2,level=$3,credited_discovery_ids=$4,updated_at=$5 where account_id=$1 returning account_id',[accountId,a.xp,a.level,[...a.creditedDiscoveryIds],iso(now)])).rows);
   for(const [id,c] of Object.entries(after.ledger.characters))if(!same(characters[id]?.discoveredRouteIds,c.discoveredRouteIds)){
    one((await sql.query('update public.character_scouting_access_v1 set completed_route_ids=$3,updated_at=$4 where account_id=$1 and character_id=$2 returning character_id',[accountId,id,[...c.discoveredRouteIds],iso(now)])).rows);
   }
   one((await sql.query('insert into '+historyTable+'(account_id,payload) values($1,$2::jsonb) on conflict(account_id) do update set payload=excluded.payload returning account_id',[accountId,JSON.stringify(updated)])).rows);
   if(next.character!.gold!==walletGold){
    one((await sql.query('update public.characters set gold=$3,updated_at=$4 where account_id=$1 and id=$2 and gold=$5 returning id',[accountId,save.character_id,next.character!.gold,iso(now),walletGold])).rows);
    one((await sql.query('update public.character_wallets set gold=$2,updated_at=$3 where character_id=$1 and gold=$4 returning character_id',[save.character_id,next.character!.gold,iso(now),walletGold])).rows);
   }
   one((await sql.query('update public.online_game_states set state=$3::jsonb,revision=revision+1,updated_at=$4 where account_id=$1 and revision=$2 returning revision',[accountId,revision,JSON.stringify(next),iso(now)])).rows);
   return result.value;
  });
 }};
}
