// Candidate-only exact-copy custody handoff for the existing twenty EQ2 tool
// templates. No legacy ID conversion, mint, live import, authorization or
// production reward. Input is a detached storage fixture, NOT client JSON.
import {createHash} from 'node:crypto';
import {TOOL_CANDIDATES,reviewModifiers} from './gathering-v2-modifier-review.mjs';
import {makeReviewSnapshot} from './gathering-v2-settlement-review.mjs';
const definitions=new Map(TOOL_CANDIDATES.map(t=>[t.id,t]));
const skills=['mining','woodcutting','fishing','herbalism'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const safe=x=>Number.isSafeInteger(x)&&x>=0;
const deny=reason=>({reason,releaseEnabled:false,mayGrant:false,mayEquip:false,mayCommit:false,mayCraft:false});
function canonical(v){
 if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
 if(Array.isArray(v))return '['+Array.from(v,canonical).join(',')+']';
 if(v&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null))
  return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 throw Error('invalid_fixture_value');
}
export const candidateCustodyDigest=v=>createHash('sha256').update(canonical(v)).digest('hex');
export function reviewCandidateToolCustody(input,verify,qaEnabled=false){
 if(qaEnabled!==true||process.env.NODE_ENV==='production')return deny('disabled');
 if(!input||!id(input.accountId)||!id(input.characterId)||!safe(input.revision)||
 !skills.includes(input.skill)||!safe(input.level)||input.level<1||input.level>100||
 !Array.isArray(input.ownedCharacterIds)||!input.ownedCharacterIds.every(id)||
 new Set(input.ownedCharacterIds).size!==input.ownedCharacterIds.length||
 !input.ownedCharacterIds.includes(input.characterId)||!Array.isArray(input.copies)||input.copies.length>2000||
 !Array.isArray(input.receipts)||input.receipts.length>2000||typeof verify!=='function')return deny('invalid_scope');
 const sourceDigest=candidateCustodyDigest(input),owned=new Set(input.ownedCharacterIds);
 const receipts=new Map(),usedReceipts=new Set(),copyIds=new Set(),slotKeys=new Set(),active=[];
 for(const r of input.receipts){
  if(!r||!id(r.receiptId)||!id(r.copyId)||r.accountId!==input.accountId||!owned.has(r.crafterId)||
   !definitions.has(r.definitionId)||!safe(r.sourceRevision)||r.sourceRevision>input.revision||
   r.committed!==true||receipts.has(r.receiptId))return deny('invalid_receipt');
  receipts.set(r.receiptId,r);
 }
 for(const copy of input.copies){
  const t=definitions.get(copy?.definitionId);
  if(!t||!id(copy.copyId)||copyIds.has(copy.copyId)||!id(copy.receiptId)||usedReceipts.has(copy.receiptId)||
   !['active','reserve','inventory','bank','overflow'].includes(copy.place))return deny('invalid_copy');
  const r=receipts.get(copy.receiptId);
  if(!r||r.copyId!==copy.copyId||r.definitionId!==copy.definitionId||
   candidateCustodyDigest(r.roll)!==candidateCustodyDigest(copy.roll))return deny('receipt_mismatch');
  if(copy.place==='bank'?copy.holderId!==null:!owned.has(copy.holderId))return deny('invalid_holder');
  if(copy.roll!==null){
   const {kind,value}=copy.roll;
   if(!Object.hasOwn(t.ranges,kind)||!Number.isSafeInteger(value)||value<t.ranges[kind][0]||value>t.ranges[kind][1])return deny('invalid_roll');
  }
  copyIds.add(copy.copyId);usedReceipts.add(copy.receiptId);
  if(copy.place==='active'||copy.place==='reserve'){
   const key=JSON.stringify([copy.holderId,t.skill,t.tier,copy.place]);
   if(slotKeys.has(key))return deny('duplicate_slot');
   slotKeys.add(key);
  }
  if(copy.place==='active'&&copy.holderId===input.characterId&&t.skill===input.skill){
   if(r.crafterId!==input.characterId)return deny('cross_character_roll_pending');
   active.push({definitionId:t.id,copyId:copy.copyId,slot:'active',roll:structuredClone(copy.roll)});
  }
 }
 if(usedReceipts.size!==receipts.size)return deny('unlocated_copy');
 active.sort((a,b)=>definitions.get(a.definitionId).tier-definitions.get(b.definitionId).tier);
 const modifiers=reviewModifiers({skill:input.skill,level:input.level,activeTools:active});
 if(!modifiers.bonusesBps)return deny(modifiers.reason);
 if(verify(input.accountId,input.revision,sourceDigest)!==true||candidateCustodyDigest(input)!==sourceDigest)return deny('unverified_custody');
 return {...deny('review_only'),sourceDigest,activeTools:structuredClone(active),modifiers};
}
export function makeOwnedCandidateGatheringSnapshot(input,scope,verify,secret,qaEnabled=false){
 const custody=reviewCandidateToolCustody(input,verify,qaEnabled);
 if(!custody.activeTools)return custody;
 if(!scope||scope.accountId!==input.accountId||scope.characterId!==input.characterId||
  scope.revision!==input.revision||scope.skillId!==input.skill||scope.professionLevel!==input.level||
  scope.activeTools!==undefined)return deny('scope_mismatch');
 const result=makeReviewSnapshot({...structuredClone(scope),activeTools:custody.activeTools},secret);
 return {...result,sourceDigest:custody.sourceDigest,mayEquip:false,mayCraft:false,sourceVerified:false};
}
