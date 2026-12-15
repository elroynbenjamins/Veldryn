/** One authenticated private entry point for the 2.3 review components.
 * No HTTP registration, service-role grants, production toggle, scheduler or
 * client-supplied identity. Host must supply a verified Auth client and
 * disposable database ports; all child writers retain their own gates. */
import type {ChestPoolV70} from '../src/server/loot/chest-postgres-store-v70';
import type {VerifiedUserAuthV34} from './party-event-authenticated-read-v34';
import {PARTY_EVENT_READONLY_STATUS_SQL_V33,parsePartyEventReadOnlyStatusV33} from './party-event-readonly-status-v33';
import {checkPartyEventCurrentStatusV40} from './party-event-current-read-v40';
import {createPartyEventCommandReview23} from './party-event-command-23-review';
import {createPartyEnrollmentSqlReview23} from './party-event-enrollment-23-review';
import {createPartyChestClaimHostReview23} from './party-event-chest-claim-23-review';
import {createPartySigilExchangeReview23} from './party-event-sigil-exchange-23-review';
import type {PartyChestOpeningReviewPorts23} from './party-event-chest-opening-23-review';
import {createPartyFinalizedProofReader23} from '../src/server/party/weekly-party-finalized-proof-23-review';
import {createPartyFinalizerProofPorts23,type PartyFinalizerPorts23} from '../src/server/party/weekly-party-finalizer-23-review';
import {createPartyCertificateFinalizerPorts23} from '../src/server/party/weekly-party-terminal-certificate-23-review';
import {PARTY_RUNTIME_SCHEMA_23,parsePartyRuntimeRequest23,type PartyRuntimeResponse23} from '../../apps/mobile/src/core/party-event-runtime-23';
import type {PartyFrozenEq2Ports23} from '../src/server/party/weekly-party-frozen-eq2-23-review';
import {extendPartyProgressStatus23} from './party-event-progress-status-23-review';
export const PARTY_RUNTIME_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const bearer=/^Bearer ([A-Za-z0-9._~-]{20,4096})$/;
function fail(reason:string):never{throw Error('party_runtime_23_'+reason);}
type EnrollmentPorts=Parameters<typeof createPartyEnrollmentSqlReview23>[1];
export function createPartyRuntimeReview23(pool:ChestPoolV70,auth:VerifiedUserAuthV34,
 ports:Omit<PartyChestOpeningReviewPorts23,'readCanonicalProof'>&{readonly terminalCertificatePublicKeys:Readonly<Record<string,string>>}&Pick<EnrollmentPorts,'readTrustedCatalogue'>&{readonly exactEq2ReviewPorts?:PartyFrozenEq2Ports23},
 chestSecret:Uint8Array,qaEnabled=false){
 if(!qaEnabled||PARTY_RUNTIME_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(typeof auth?.auth?.getUser!=='function'||typeof ports?.verifyDisposableFixture!=='function'||
  typeof ports.readTrustedCatalogue!=='function')fail('missing_private_ports');
 // Only server-created objects can carry authority between adapters.
 // Nothing sent over a transport is ever looked up as this capability.
 const sessions=new WeakMap<object,{accountId:string}>();
 const authenticate=async(context:unknown)=>context&&typeof context==='object'?sessions.get(context)??null:null;
 // The runtime no longer accepts a generic callback returning an assembled
 // V61 proof. Read actual locked ledgers; only the missing canonical
 // finalizer/tier policy authority is supplied by the private host.
 const authority=createPartyCertificateFinalizerPorts23({
  verifyDisposableFixture:tx=>ports.verifyDisposableFixture(tx),
  publicKeys:ports.terminalCertificatePublicKeys,
 },true);
 const reader=createPartyFinalizedProofReader23(createPartyFinalizerProofPorts23(authority,true),true);
 const common={
  authenticate,readCanonicalProof:reader.readCanonicalProof,
  ...(ports.exactEq2ReviewPorts?{exactEq2ReviewPorts:ports.exactEq2ReviewPorts}:{}),
  verifyDisposableFixture:(tx:Parameters<PartyFinalizerPorts23['verifyDisposableFixture']>[0])=>ports.verifyDisposableFixture(tx),
  entropyKeyVersion:ports.entropyKeyVersion,
  resolveEntropyKey:(version:string)=>ports.resolveEntropyKey(version),
  readTrustedCatalogue:(...args:Parameters<EnrollmentPorts['readTrustedCatalogue']>)=>ports.readTrustedCatalogue(...args),
 };
 const enrollment=createPartyEnrollmentSqlReview23(pool,common,true);
 const command=createPartyEventCommandReview23(pool,common,true);
 const chest=createPartyChestClaimHostReview23(pool,common,chestSecret,true);
 const exchange=createPartySigilExchangeReview23(pool,common,true);
 async function current(accountId:string){
  const tx=await pool.connect();let began=false;
  try{
   await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');began=true;
   await tx.query("SET LOCAL statement_timeout='5s'");
   if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
   const rows=(await tx.query<{snapshot:unknown}>(PARTY_EVENT_READONLY_STATUS_SQL_V33,[accountId])).rows;
   if(rows.length>1)fail('ambiguous_status');
   const raw=rows[0]?.snapshot;
   const projected=await extendPartyProgressStatus23(tx,accountId,rows.length?parsePartyEventReadOnlyStatusV33(typeof raw==='string'?JSON.parse(raw):raw):null,true);
   const event=projected?checkPartyEventCurrentStatusV40(projected,Date.now()):null;
   await tx.query('COMMIT');began=false;
   return {schema:'party-event-status-http-v39',claimsEnabled:false,donationsEnabled:false,combatEnabled:false,event};
  }catch(e){if(began)await tx.query('ROLLBACK');throw e;}finally{tx.release();}
 }
 return async(authorization:unknown,raw:unknown):Promise<PartyRuntimeResponse23>=>{
  if(process.env.NODE_ENV==='production'||PARTY_RUNTIME_23_RELEASED)fail('unreleased');
  const request=parsePartyRuntimeRequest23(raw);
  if(!request||typeof authorization!=='string')fail('invalid_request');
  const match=bearer.exec(authorization);
  if(!match)fail('unauthorized');
  let accountId:string;
  try{
   const checked=await auth.auth.getUser(match[1]);
   if(checked.error||!checked.data?.user?.id||!uuid.test(checked.data.user.id))fail('unauthorized');
   accountId=checked.data.user.id;
  }catch{fail('unauthorized');}
  const session={};sessions.set(session,{accountId});
  try{
   let response:unknown;
   switch(request.channel){
    case 'status':response=await current(accountId);break;
    case 'enrollment':response=await enrollment(session,request.payload);break;
    case 'command':response=await command(session,request.payload);break;
    case 'chest':response=await chest(session,request.payload);break;
    case 'exchange':response=await exchange(session,request.payload);break;
   }
   return {schema:PARTY_RUNTIME_SCHEMA_23,accountId,channel:request.channel,
    readTimeMs:Date.now(),response,reviewOnly:true};
  }finally{sessions.delete(session);}
 };
}
