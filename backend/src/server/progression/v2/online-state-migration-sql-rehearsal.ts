/** Disposable SQL rehearsal for sidecar-only migration, NOT production DDL,
 * activation or a public route. The trusted service owns the connection,
 * principal and clock. Real account writers must share a serialization gate
 * before any production adaptation; this fixture proves only its own gate.
 */
import {previewVerifiedOwnedSnapshotMigrationV2,captureLegacySnapshotPreservationV2,
 type OnlineSnapshotRowV1,type CharacterMigrationProjectionV2} from './online-state-migration-preview';
export const SNAPSHOT_MIGRATION_RELEASED=false as const;
type Tx={query<Row>(sql:string,params?:unknown[]):Promise<{rows:Row[]}>};
type Db={transaction<T>(fn:(tx:Tx)=>Promise<T>):Promise<T>};
type Receipt=Readonly<{policy:'snapshot-sidecar-qa-v1';accountId:string;requestId:string;sourceRevision:number;characterIds:readonly string[]}>;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const fail=(s:string):never=>{throw Error('eq2_snapshot_migration_'+s);};
const one=<T>(rows:T[],reason:string):T=>rows.length===1?rows[0]:fail(reason);
type SavedRow={account_id:string;character_id:string|null;revision_text:string;state:unknown};
async function readSave(tx:Tx,accountId:string):Promise<OnlineSnapshotRowV1>{
 const r=one((await tx.query<SavedRow>('select account_id::text,character_id::text,revision::text as revision_text,state from eq2_migration_qa.online_game_states where account_id=$1::uuid for update',[accountId])).rows,'missing_save');
 const revision=Number(r.revision_text);
 if(!int(revision)||String(revision)!==r.revision_text)fail('invalid_revision');
 return {account_id:r.account_id,character_id:r.character_id,revision,state:r.state};
}
/** A single immutable receipt per account. No reset, re-backfill or replay
 * of historical claims. No write to legacy save, wallet or entitlement rows.
 * A later legitimate legacy revision does not make the old receipt spendable.
 */
export async function rehearseSnapshotMigration(db:Db,accountId:string,requestId:string,expectedRevision:number){
 if(!uuid(accountId)||typeof requestId!=='string'||!/^[A-Za-z0-9_-]{8,128}$/.test(requestId)||!int(expectedRevision))fail('invalid_request');
 return db.transaction(async tx=>{
  one((await tx.query('select id from eq2_migration_qa.accounts where id=$1::uuid for update',[accountId])).rows,'missing_account');
  const existing=(await tx.query<{receipt:Receipt}>('select receipt from eq2_migration_qa.receipts where account_id=$1::uuid for update',[accountId])).rows[0]?.receipt;
  if(existing){
   if(existing.policy!=='snapshot-sidecar-qa-v1'||existing.accountId!==accountId||
     existing.requestId!==requestId||existing.sourceRevision!==expectedRevision)fail('already_migrated_or_collision');
   return {replayed:true,receipt:existing};
  }
  const row=await readSave(tx,accountId);
  if(row.revision!==expectedRevision)fail('stale_revision');
  const guard=captureLegacySnapshotPreservationV2(row);
  // All fixture roster mutations must acquire the same account lock.
  const roster=await tx.query<{id:string}>('select id::text from eq2_migration_qa.characters where account_id=$1::uuid order by id for update',[accountId]);
  const projection=previewVerifiedOwnedSnapshotMigrationV2(row,{accountId,gameRevision:expectedRevision,completeOwnedCharacterIds:roster.rows.map(r=>r.id)});
  if(projection.characters.some(c=>c.requiresLegacySkillPolicy||c.requiresClassSkillMigrationPolicy))fail('unresolved_legacy_policy');
  // Do not permanently mark an empty account migrated before first character.
  if(!projection.characters.length)fail('empty_roster');
  for(const c of projection.characters){
   one((await tx.query('insert into eq2_migration_qa.career_sidecars(character_id,account_id,source_revision,projection) values($1::uuid,$2::uuid,$3::bigint,$4::jsonb) returning character_id',[c.characterId,accountId,expectedRevision,JSON.stringify(c satisfies CharacterMigrationProjectionV2)])).rows,'sidecar_insert');
  }
  const receipt:Receipt={policy:'snapshot-sidecar-qa-v1',accountId,requestId,sourceRevision:expectedRevision,characterIds:projection.characters.map(c=>c.characterId)};
  one((await tx.query('insert into eq2_migration_qa.receipts(account_id,request_id,source_revision,receipt) values($1::uuid,$2,$3::bigint,$4::jsonb) returning account_id',[accountId,requestId,expectedRevision,JSON.stringify(receipt)])).rows,'receipt_insert');
  // Read actual persisted source again rather than checking an object alias.
  guard.assertUnchanged(await readSave(tx,accountId));
  return {replayed:false,receipt};
 });
}
