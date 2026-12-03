/**
 * Hidden starter-material settlement pilot. No public import, route or DB
 * adapter. The live EQ2_ stack rejection remains unchanged.
 *
 * Only a service-owned transaction may read completed sources. The pilot
 * defines exact identities and atomic debit/credit semantics; it does not
 * register live items or authorize a caller to invent a completion.
 */
export const EQ2_STARTER_MATERIAL_RELEASED=false as const;
export const EQ2_STARTER_MATERIAL_POLICY='eq2-starter-material-v1' as const;
export const STARTER_PELT='EQ2_MOSS_RAT_PELT' as const;
export const STARTER_LEATHER='EQ2_STARTER_SOFT_LEATHER' as const;
export type StarterMaterialId=typeof STARTER_PELT|typeof STARTER_LEATHER;
export const STARTER_MATERIALS=Object.freeze([
 Object.freeze({id:STARTER_PELT,name:'Moss Rat Pelt',tier:1,kind:'stackable_material',source:'MOSS_RAT'}),
 Object.freeze({id:STARTER_LEATHER,name:'Starter Soft Leather',tier:1,kind:'stackable_material',source:'TAILOR_STARTER_SOFT_LEATHER'}),
] as const);
// Initial QA rate/processing timing, not approved live balance.
export const STARTER_LEATHER_PROCESS=Object.freeze({
 id:'TAILOR_STARTER_SOFT_LEATHER',profession:'tailoring',professionLevel:1,
 input:STARTER_PELT,inputQuantity:2,output:STARTER_LEATHER,outputQuantity:1,
 seconds:20,
} as const);
export type StarterSourceKind='combat_reward'|'processing_claim';
export interface StarterPrincipal {readonly accountId:string;readonly characterId:string}
export interface StarterSourceLocator {readonly kind:StarterSourceKind;readonly id:string}
type SourceBase=StarterPrincipal&{readonly id:string;readonly completedAtMs:number;readonly completed:true};
export type StarterCompletedSource=
 |(SourceBase&{readonly kind:'combat_reward';readonly monsterId:string;readonly victory:boolean})
 |(SourceBase&{readonly kind:'processing_claim';readonly processId:string;
   readonly startedAtMs:number;readonly professionLevelAtStart:number;readonly batches:number});
export interface StarterMaterialReceipt extends StarterPrincipal {
 readonly policy:typeof EQ2_STARTER_MATERIAL_POLICY;
 readonly sourceKey:string;
 readonly completedAtMs:number;
 readonly debit:Readonly<{id:StarterMaterialId;quantity:number}>|null;
 readonly credit:Readonly<{id:StarterMaterialId;quantity:number}>;
}
export interface StarterMaterialTransaction {
 /** Account lock plus source row lock; identity must come from persisted data. */
 characterAccountId(characterId:string):Promise<string|null>;
 /** Service-owned activation time; pre-activation sources cannot grant. */
 activatedAtMs(accountId:string):Promise<number|null>;
 completedSource(locator:StarterSourceLocator):Promise<StarterCompletedSource|null>;
 /** Globally unique source key, not account-scoped. */
 findReceipt(sourceKey:string):Promise<StarterMaterialReceipt|null>;
 insertReceiptOnce(receipt:StarterMaterialReceipt):Promise<boolean>;
 /** Locked, character-owned material balance; exact registered identities only.
  * Must atomically reject underflow/overflow and apply both changes; no separate RPC.
  */
 applyMaterialDelta(characterId:string,debit:StarterMaterialReceipt['debit'],credit:StarterMaterialReceipt['credit']):Promise<void>;
}
export interface StarterMaterialStore {
 /** All operations in one real rollback-capable DB transaction.
  * This pilot provides no production store; an audited adapter is required.
  */
 transaction<T>(fn:(tx:StarterMaterialTransaction)=>Promise<T>):Promise<T>;
}
const fail=(reason:string):never=>{throw Error('eq2_starter_'+reason);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(s)&&!['__proto__','constructor','prototype'].includes(s);
const int=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
export function isStarterMaterialId(value:unknown):value is StarterMaterialId{
 return value===STARTER_PELT||value===STARTER_LEATHER;
}
function equivalent(a:StarterMaterialReceipt,b:StarterMaterialReceipt){
 if(a.policy!==b.policy||a.sourceKey!==b.sourceKey||a.accountId!==b.accountId||
  a.characterId!==b.characterId||a.completedAtMs!==b.completedAtMs||
  a.debit?.id!==b.debit?.id||a.debit?.quantity!==b.debit?.quantity||
  a.credit?.id!==b.credit?.id||a.credit?.quantity!==b.credit?.quantity)fail('receipt_collision');
}
export async function settleStarterMaterialPilot(store:StarterMaterialStore,principal:StarterPrincipal,locator:StarterSourceLocator){
 if(!id(principal?.accountId)||!id(principal?.characterId)||!id(locator?.id)||
  !['combat_reward','processing_claim'].includes(locator.kind))fail('invalid_scope');
 return store.transaction(async tx=>{
  if(await tx.characterAccountId(principal.characterId)!==principal.accountId)fail('foreign_character');
  const activation=await tx.activatedAtMs(principal.accountId);
  if(!int(activation))return fail('not_activated');
  const source=await tx.completedSource(locator);
  if(!source||source.kind!==locator.kind||source.id!==locator.id||source.completed!==true||
   source.accountId!==principal.accountId||source.characterId!==principal.characterId||
   !int(source.completedAtMs)||source.completedAtMs<=activation)return fail('unverified_source');
  let debit:StarterMaterialReceipt['debit']=null,credit:StarterMaterialReceipt['credit'];
  if(source.kind==='combat_reward'){
   if(source.monsterId!=='MOSS_RAT'||source.victory!==true)fail('ineligible_combat');
   credit={id:STARTER_PELT,quantity:1};
  }else{
   if(source.processId!==STARTER_LEATHER_PROCESS.id||!int(source.startedAtMs)||
    source.startedAtMs<=activation||!int(source.professionLevelAtStart)||
    source.professionLevelAtStart<STARTER_LEATHER_PROCESS.professionLevel||
    !int(source.batches)||source.batches<1||source.batches>100||
    source.completedAtMs-source.startedAtMs<STARTER_LEATHER_PROCESS.seconds*1000*source.batches)
    fail('ineligible_processing');
   debit={id:STARTER_PELT,quantity:source.batches*STARTER_LEATHER_PROCESS.inputQuantity};
   credit={id:STARTER_LEATHER,quantity:source.batches*STARTER_LEATHER_PROCESS.outputQuantity};
  }
  const receipt:StarterMaterialReceipt={policy:EQ2_STARTER_MATERIAL_POLICY,
   sourceKey:'eq2-starter:'+source.kind+':'+source.id,
   accountId:principal.accountId,characterId:principal.characterId,
   completedAtMs:source.completedAtMs,debit,credit};
  const existing=await tx.findReceipt(receipt.sourceKey);
  if(existing){equivalent(existing,receipt);return {status:'replayed' as const,receipt:existing};}
  if(!await tx.insertReceiptOnce(receipt)){
   const winner=await tx.findReceipt(receipt.sourceKey);
   if(!winner)return fail('receipt_race_unresolved');
   equivalent(winner,receipt);return {status:'replayed' as const,receipt:winner};
  }
  await tx.applyMaterialDelta(principal.characterId,debit,credit);
  return {status:'applied' as const,receipt};
 });
}
/** Never mount the pilot as a production entry point before release approval. */
export function assertStarterMaterialRelease(){
 if(!EQ2_STARTER_MATERIAL_RELEASED)fail('not_released');
}
