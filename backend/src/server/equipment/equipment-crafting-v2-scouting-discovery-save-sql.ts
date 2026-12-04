/** Disposable shared-account discovery settlement, not a live reward writer.
 * The upstream survey proof must originate in the authoritative completion
 * transaction; the generated-catalogue fixture only simulates that issuer.
 * No travel grant, combat registration, XP or wallet change. */
import {createHash} from 'node:crypto';
import {decideEliteDiscoveryReview,type FrozenEliteSurvey} from '../exploration/scouting-elite-discovery-roll-review';
import type {EliteDiscoveryEvidence} from '../exploration/scouting-elite-review';
import {lockSaveTrainingOwner} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase} from './equipment-crafting-v2-starter-material-sql-adapter';
import type {StarterPrincipal} from './equipment-crafting-v2-starter-material-settlement';
export const SAVE_SCOUT_DISCOVERY_RELEASED=false as const;
type Outcome={decision:EliteDiscoveryEvidence|null};
type Proof={account_id:string;character_id:string;completion_id:string;survey:FrozenEliteSurvey;key_digest:string};
const fail=(s:string):never=>{throw Error('eq2_save_scout_discovery_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(s);
export const scoutDiscoveryKeyDigestQA=(key:string)=>createHash('sha256').update(key).digest('hex');
export async function settleSaveScoutDiscoveryQA(db:StarterSqlDatabase,p:StarterPrincipal,completionId:string,serverKey:string,nowMs:number){
 if(!id(p.accountId)||!id(p.characterId)||!id(completionId)||typeof serverKey!=='string'||serverKey.length<32||!Number.isSafeInteger(nowMs)||nowMs<0)return fail('invalid_request');
 return db.transaction(async sql=>{
  await lockSaveTrainingOwner(sql,p);
  const rows=(await sql.query<Proof>('select * from eq2_save_qa.scouting_elite_survey_proofs where completion_id=$1 for update',[completionId])).rows;
  if(rows.length!==1)return fail('missing_proof');
  const r=rows[0],s=r.survey;
  if(r.account_id!==p.accountId||r.character_id!==p.characterId||!s||s.accountId!==p.accountId||s.characterId!==p.characterId||s.completionId!==completionId||s.settled!==true||r.key_digest!==scoutDiscoveryKeyDigestQA(serverKey))return fail('invalid_proof');
  const previous=(await sql.query<{outcome:Outcome}>('select outcome from eq2_save_qa.scouting_elite_decisions where completion_id=$1 and account_id=$2 and character_id=$3 for update',[completionId,p.accountId,p.characterId])).rows;
  if(previous.length===1)return {replayed:true,...previous[0].outcome};
  if(previous.length)return fail('duplicate_decision');
  const outcome:Outcome={decision:decideEliteDiscoveryReview(s,serverKey,nowMs)};
  const stored=await sql.query<{outcome:Outcome}>('insert into eq2_save_qa.scouting_elite_decisions(completion_id,account_id,character_id,outcome) values($1,$2,$3,$4::jsonb) returning outcome',[completionId,p.accountId,p.characterId,JSON.stringify(outcome)]);
  if(stored.rows.length!==1)return fail('decision_write');
  return {replayed:false,...stored.rows[0].outcome};
 });
}
