/** Isolated review-only input compiler. No client-supplied actors,
 * outcome, seed or roll selection. Uses only captured historical EQ2
 * snapshots and actual V16 donation receipts through the V18 seal.
 * Signing key stays separate from the terminal execution issuer.
 */
import {createPrivateKey,createPublicKey,sign,verify} from 'node:crypto';
import type {ChestPoolV70,ChestSqlV70} from '../loot/chest-postgres-store-v70';
import {enemyV2SnapshotDigest as digest} from '../combat/v2/enemy-engine-authority';
import type {CombatInput} from '../combat/types';
import {buildCanonicalPartyBossV92,PARTY_EVENT_EQ2_TRAIT_V92_VERSION,PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS,type FrozenPartyEventV92Witness} from './weekly-party-event-eq2-traits-v92';
import {PARTY_EVENT_BOSS_TRAITS_V90_VERSION} from './weekly-party-boss-traits-v90';
import {applyVerifiedPartyPreparation,deriveVerifiedPartyBossPreparation,type VerifiedOrderProgress} from './weekly-party-boss-v2';
import {projectRoute23} from './weekly-party-finale-series-23-review';
import {partyEventFamilyDesignV8} from './weekly-party-distinct-finales-v8';
import type {PartyEnrollmentPlan23} from './weekly-party-enrollment-23-review';
import {readFrozenPartyEq2Roster23} from './weekly-party-frozen-eq2-23-review';
import {readPartyCertificateScope23} from './weekly-party-terminal-certificate-23-review';
import {partyCertifiedTierIdentity23} from './weekly-party-combat-issuer-23-review';
import {auditPartyActivityDrain23} from './weekly-party-activity-drain-audit-23-review';
export const PARTY_COMPILED_INPUT_23_RELEASED=false;
const version='party-compiled-combat-input-23-review' as const;
type Scope={readonly partyId:string;readonly weekStartMs:number};
type Terminal=Awaited<ReturnType<typeof readPartyCertificateScope23>>;
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
function fail(reason:string):never{throw Error('party_compiled_input_23_'+reason);}
function gate(qa:boolean){if(!qa||PARTY_COMPILED_INPUT_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');}
function count(x:unknown,max:number):number{
 const n=typeof x==='string'&&/^\d+$/.test(x)?Number(x):x;
 if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0||n>max)fail('invalid_quantity');
 return n;
}
const decode=<T>(x:unknown):T=>(typeof x==='string'?JSON.parse(x):x) as T;
interface Order extends Record<string,unknown>{stage:number;kind:string;category:string;item_id:string;target_quantity:number;donated_quantity:number;total:string;before_seal:string;invalid_count:string}
async function preparation(tx:ChestSqlV70,scope:Scope,s:Terminal){
 const params=[scope.partyId,new Date(scope.weekStartMs).toISOString()] as const;
 const plans=(await tx.query<{plan:unknown;plan_digest:string}>('SELECT plan,plan_digest FROM private.party_event_enrollment_plans_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR SHARE',params)).rows;
 const plan=decode<PartyEnrollmentPlan23>(plans[0]?.plan);
 if(plans.length!==1||!plan||plan.version!=='party-enrollment-23-review'||plans[0].plan_digest!==s.planDigest||digest(plan)!==s.planDigest||
  plan.partyId!==scope.partyId||plan.eventStartsAtMs!==scope.weekStartMs||plan.eventEndsAtMs!==scope.weekStartMs+604800000||
  plan.family!==s.family||plan.difficulty!==s.difficulty||!Array.isArray(plan.orders)||!plan.orders.length||plan.orders.length>128)
  fail('invalid_frozen_plan');
 const votes=(await tx.query<{stage:number;vote_choice:string}>(
  'SELECT t.stage,t.vote_choice FROM private.party_event_stages_v11 t JOIN private.party_event_finale_seals_v18 f USING(party_id,event_starts_at) '+
  'WHERE t.party_id=$1::uuid AND t.event_starts_at=$2::timestamptz AND t.stage IN(2,3) AND t.vote_locked_at<=f.sealed_at AND t.vote_choice IS NOT NULL ORDER BY t.stage FOR SHARE OF t',params)).rows;
 const family=partyEventFamilyDesignV8(plan.family);
 if(votes.length!==2||votes[0].stage!==2||votes[1].stage!==3)fail('missing_frozen_votes');
 const route2=family.stage2.findIndex(x=>x.id===votes[0].vote_choice),route3=family.stage3.findIndex(x=>x.id===votes[1].vote_choice);
 if(route2<0||route3<0)fail('invalid_frozen_votes');
 const rows=(await tx.query<Order>(
  'SELECT o.stage,o.kind,o.category,o.item_id,o.target_quantity,o.donated_quantity,coalesce(d.total,0)::text AS total,coalesce(d.before_seal,0)::text AS before_seal,coalesce(d.invalid_count,0)::text AS invalid_count '+
  'FROM private.party_event_supply_orders_v16 o JOIN private.party_event_finale_seals_v18 f USING(party_id,event_starts_at) JOIN private.party_event_stages_v11 t USING(party_id,event_starts_at,stage) '+
  'LEFT JOIN LATERAL(SELECT sum(x.quantity) AS total,sum(x.quantity) FILTER(WHERE x.created_at<=f.sealed_at) AS before_seal,'+
  "count(*) FILTER(WHERE x.party_id<>o.party_id OR x.event_starts_at<>o.event_starts_at OR x.item_id<>o.item_id OR m.account_id IS NULL OR x.character_id<>m.character_id OR x.created_at<greatest(m.joined_at,t.opened_at) OR x.created_at>=o.event_starts_at+interval '7 days') AS invalid_count "+
  'FROM private.party_event_supply_donations_v16 x LEFT JOIN private.party_event_roster_v11 m ON m.party_id=o.party_id AND m.event_starts_at=o.event_starts_at AND m.account_id=x.account_id WHERE x.order_id=o.id) d ON true '+
  'WHERE o.party_id=$1::uuid AND o.event_starts_at=$2::timestamptz FOR SHARE OF o',params)).rows;
 if(rows.length!==plan.orders.length)fail('incomplete_supply_plan');
 const orders:VerifiedOrderProgress[]=plan.orders.map(p=>{
  const matches=rows.filter(o=>o.stage===p.stage&&o.kind===p.kind&&o.category===p.category&&o.item_id===p.itemId&&o.target_quantity===p.quantity);
  if(matches.length!==1)fail('supply_definition_mismatch');
  const r=matches[0];
  if(count(r.total,p.quantity)!==count(r.donated_quantity,p.quantity)||count(r.invalid_count,Number.MAX_SAFE_INTEGER)!==0)fail('burn_ledger_mismatch');
  return {...p,donatedQuantity:count(r.before_seal,r.donated_quantity)};
 });
 if(new Set(orders.map(o=>o.stage+':'+o.kind+':'+o.itemId)).size!==orders.length||
  orders.some(o=>o.kind==='required'&&o.donatedQuantity!==o.quantity))fail('required_preparation_not_complete_at_seal');
 const supplies=deriveVerifiedPartyBossPreparation(orders);
 if(supplies.completedRequiredStages!==3)fail('missing_required_preparation');
 return {plan,supplies,route:projectRoute23(plan.family,route2===1,route3===1)};
}
export function createPartyCompiledInputWorker23(pool:ChestPoolV70,config:{
 readonly keyId:string;readonly privateKeyPem:string;readonly compilerPublicKeyPem:string;
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
},qaEnabled=false){
 gate(qaEnabled);
 if(!config||typeof config.keyId!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(config.keyId)||
  typeof config.privateKeyPem!=='string'||config.privateKeyPem.length>4096||
  typeof config.compilerPublicKeyPem!=='string'||!config.compilerPublicKeyPem.includes('BEGIN PUBLIC KEY')||
  typeof config.verifyDisposableFixture!=='function')fail('invalid_compiler_config');
 const key=createPrivateKey(config.privateKeyPem),publicKey=createPublicKey(config.compilerPublicKeyPem),keyId=config.keyId;
 if(key.asymmetricKeyType!=='ed25519'||publicKey.asymmetricKeyType!=='ed25519'||
  !createPublicKey(key).export({format:'der',type:'spki'}).equals(publicKey.export({format:'der',type:'spki'})))fail('compiler_key_mismatch');
 return async(scope:Scope,expectedTier?:number)=>{
  if(expectedTier!==undefined&&(!Number.isInteger(expectedTier)||expectedTier<1||expectedTier>12))fail('invalid_expected_tier');
  gate(qaEnabled);
  if(!uuid(scope?.partyId)||!Number.isSafeInteger(scope.weekStartMs)||scope.weekStartMs<1e12||
   scope.weekStartMs>9999999999999||scope.weekStartMs%86400000||new Date(scope.weekStartMs).getUTCDay()!==1)fail('invalid_scope');
  const params=[scope.partyId,new Date(scope.weekStartMs).toISOString()] as const;
  const tx=await pool.connect();let began=false;
  try{
   await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
   await tx.query("SET LOCAL lock_timeout='5s'");
   await tx.query("SET LOCAL statement_timeout='15s'");
   if(await config.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
   const weeks=(await tx.query<{status:string;certified:boolean}>('SELECT w.status,EXISTS(SELECT 1 FROM private.party_event_terminal_certificates_23_review c WHERE c.party_id=w.party_id AND c.event_starts_at=w.event_starts_at) AS certified FROM private.party_event_weeks_v11 w WHERE w.party_id=$1::uuid AND w.event_starts_at=$2::timestamptz FOR UPDATE',params)).rows;
   if(weeks.length!==1||weeks[0].status!=='closed'||weeks[0].certified!==false)fail('week_not_compilable');
   const s=await readPartyCertificateScope23(tx,scope,true);
   if(!uuid(s.reservationId)||!sha(s.finaleHash)||!sha(s.loadoutHash)||s.stage!==3||s.sealedAtMs===null||s.effectiveFrozenAtMs===null||s.reservationAtMs===null)fail('missing_frozen_finale');
   const audit=await auditPartyActivityDrain23(tx,scope,true);
   if(!audit.drained||audit.stageCount!==3||audit.memberCount!==s.frozenLevels.length)fail('activity_reconciliation_required');
   const members=await readFrozenPartyEq2Roster23(tx,scope,true);
   if(members.length!==s.frozenLevels.length||members.some((m,i)=>m.binding.accountId!==s.frozenLevels[i].accountId||m.binding.characterId!==s.frozenLevels[i].characterId||Date.parse(m.binding.savedAt)>s.effectiveFrozenAtMs!))fail('frozen_roster_mismatch');
   const {plan,supplies,route}=await preparation(tx,scope,s);
   const bindings=members.map(({binding:b})=>({accountId:b.accountId,characterId:b.characterId,loadoutId:b.loadoutId,revision:b.revision,snapshotHash:b.snapshotHash}));
   const sources=members.map(m=>m.equipmentSource);
   const reactiveSets=members.flatMap(m=>m.reactiveSetSource===null?[]:[m.reactiveSetSource]);
   const players=members.map(m=>{
    const actor=applyVerifiedPartyPreparation(m.actor,supplies),a=actor.alchemyModifiers;
    return {...actor,alchemyModifiers:{...a,outgoing:(a?.outgoing??1)*route.outgoing,incoming:(a?.incoming??1)*route.incoming,
     healing:(a?.healing??1)*route.healing,shielding:(a?.shielding??1)*route.shielding}};
   });
   // Do not compile a whole ladder unnecessarily. Persist just the next
   // unexecuted tier; a retry returns the existing identical signed input.
   const executions=(await tx.query<{tier:number;outcome:string}>('SELECT tier,outcome FROM private.party_event_combat_executions_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz ORDER BY tier FOR SHARE',params)).rows;
   if(executions.length>12||executions.some((e,i)=>e.tier!==i+1||e.outcome!=='victory'))fail('ladder_not_compilable');
   const tier=executions.length+1;
   if(expectedTier!==undefined&&expectedTier!==tier)fail('stale_compiler_job');
   if(tier>12)fail('ladder_complete');
   const identity=partyCertifiedTierIdentity23(s.reservationId,tier);
   const witness:FrozenPartyEventV92Witness={source:'server-persisted-party-boss-v92',ruleset:PARTY_EVENT_EQ2_TRAIT_V92_VERSION,
    phaseKitVersion:PARTY_EVENT_BOSS_TRAITS_V90_VERSION,mode:'new-run-only',...identity,eventId:s.reservationId,
    partyId:scope.partyId,family:plan.family,difficulty:plan.difficulty,tier,revision:1,
    weekStartsAtMs:scope.weekStartMs,weekEndsAtMs:plan.eventEndsAtMs,frozenAtMs:s.effectiveFrozenAtMs,settlementAtMs:s.reservationAtMs,
    roster:sources.map(x=>({accountId:x.accountId,characterId:x.characterId,actorId:x.actorId,receiptRevision:x.revision,equipmentReceiptDigest:x.equipmentReceiptDigest}))};
   const combat:CombatInput={seed:identity.seed,players,enemies:[buildCanonicalPartyBossV92(players,witness)],maxDurationMs:PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS};
   const payload={version,keyId,...scope,reservationId:s.reservationId,encounterId:identity.encounterId,tier,
    planDigest:s.planDigest,ledgerDigest:s.ledgerDigest,finaleHash:s.finaleHash,loadoutHash:s.loadoutHash,bindings,witness,combat,sources,reactiveSets};
   const inputDigest=digest(payload),bytes=Buffer.from(version+':'+inputDigest,'utf8');
   const old=(await tx.query<{signed_payload:unknown;signature_hex:string;key_id:string}>('SELECT signed_payload,signature_hex,key_id FROM private.party_event_compiled_combat_inputs_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz AND tier=$3 FOR SHARE',[...params,tier])).rows;
   if(old.length>1)fail('ambiguous_input');
   if(old.length){
    if(old[0].key_id!==keyId||digest(decode(old[0].signed_payload))!==inputDigest||!/^[a-f0-9]{128}$/.test(old[0].signature_hex)||
     !verify(null,bytes,publicKey,Buffer.from(old[0].signature_hex,'hex')))fail('existing_input_conflict');
   }else{
    const signature=sign(null,bytes,key).toString('hex');
    await tx.query('INSERT INTO private.party_event_compiled_combat_inputs_23_review(party_id,event_starts_at,reservation_id,tier,encounter_id,key_id,signed_payload,signature_hex) VALUES($1::uuid,$2::timestamptz,$3::uuid,$4,$5::uuid,$6,$7::jsonb,$8)',[...params,s.reservationId,tier,identity.encounterId,keyId,JSON.stringify(payload),signature]);
    const readback=(await tx.query<{signed_payload:unknown;signature_hex:string}>('SELECT signed_payload,signature_hex FROM private.party_event_compiled_combat_inputs_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz AND tier=$3',[...params,tier])).rows;
    if(readback.length!==1||digest(decode(readback[0].signed_payload))!==inputDigest||readback[0].signature_hex!==signature)fail('compiled_input_readback_failed');
   }
   await tx.query('COMMIT');began=false;
   return {tier,encounterId:identity.encounterId,inputDigest,replayed:old.length===1,combatExecuted:false as const,rewardsGranted:false as const};
  }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
 };
}
