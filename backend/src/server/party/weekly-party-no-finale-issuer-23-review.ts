/** Independent issuer-side entrypoint ONLY for an adventure that never
 * sealed a finale. An attempted combat requires a different, approved
 * canonical execution/replay issuer; this file cannot sign victory/defeat.
 * No signing key is stored here or in the reward-serving runtime.
 * No route, scheduler, wallet mutation, or live environment access. */
import {createPrivateKey,createPublicKey,randomUUID,sign} from 'node:crypto';
import type {ChestPoolV70,ChestSqlV70} from '../loot/chest-postgres-store-v70';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {auditPartyActivityDrain23} from './weekly-party-activity-drain-audit-23-review';
import {createPartyCertificateFinalizerPorts23,readPartyCertificateScope23,
 partyTerminalSigningBytes23,parseCertificate,type Certificate} from './weekly-party-terminal-certificate-23-review';
export const PARTY_NO_FINALE_ISSUER_23_RELEASED=false;
type Scope={readonly partyId:string;readonly weekStartMs:number};
function fail(reason:string):never{throw Error('party_no_finale_issuer_23_'+reason);}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export interface NoFinaleIssuerConfig23{
 readonly keyId:string;
 /** Secret injected ONLY in isolated signer process. Never client input. */
 readonly privateKeyPem:string;
 readonly publicKeys:Readonly<Record<string,string>>;
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
 /** A real producer-side cutoff barrier is required: all ordinary online
  * and co-op receipt transactions with occurrence before close must be
  * committed and unable to append later. An empty queue or elapsed grace
  * alone is insufficient. No implementation/default is assumed here. */
 verifySourceProducersClosed(tx:ChestSqlV70,scope:Scope):Promise<boolean>;
}
export function createPartyNoFinaleIssuer23(pool:ChestPoolV70,config:NoFinaleIssuerConfig23,qaEnabled=false){
 if(!qaEnabled||PARTY_NO_FINALE_ISSUER_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(typeof config?.verifyDisposableFixture!=='function'||typeof config.verifySourceProducersClosed!=='function'||
  !/^[A-Za-z0-9_-]{1,64}$/.test(config.keyId)||typeof config.privateKeyPem!=='string'||
  config.privateKeyPem.length>4096||!Object.prototype.hasOwnProperty.call(config.publicKeys,config.keyId))
  fail('missing_signer_configuration');
 const activeKeyId=config.keyId;
 const privateKey=createPrivateKey(config.privateKeyPem);
 const approved=createPublicKey(config.publicKeys[activeKeyId]);
 if(privateKey.asymmetricKeyType!=='ed25519'||approved.asymmetricKeyType!=='ed25519'||
  !createPublicKey(privateKey).export({format:'der',type:'spki'}).equals(approved.export({format:'der',type:'spki'})))
  fail('unapproved_signing_key');
 const authority=createPartyCertificateFinalizerPorts23({
  verifyDisposableFixture:tx=>config.verifyDisposableFixture(tx),publicKeys:config.publicKeys,
 },true);
 return async(scope:Scope)=>{
  if(process.env.NODE_ENV==='production'||PARTY_NO_FINALE_ISSUER_23_RELEASED)fail('unreleased');
  if(!scope||!uuid.test(scope.partyId)||!Number.isSafeInteger(scope.weekStartMs)||scope.weekStartMs<1e12||
   scope.weekStartMs>9999999999999||scope.weekStartMs%86400000||new Date(scope.weekStartMs).getUTCDay()!==1)
   fail('invalid_scope');
  const params=[scope.partyId,new Date(scope.weekStartMs).toISOString()] as const;
  const tx=await pool.connect();let began=false;
  try{
   await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
   await tx.query("SET LOCAL lock_timeout='5s'");
   await tx.query("SET LOCAL statement_timeout='15s'");
   if(await config.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
   const week=(await tx.query<{status:string}>(
    'SELECT status FROM private.party_event_weeks_v11 WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR UPDATE',params)).rows;
   if(week.length!==1)fail('missing_event_week');
   // Exact existing certificate is reverified, never re-signed on replay.
   const prior=(await tx.query<{signed_payload:unknown}>(
    'SELECT signed_payload FROM private.party_event_terminal_certificates_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR SHARE',params)).rows;
   if(prior.length>1)fail('ambiguous_certificate');
   if(prior.length===1){
    const c=parseCertificate(typeof prior[0].signed_payload==='string'?JSON.parse(prior[0].signed_payload):prior[0].signed_payload);
    const verified=await authority.readCertifiedFinalization(tx,scope);
    if(!verified||verified.outcome!=='not_attempted'||c.outcome!=='not_attempted')fail('different_terminal_certificate_exists');
    await tx.query('COMMIT');began=false;
    return {certificateId:c.certificateId,outcome:'not_attempted' as const,replayed:true,rewardsGranted:false as const};
   }
   if(!['active','closed'].includes(week[0].status))fail('week_already_finalized');
   const source=await readPartyCertificateScope23(tx,scope,true);
   if(source.finaleHash!==null||source.loadoutHash!==null||source.reservationId!==null)
    fail('sealed_or_attempted_finale_requires_combat_issuer');
   // This is a separate trusted cutoff proof, not an assertion about
   // queue emptiness. The actual producer barrier is still a release gate.
   if(await config.verifySourceProducersClosed(tx,scope)!==true)fail('source_cutoff_not_verified');
   const audit=await auditPartyActivityDrain23(tx,scope,true);
   if(!audit.drained||audit.memberCount!==source.frozenLevels.length||audit.stageCount!==source.stage)
    fail('activity_reconciliation_required');
   const checked=await readPartyCertificateScope23(tx,scope,true);
   const {nowMs:oldTime,...oldSource}=source,{nowMs,...newSource}=checked;
   if(enemyV2SnapshotDigest(oldSource)!==enemyV2SnapshotDigest(newSource)||nowMs<oldTime)
    fail('terminal_source_changed');
   const certificate:Certificate={
    version:'party-terminal-certificate-23-review',certificateId:randomUUID(),keyId:activeKeyId,
    ...scope,planDigest:checked.planDigest,ledgerDigest:checked.ledgerDigest,levelDigest:checked.levelDigest,
    family:checked.family,difficulty:checked.difficulty,
    reservationId:null,finaleHash:null,loadoutHash:null,certifiedAtMs:nowMs,
    activityDrained:true,outcome:'not_attempted',combatRuleset:null,tiers:[],
   };
   const signature=sign(null,partyTerminalSigningBytes23(certificate),privateKey).toString('hex');
   await tx.query('INSERT INTO private.party_event_terminal_certificates_23_review(id,party_id,event_starts_at,key_id,signed_payload,signature_hex) '+
    'VALUES($1::uuid,$2::uuid,$3::timestamptz,$4,$5::jsonb,$6)',
    [certificate.certificateId,...params,activeKeyId,JSON.stringify(certificate),signature]);
   if(week[0].status==='active'){
    const closed=(await tx.query<{status:string}>(
     "UPDATE private.party_event_weeks_v11 SET status='closed' WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz AND status='active' RETURNING status",params)).rows;
    if(closed.length!==1||closed[0].status!=='closed')fail('close_cas_failed');
   }
   const verified=await authority.readCertifiedFinalization(tx,scope);
   if(!verified||verified.outcome!=='not_attempted'||verified.certifiedAtMs!==nowMs||
    verified.planDigest!==certificate.planDigest||verified.canonicalFinaleReceiptId!==null)
    fail('certificate_readback_failed');
   await tx.query('COMMIT');began=false;
   return {certificateId:certificate.certificateId,outcome:'not_attempted' as const,replayed:false,rewardsGranted:false as const};
  }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
 };
}
