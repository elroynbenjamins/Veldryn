/** Offline staging-only operator, not an Edge endpoint.
 * Only the already scoped drain account can be migrated. Never advance phase. */
import {openScoutingQaPool} from './scouting-hosted-qa-pool.mjs';
import {createScoutingHostedDatabaseCandidate} from './scouting-hosted-db-candidate';
import {migrateScoutingHostedCandidate} from './scouting-hosted-migration-candidate';
const env=name=>Deno.env.get(name);
let connection;
try{
 if(env('SCOUTING_QA_OPERATOR_CONFIRM')!=='I_UNDERSTAND_STAGING_SCOPED_MIGRATION'||env('SUPABASE_URL')!=='https://iqfmmpvwanvvmxcftfxw.supabase.co'||env('SCOUTING_HOSTED_QA_ENABLED')!=='false')throw Error('operator_preflight');
 const accountId=env('SCOUTING_HOSTED_QA_ACCOUNT_ID');
 if(!accountId||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(accountId))throw Error('operator_account');
 const url=env('SCOUTING_HOSTED_QA_DATABASE_URL'),ca=env('SCOUTING_HOSTED_QA_DATABASE_CA');
 if(!url||!ca)throw Error('operator_configuration');
 connection=await openScoutingQaPool(url,ca);
 const db=createScoutingHostedDatabaseCandidate(connection.pool);
 const result=await migrateScoutingHostedCandidate(db,accountId);
 // Repeat through the same authoritative path to verify idempotence.
 const again=await migrateScoutingHostedCandidate(db,accountId);
 if(!again.alreadyMigrated||again.xp!==result.xp||again.level!==result.level||again.retainedSlots!==result.retainedSlots||again.characters!==result.characters)throw Error('operator_replay_mismatch');
 console.log('PASS scoped staging migration and replay; phase unchanged');
}catch(error){
 // Restrict output to known internal codes; pg errors may contain private data.
 const code=error instanceof Error?error.message:'';
 console.error(/^scouting_migration_[a-z_]+$/.test(code)||/^operator_[a-z_]+$/.test(code)?code:'scouting_qa_operator_failed');
 Deno.exitCode=1;
}finally{if(connection)await connection.close();}
