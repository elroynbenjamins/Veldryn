/** Disposable signed source snapshot reader, not a production storage
 * migration. Caller must hold the existing account/save/copy locks. A
 * server-controlled HMAC key is distinct from the item entropy key. */
import {createHmac,timingSafeEqual} from 'node:crypto';
import type {CharacterStatSourcePortQA} from './equipment-crafting-v2-core-stat-projection-save-sql';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {CHOICE_POLICY_VERSION,type ChoicePlayerSource} from '../combat/v2/choice-progression-engine-authority';
import type {SimplifiedCoreGemSourceQA} from '../combat/v2/simplified-core-gem-sources';
import type {SimplifiedCompanionSourceQA} from '../companions/simplified-character-assist-review';
import {SIMPLIFIED_GEM_POLICY_V2} from './gems/gem-catalog-v2-review';
type Scope=Parameters<CharacterStatSourcePortQA['read']>[1];
type Snapshot={version:'eq2-character-stat-source-qa-v1';scope:Scope;choice:ChoicePlayerSource|null;gems:Omit<SimplifiedCoreGemSourceQA,'verifyPersisted'>|null;companion:SimplifiedCompanionSourceQA|null};
type Row={payload_text:string;signature:string};
const fail=(s:string):never=>{throw Error('eq2_stat_source_qa_'+s);};
const same=(a:unknown,b:unknown)=>enemyV2SnapshotDigest(a)===enemyV2SnapshotDigest(b);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exactKeys=(v:unknown,keys:readonly string[])=>Boolean(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(','));
export function createSignedCharacterStatSourcePortQA(key:string):CharacterStatSourcePortQA{
 if(process.env.NODE_ENV==='production'||typeof key!=='string'||key.length<32)return fail('disabled_scope');
 return {async read(sql,scope){
  if(process.env.NODE_ENV==='production'||!scope.accountId.startsWith('QA_')||!scope.characterId.startsWith('QA_')||
   !Number.isSafeInteger(scope.saveRevision)||scope.saveRevision<1||scope.wornIds.length>10||new Set(scope.wornIds).size!==scope.wornIds.length)return fail('scope');
  const found=(await sql.query<Row>('select payload_text,signature from eq2_save_qa.character_stat_source_snapshots where account_id=$1 and character_id=$2 for update',[scope.accountId,scope.characterId])).rows;
  if(found.length===0)return {saveRevision:scope.saveRevision};
  if(found.length!==1)return fail('duplicate_snapshot');
  const row=found[0];
  if(typeof row.payload_text!=='string'||Buffer.byteLength(row.payload_text,'utf8')>524288||!hex(row.signature))return fail('invalid_snapshot');
  const expected=createHmac('sha256',key).update('eq2-character-stat-source-qa-v1\0').update(row.payload_text).digest('hex');
  if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(row.signature,'hex')))return fail('signature');
  const saved=JSON.parse(row.payload_text) as Snapshot;
  if(!exactKeys(saved,['version','scope','choice','gems','companion'])||saved.version!=='eq2-character-stat-source-qa-v1'||!same(saved.scope,scope))return fail('stale_or_foreign_scope');
  const valid=(source:{accountId:string;characterId:string;revision:number})=>source.accountId===scope.accountId&&source.characterId===scope.characterId&&Number.isSafeInteger(source.revision)&&source.revision>0;
  const choice=saved.choice,gems=saved.gems,companion=saved.companion;
  if(choice!==null&&(!exactKeys(choice,['accountId','characterId','actorId','classId','level','revision','policyVersion','selectedNodeIds'])||!valid(choice)||choice.classId!==scope.classId||choice.level!==scope.level||choice.actorId!==scope.actorId||choice.policyVersion!==CHOICE_POLICY_VERSION))return fail('choice_identity');
  if(gems!==null&&(!exactKeys(gems,['policy','accountId','characterId','revision','sidecar'])||!valid(gems)||gems.policy!==SIMPLIFIED_GEM_POLICY_V2))return fail('gem_identity');
  if(companion!==null&&(!exactKeys(companion,['accountId','characterId','revision','equippedCompanionId','ownedCompanionIds','busyCompanionIds','progress'])||!valid(companion)||companion.equippedCompanionId!==scope.equippedCompanionId))return fail('companion_identity');
  // The trusted callback compares the actual compiled input, not a
  // caller-provided digest-shaped string. Capture the signed source
  // snapshot digest to detect later source mutation.
  const choicePin=choice?enemyV2SnapshotDigest(choice):null,gemPin=gems?enemyV2SnapshotDigest(gems):null,companionPin=companion?enemyV2SnapshotDigest(companion):null;
  return {saveRevision:scope.saveRevision,
   choice:choice?{source:choice,verify:(digest,actor)=>enemyV2SnapshotDigest(choice)===choicePin&&actor.id===scope.actorId&&digest===enemyV2SnapshotDigest({actor,principal:scope,source:choice})}:null,
   gems:gems?{...gems,verifyPersisted:(digest,revision,copies)=>enemyV2SnapshotDigest(gems)===gemPin&&revision===gems.revision&&same(copies.map(c=>c.candidateId).sort(),[...scope.wornIds].sort())&&copies.every(c=>c.accountId===scope.accountId&&c.characterId===scope.characterId)&&digest===enemyV2SnapshotDigest({...gems,copies:[...copies].sort((a,b)=>a.candidateId.localeCompare(b.candidateId))})}:null,
   companion:companion?{source:companion,verify:(digest,owner,caps)=>enemyV2SnapshotDigest(companion)===companionPin&&owner.id===scope.actorId&&digest===enemyV2SnapshotDigest({owner,principal:scope,source:companion,caps})}:null};
 }};
}
