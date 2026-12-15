/** Private nonpaying balance review of a fresh ordinary hunt. Reads an
 * actual persisted save and immutable event deliveries. No client-supplied
 * set identity or combat modifiers; no activity progression or payout.
 * The saved compact hunt profile is not recertified here: this comparison
 * is not a combat authorization for a future claim.
 */
import type {ChestPoolV70,ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import type {GameState} from '../../apps/mobile/src/core/types';
import {reviewOrdinaryHuntOffensiveSet23,reviewOrdinaryHuntRunebound23} from '../../apps/mobile/src/core/game';
import type {HuntOffensiveSet23} from '../../apps/mobile/src/core/party-hunt-reactive-review-23';
import {verifyEquippedPartyCopies23} from './party-event-ordinary-loadout-23-review';
import {compileEquippedPartyEventSetsV59} from '../src/server/party/weekly-party-event-combat-v59';
import {partyEventSaveDigest23} from './party-event-save-digest-23';
export const PARTY_IDLE_HUNT_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function fail(reason:string):never{throw Error('party_idle_hunt_23_'+reason);}
export async function reviewVerifiedPartyIdleHunt23(pool:ChestPoolV70,ports:{
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
 resolveEntropyKey(version:string):Uint8Array;
},scope:{accountId:string;characterId:string;expectedRevision:number},qaEnabled=false){
 if(!qaEnabled||PARTY_IDLE_HUNT_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!scope||!uuid.test(scope.accountId)||!uuid.test(scope.characterId)||
  !Number.isSafeInteger(scope.expectedRevision)||scope.expectedRevision<1||
  typeof ports?.verifyDisposableFixture!=='function'||typeof ports.resolveEntropyKey!=='function')fail('invalid_scope');
 const tx=await pool.connect();let began=false;
 try{
  await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
  await tx.query("SET LOCAL lock_timeout='5s'");
  await tx.query("SET LOCAL statement_timeout='15s'");
  if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
  const fence=(await tx.query<{account_id:string}>('SELECT account_id::text AS account_id FROM private.chest_account_fence_v70 WHERE account_id=$1::uuid FOR UPDATE',[scope.accountId])).rows;
  if(fence.length!==1||fence[0].account_id!==scope.accountId)fail('missing_account_fence');
  const rows=(await tx.query<{revision:string;state:unknown}>(
   'SELECT s.revision::text AS revision,s.state FROM public.online_game_states s JOIN public.characters c ON c.account_id=s.account_id AND c.id=s.character_id WHERE s.account_id=$1::uuid AND c.id=$2::uuid FOR UPDATE OF s FOR SHARE OF c',
   [scope.accountId,scope.characterId])).rows;
  if(rows.length!==1||Number(rows[0].revision)!==scope.expectedRevision)fail('stale_character');
  const state=(typeof rows[0].state==='string'?JSON.parse(rows[0].state):rows[0].state) as GameState;
  if(state.character?.id!==scope.characterId||state.account.longTermAccountScopeId!==scope.accountId)fail('save_scope_mismatch');
  const hash=partyEventSaveDigest23(state);
  const {verified}=await verifyEquippedPartyCopies23(tx,state,scope.accountId,scope.characterId,v=>ports.resolveEntropyKey(v),true);
  const compiled=compileEquippedPartyEventSetsV59({characterId:scope.characterId,verifiedEquipped:verified.map(v=>v.piece),combatV2Enabled:true},true);
  if(compiled.hooks.length!==1)fail('same_tier_three_piece_set_required');
  const setId=compiled.hooks[0].setId;
  let review:
   |{kind:'offensive';baselineSeconds:number;projectedSeconds:number;baselineEnemySwings:number;projectedEnemySwings:number;procs:ReturnType<typeof reviewOrdinaryHuntOffensiveSet23>['projected']['procs'];session:ReturnType<typeof reviewOrdinaryHuntOffensiveSet23>['session']}
   |{kind:'defensive';comparison:ReturnType<typeof reviewOrdinaryHuntRunebound23>};
  if(setId==='PE_RUNEBOUND_VIGIL'){
   review={kind:'defensive',comparison:reviewOrdinaryHuntRunebound23(state)};
  }else if(setId==='PE_WAYFARERS_PACT'||setId==='PE_ECHOHEART_VESTMENT'||setId==='PE_MOONFANG_PURSUIT'){
   const comparison=reviewOrdinaryHuntOffensiveSet23(state,setId as HuntOffensiveSet23);
   review={kind:'offensive',baselineSeconds:comparison.baseline.cycleSeconds,projectedSeconds:comparison.projected.plan.cycleSeconds,
    baselineEnemySwings:comparison.baseline.enemyAttackCount,projectedEnemySwings:comparison.projected.plan.enemyAttackCount,
    procs:comparison.projected.procs,session:comparison.session};
  }else fail('unrecognized_signature_set');
  if(partyEventSaveDigest23(state)!==hash)fail('mutated_save');
  // Always rollback this review, including any accidental changes by an
  // injected fixture verifier. It never writes a claim or save revision.
  await tx.query('ROLLBACK');began=false;
  return {version:'party-idle-hunt-23-review' as const,setId,sourceRevision:scope.expectedRevision,sourceDigest:hash,
   ...review,reviewOnly:true as const,rewardsGranted:false as const,saveChanged:false as const};
 }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
}
