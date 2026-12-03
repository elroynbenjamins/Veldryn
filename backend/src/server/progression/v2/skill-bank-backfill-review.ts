/**
 * PRIVATE, UNMOUNTED, REVIEW-ONLY account backfill. Requires a pinned privileged
 * SQL connection and explicitly enabled review. Not a migration runner, API,
 * player-supplied snapshot, or automatic database activation.
 */
import type {CombatV2SqlPool} from '../../combat/v2/solo-reward-transactional-store';
import {enemyV2SnapshotDigest as digest} from '../../combat/v2/enemy-engine-authority';
import {previewOnlineSnapshotMigrationV2,previewLegacySingleCharacterSnapshotMigrationV2,type OnlineSnapshotMigrationV2} from './online-state-migration-preview';
const fail=(reason:string):never=>{throw Error('skill_bank_backfill_v2_'+reason);};
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const object=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safeRevision=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
type BankReceipt={version:2;accountId:string;sourceRevision:number;projection:OnlineSnapshotMigrationV2;receiptDigest:string};
function verifiedReceipt(raw:unknown,accountId:string,expected:number):BankReceipt{
 if(!object(raw)||raw.version!==2||raw.accountId!==accountId||raw.sourceRevision!==expected||
    !object(raw.projection)||raw.projection.accountId!==accountId||raw.projection.expectedSnapshotRevision!==expected||
    !Array.isArray(raw.projection.characters)||typeof raw.receiptDigest!=='string')throw Error('skill_bank_backfill_v2_receipt_conflict');
 const {receiptDigest,...body}=raw;
 if(digest(body)!==receiptDigest)fail('receipt_digest_mismatch');
 return JSON.parse(JSON.stringify(raw)) as BankReceipt;
}
export async function backfillSkillBanksReviewV2(pool:CombatV2SqlPool,accountId:string,expectedRevision:number,reviewEnabled=false):Promise<BankReceipt>{
 if(reviewEnabled!==true)fail('disabled');
 if(!uuid(accountId)||!safeRevision(expectedRevision))fail('invalid_scope');
 const tx=await pool.connect();let started=false;
 try{
  await tx.query('BEGIN');started=true;
  await tx.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::uuid,0))",[accountId]);
  const prior=await tx.query<{receipt:unknown;receipt_digest:string;source_revision:string}>(`select receipt,receipt_digest,source_revision::text
    from private.character_skill_bank_backfills_v2 where account_id=$1::uuid for update`,[accountId]);
  if(prior.rows.length>1)fail('duplicate_receipt');
  if(prior.rows.length){
   const row=prior.rows[0],receipt=verifiedReceipt(row.receipt,accountId,expectedRevision);
   if(row.receipt_digest!==receipt.receiptDigest||row.source_revision!==String(expectedRevision))fail('receipt_conflict');
   // Retry never overwrites later earned XP; missing banks signal an incomplete
   // account lifecycle rather than silently recreating a deleted character.
   const owned=await tx.query<{character_id:string|null;overall_xp:string|null;award_xp:string|null;fingerprint:string|null;activation_matches:boolean|null}>(`select b.character_id::text,o.overall_character_xp::text as overall_xp,
     a.overall_character_xp_delta::text as award_xp,a.fingerprint,
     (o.activated_at=b.activated_at and b.activated_at=m.activated_at and o.progression_version=1) as activation_matches
     from public.characters c
     left join private.character_skill_banks_v2 b on c.id=b.character_id
     left join private.character_career_progress_v2 o on o.character_id=c.id
     left join private.character_career_awards_v2 a on a.character_id=c.id and a.source_kind='migration_backfill' and a.source_id='skill-bank-backfill:'||c.id::text
     join private.character_skill_bank_backfills_v2 m on m.account_id=c.account_id
     where c.account_id=$1::uuid order by c.id`,[accountId]);
   const expected=receipt.projection.characters.map(c=>c.characterId).sort();
   if(digest(owned.rows.map(r=>r.character_id))!==digest(expected))fail('replay_roster_changed');
   for(const v of owned.rows){
    const p=receipt.projection.characters.find(x=>x.characterId===v.character_id);
    if(!p||v.activation_matches!==true||v.award_xp!==String(p.overallCharacterXp)||v.fingerprint!==receipt.receiptDigest||
       v.overall_xp===null||!safeRevision(Number(v.overall_xp))||Number(v.overall_xp)<p.overallCharacterXp)
      fail('replay_overall_bank_conflict');
   }
   await tx.query('COMMIT');started=false;return receipt;
  }
  const game=await tx.query<{account_id:string;character_id:string|null;revision:string;state:unknown}>(`select account_id::text,character_id::text,revision::text,state
    from public.online_game_states where account_id=$1::uuid for update`,[accountId]);
  const g=game.rows[0];
  if(game.rows.length!==1||!g||g.account_id!==accountId||g.revision!==String(expectedRevision)||!object(g.state))
   throw Error('skill_bank_backfill_v2_stale_save');
  const roster=await tx.query<{id:string;class_id:string}>(`select id::text,class_id from public.characters
    where account_id=$1::uuid order by id for update`,[accountId]);
  const owned=roster.rows.map(r=>r.id);
  if(!owned.length||owned.some(id=>!uuid(id))||new Set(owned).size!==owned.length)fail('roster_unverified');
  const snapshot={...g,revision:expectedRevision};
  const projection=Object.prototype.hasOwnProperty.call(g.state,'otherCharacters')
    ?previewOnlineSnapshotMigrationV2(snapshot)
    :previewLegacySingleCharacterSnapshotMigrationV2(snapshot,{accountId,gameRevision:expectedRevision,completeOwnedCharacterIds:owned});
  if(digest(projection.characters.map(c=>c.characterId).sort())!==digest([...owned].sort()))fail('roster_mismatch');
  const proposals=projection.characters.map(p=>{
   if(p.requiresClassSkillMigrationPolicy||p.requiresLegacySkillPolicy||!p.combinedClassSkill)throw Error('skill_bank_backfill_v2_unresolved_migration_policy');
   if(roster.rows.find(r=>r.id===p.characterId)?.class_id!==p.combinedClassSkill.combined.classId)fail('class_mismatch');
   return {id:p.characterId,mastery:p.combinedClassSkill.combined,professions:p.mappedProfessionXp,overall:p.overallCharacterXp};
  });
  const existing=await tx.query<{character_id:string}>(`select b.character_id::text from private.character_skill_banks_v2 b
    join public.characters c on c.id=b.character_id where c.account_id=$1::uuid for update of b`,[accountId]);
  if(existing.rows.length)fail('existing_bank_without_receipt');
  const existingOverall=await tx.query(`select o.character_id from private.character_career_progress_v2 o
   join public.characters c on c.id=o.character_id where c.account_id=$1::uuid for update of o`,[accountId]);
  if(existingOverall.rows.length)fail('existing_overall_bank_without_receipt');
  const existingAwards=await tx.query(`select a.character_id from private.character_career_awards_v2 a
   join public.characters c on c.id=a.character_id where c.account_id=$1::uuid for update of a`,[accountId]);
  if(existingAwards.rows.length)fail('existing_overall_award_without_receipt');
  const body={version:2 as const,accountId,sourceRevision:expectedRevision,projection};
  const receipt={...body,receiptDigest:digest(body)};
  const clock=await tx.query<{activated_at:string}>('select clock_timestamp()::text as activated_at');
  const activated=clock.rows[0]?.activated_at;
  if(clock.rows.length!==1||typeof activated!=='string'||!activated)throw Error('skill_bank_backfill_v2_clock_unverified');
  for(const p of proposals){
   const saved=await tx.query<{character_id:string;mastery:unknown;profession_xp:unknown;bank_revision:string;migration_game_revision:string}>(`insert into private.character_skill_banks_v2
    (character_id,mastery,profession_xp,activated_at,migration_game_revision)
    values ($1::uuid,$2::jsonb,$3::jsonb,$4::timestamptz,$5::bigint)
    returning character_id::text,mastery,profession_xp,bank_revision::text,migration_game_revision::text`,
    [p.id,JSON.stringify(p.mastery),JSON.stringify(p.professions),activated,String(expectedRevision)]);
   const v=saved.rows[0];
   if(saved.rows.length!==1||!v||v.character_id!==p.id||v.bank_revision!=='0'||v.migration_game_revision!==String(expectedRevision)||
     digest(v.mastery)!==digest(p.mastery)||digest(v.profession_xp)!==digest(p.professions))fail('bank_readback_mismatch');
   const overall=await tx.query<{character_id:string;xp:string;version:number;activation_matches:boolean}>(`insert into private.character_career_progress_v2
    (character_id,overall_character_xp,progression_version,activated_at,migrated_at)
    values ($1::uuid,$2::bigint,1,$3::timestamptz,$3::timestamptz)
    returning character_id::text,overall_character_xp::text as xp,progression_version as version,
    (activated_at=$3::timestamptz and migrated_at=$3::timestamptz) as activation_matches`,
    [p.id,String(p.overall),activated]);
   const o=overall.rows[0];
   if(overall.rows.length!==1||!o||o.character_id!==p.id||o.xp!==String(p.overall)||o.version!==1||o.activation_matches!==true)
    fail('overall_readback_mismatch');
   const award=await tx.query<{character_id:string;source_id:string;xp:string;fingerprint:string}>(`insert into private.character_career_awards_v2
    (source_kind,source_id,character_id,progression_version,overall_character_xp_delta,profession_id,profession_xp_delta,fingerprint)
    values ('migration_backfill',$1,$2::uuid,1,$3::bigint,null,0,$4)
    returning character_id::text,source_id,overall_character_xp_delta::text as xp,fingerprint`,
    ['skill-bank-backfill:'+p.id,p.id,String(p.overall),receipt.receiptDigest]);
   const a=award.rows[0];
   if(award.rows.length!==1||!a||a.character_id!==p.id||a.source_id!=='skill-bank-backfill:'+p.id||
      a.xp!==String(p.overall)||a.fingerprint!==receipt.receiptDigest)fail('overall_award_readback_mismatch');
  }
  const saved=await tx.query<{receipt:unknown;receipt_digest:string}>(`insert into private.character_skill_bank_backfills_v2
    (account_id,source_revision,receipt_digest,receipt,activated_at) values ($1::uuid,$2::bigint,$3,$4::jsonb,$5::timestamptz)
    returning receipt,receipt_digest`,[accountId,String(expectedRevision),receipt.receiptDigest,JSON.stringify(receipt),activated]);
  if(saved.rows.length!==1||saved.rows[0].receipt_digest!==receipt.receiptDigest||
    verifiedReceipt(saved.rows[0].receipt,accountId,expectedRevision).receiptDigest!==receipt.receiptDigest)fail('receipt_readback_mismatch');
  await tx.query('COMMIT');started=false;return receipt;
 }catch(e){if(started)try{await tx.query('ROLLBACK')}catch{}throw e;}finally{tx.release();}
}
