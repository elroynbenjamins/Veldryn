/** Hidden read-only authenticated adapter. NOT mounted to an HTTP route. */
import type {CombatV2SqlPool} from '../../combat/v2/solo-reward-transactional-store';
import {validateCombinedClassSkillReviewV2} from '../../combat/v2/solo-reward-xp-projection-review';
import {projectCharacterProgressionV2,professionTotalXpForLevelV2,overallTotalXpForLevelV2} from './character-progression';
import {enemyV2SnapshotDigest as digest} from '../../combat/v2/enemy-engine-authority';
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const record=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safeRev=(value:string)=>{
 if(!/^(0|[1-9][0-9]*)$/.test(value)||!Number.isSafeInteger(Number(value)))throw Error('skill_bank_read_revision');
 return Number(value);
};
/** Single MVCC read across ownership, bank and account migration audit.
 * Return only current validated Mastery, no legacy receipt or account ID. */
async function readSkillBanksReviewV2(pool:CombatV2SqlPool,accountId:string,characterId:string,enabled=false,full=false){
 if(enabled!==true)throw Error('skill_bank_read_disabled');
 if(!uuid(accountId)||!uuid(characterId))throw Error('skill_bank_read_scope');
 const tx=await pool.connect();
 try{
  const result=await tx.query<{character_id:string;class_id:string;mastery:unknown;bank_revision:string;migration_revision:string;source_revision:string;receipt:unknown;receipt_digest:string;activated:boolean;overall_xp:string;award_xp:string;award_fingerprint:string;combat_level:number;profession_xp:unknown;ledger_xp:string}>(`select c.id::text as character_id,c.class_id,b.mastery,b.bank_revision::text,
    b.migration_game_revision::text as migration_revision,a.source_revision::text,a.receipt,a.receipt_digest,
    o.overall_character_xp::text as overall_xp,w.overall_character_xp_delta::text as award_xp,w.fingerprint as award_fingerprint,
    c.level as combat_level,b.profession_xp,
    (select coalesce(sum(x.overall_character_xp_delta),0)::text from private.character_career_awards_v2 x where x.character_id=c.id) as ledger_xp,
    (b.activated_at=a.activated_at and b.activated_at<=clock_timestamp() and o.activated_at=b.activated_at and o.progression_version=1) as activated
    from public.characters c join private.character_skill_banks_v2 b on b.character_id=c.id
    join private.character_skill_bank_backfills_v2 a on a.account_id=c.account_id
    join private.character_career_progress_v2 o on o.character_id=c.id
    join private.character_career_awards_v2 w on w.character_id=c.id and w.source_kind='migration_backfill' and w.source_id='skill-bank-backfill:'||c.id::text
    where c.account_id=$1::uuid and c.id=$2::uuid`,[accountId,characterId]);
  if(!result.rows.length)return null;
  const r=result.rows[0];
  if(result.rows.length!==1||r.character_id!==characterId||r.activated!==true||r.source_revision!==r.migration_revision||
    !record(r.receipt)||r.receipt.version!==2||r.receipt.accountId!==accountId||r.receipt.sourceRevision!==safeRev(r.source_revision)||
    !record(r.receipt.projection)||!Array.isArray(r.receipt.projection.characters))throw Error('skill_bank_read_unverified');
  const {receiptDigest,...body}=r.receipt;
  if(receiptDigest!==r.receipt_digest||digest(body)!==receiptDigest)throw Error('skill_bank_read_audit_digest');
  const originals=r.receipt.projection.characters.filter(p=>record(p)&&p.characterId===characterId);
  if(originals.length!==1||!record(originals[0].combinedClassSkill))throw Error('skill_bank_read_audit_character');
  const original=originals[0];
  if(typeof original.overallCharacterXp!=='number'||!Number.isSafeInteger(original.overallCharacterXp)||
     original.overallCharacterXp<0||r.award_xp!==String(original.overallCharacterXp)||
     r.award_fingerprint!==receiptDigest||safeRev(r.overall_xp)<original.overallCharacterXp)
   throw Error('skill_bank_read_overall_drift');
  const initial=validateCombinedClassSkillReviewV2(originals[0].combinedClassSkill.combined);
  const mastery=validateCombinedClassSkillReviewV2(r.mastery);
  if(mastery.classId!==r.class_id||initial.classId!==mastery.classId||mastery.xp<initial.xp||
    mastery.fractionalXp!==initial.fractionalXp)throw Error('skill_bank_read_balance_drift');
  const evidence={characterId,...mastery,bankRevision:safeRev(r.bank_revision)};
  if(!full)return {evidence};
  // Overall XP includes the immutable migration award and every incremental
  // award. Unlike the Mastery-only projection, a full read proves the sum.
  const overallCharacterXp=safeRev(r.overall_xp);
  if(safeRev(r.ledger_xp)!==overallCharacterXp)throw Error('skill_bank_read_overall_ledger_drift');
  if(!record(r.profession_xp)||!record(original.mappedProfessionXp))throw Error('skill_bank_read_profession_unverified');
  const professionXp:Record<string,number>={};
  if(Object.keys(r.profession_xp).sort().join('|')!==Object.keys(original.mappedProfessionXp).sort().join('|'))
    throw Error('skill_bank_read_profession_roster_drift');
  for(const [id,xp] of Object.entries(r.profession_xp)){
   const initialXp=original.mappedProfessionXp[id];
   if(typeof xp!=='number'||!Number.isSafeInteger(xp)||xp<0||xp>professionTotalXpForLevelV2(100)||
      typeof initialXp!=='number'||!Number.isSafeInteger(initialXp)||xp<initialXp)
    throw Error('skill_bank_read_profession_drift');
   professionXp[id]=xp;
  }
  const levels=projectCharacterProgressionV2({combatLevel:r.combat_level,overallCharacterXp,professionXp});
  const overallLevel=levels.overallCharacterLevel;
  return {evidence,progression:{version:1 as const,characterId,classId:mastery.classId,bankRevision:evidence.bankRevision,
    overallCharacterXp,overallCharacterLevel:overallLevel,combatLevel:levels.combatLevel,
    overallProgressXp:overallLevel===100?0:overallCharacterXp-overallTotalXpForLevelV2(overallLevel),
    overallNextLevelXp:overallLevel===100?0:overallTotalXpForLevelV2(overallLevel+1)-overallTotalXpForLevelV2(overallLevel),
    mastery:evidence,professions:Object.entries(professionXp).map(([skillId,xp])=>({skillId,xp,level:levels.professionLevels[skillId as keyof typeof levels.professionLevels]}))}};

 }finally{tx.release();}
}
/** Backward-compatible Mastery-only view; existing callers get same DTO. */
export async function readMasteryReviewV2(pool:CombatV2SqlPool,accountId:string,characterId:string,enabled=false){
 return (await readSkillBanksReviewV2(pool,accountId,characterId,enabled))?.evidence??null;
}
export async function readCharacterProgressionReviewV2(pool:CombatV2SqlPool,accountId:string,characterId:string,enabled=false){
 const result=await readSkillBanksReviewV2(pool,accountId,characterId,enabled,true);
 return result?.progression??null;
}
type Deps={pool:CombatV2SqlPool;enabled:()=>boolean;authenticate:(token:string)=>Promise<{accountId:string}|null>;eligible:(accountId:string)=>Promise<boolean>};
export async function handlePrivateMasteryReadV2(deps:Deps,authorization:string|undefined,body:unknown){
 try{
  if(deps.enabled()!==true)return {status:404,body:{ok:false,error:'feature_disabled'}};
  if(typeof authorization!=='string'||authorization.length>8192||!/^Bearer [^\s]+$/.test(authorization))return {status:401,body:{ok:false,error:'auth_required'}};
  const principal=await deps.authenticate(authorization.slice(7));
  if(!principal||!uuid(principal.accountId))return {status:401,body:{ok:false,error:'auth_required'}};
  if(deps.enabled()!==true||await deps.eligible(principal.accountId)!==true||deps.enabled()!==true)return {status:404,body:{ok:false,error:'feature_disabled'}};
  if(!record(body)||Object.keys(body).length!==1||!uuid(body.characterId))return {status:400,body:{ok:false,error:'invalid_scope'}};
  const mastery=await readMasteryReviewV2(deps.pool,principal.accountId,body.characterId,true);
  if(deps.enabled()!==true)return {status:404,body:{ok:false,error:'feature_disabled'}};
  if(!mastery)return {status:404,body:{ok:false,error:'mastery_unavailable'}};
  return {status:200,body:{ok:true,mastery}};
 }catch{return {status:503,body:{ok:false,error:'mastery_unavailable'}};}
}

/** Same private authentication/eligibility boundary. No public mount. */
export async function handlePrivateCharacterProgressionReadV2(deps:Deps,authorization:string|undefined,body:unknown){
 try{
  if(deps.enabled()!==true)return {status:404,body:{ok:false,error:'feature_disabled'}};
  if(typeof authorization!=='string'||authorization.length>8192||!/^Bearer [^\s]+$/.test(authorization))return {status:401,body:{ok:false,error:'auth_required'}};
  const principal=await deps.authenticate(authorization.slice(7));
  if(!principal||!uuid(principal.accountId))return {status:401,body:{ok:false,error:'auth_required'}};
  if(deps.enabled()!==true||await deps.eligible(principal.accountId)!==true||deps.enabled()!==true)return {status:404,body:{ok:false,error:'feature_disabled'}};
  if(!record(body)||Object.keys(body).length!==1||!uuid(body.characterId))return {status:400,body:{ok:false,error:'invalid_scope'}};
  const progression=await readCharacterProgressionReviewV2(deps.pool,principal.accountId,body.characterId,true);
  if(deps.enabled()!==true)return {status:404,body:{ok:false,error:'feature_disabled'}};
  return progression?{status:200,body:{ok:true,progression}}:{status:404,body:{ok:false,error:'progression_unavailable'}};
 }catch{return {status:503,body:{ok:false,error:'progression_unavailable'}};}
}
