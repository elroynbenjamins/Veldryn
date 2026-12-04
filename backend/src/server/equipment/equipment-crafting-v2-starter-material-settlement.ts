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
// Add the first Sunscar chains to the same hidden transaction contract.
export const EQ2_SUNSCAR_MATERIAL_POLICY='eq2-sunscar-material-v1' as const;
export const DUNE_FIBRE='EQ2_DUNE_FIBRE' as const;
export const DUNE_CLOTH='EQ2_DUNE_CLOTH' as const;
export const SUNSCAR_HIDE='EQ2_SUNSCAR_HIDE' as const;
export const SUNSCAR_LEATHER='EQ2_SUNSCAR_LEATHER' as const;
export const SUNSCAR_MATERIALS=Object.freeze([
 Object.freeze({id:DUNE_FIBRE,name:'Dune Fibre',tier:3,kind:'stackable_material',source:'EQ2_DUNE_FIBRE_PATCH'}),
 Object.freeze({id:DUNE_CLOTH,name:'Dune Cloth',tier:3,kind:'stackable_material',source:'TAILOR_DUNE_CLOTH'}),
 Object.freeze({id:SUNSCAR_HIDE,name:'Sunscar Hide',tier:3,kind:'stackable_material',source:'SUNMON_001'}),
 Object.freeze({id:SUNSCAR_LEATHER,name:'Sunscar Leather',tier:3,kind:'stackable_material',source:'TAILOR_SUNSCAR_LEATHER'}),
] as const);
export type PilotMaterialId=StarterMaterialId|typeof SUNSCAR_MATERIALS[number]['id'];
export const DUNE_FIBRE_GATHER=Object.freeze({
 id:'EQ2_DUNE_FIBRE_PATCH',profession:'herbalism',professionLevel:26,zoneId:'SUNSCAR',areaId:'ZONE_006',seconds:85,
} as const);
export const DUNE_CLOTH_PROCESS=Object.freeze({
 id:'TAILOR_DUNE_CLOTH',profession:'tailoring',professionLevel:26,input:DUNE_FIBRE,inputQuantity:4,output:DUNE_CLOTH,outputQuantity:1,seconds:42,
} as const);
export const SUNSCAR_LEATHER_PROCESS=Object.freeze({
 id:'TAILOR_SUNSCAR_LEATHER',profession:'tailoring',professionLevel:26,input:SUNSCAR_HIDE,inputQuantity:3,output:SUNSCAR_LEATHER,outputQuantity:1,seconds:42,
} as const);
const processes=[STARTER_LEATHER_PROCESS,DUNE_CLOTH_PROCESS,SUNSCAR_LEATHER_PROCESS] as const;
export type StarterSourceKind='combat_reward'|'processing_claim'|'gathering_claim';
export interface StarterPrincipal {readonly accountId:string;readonly characterId:string}
export interface StarterSourceLocator {readonly kind:StarterSourceKind;readonly id:string}
type SourceBase=StarterPrincipal&{readonly id:string;readonly completedAtMs:number;readonly completed:true};
export type StarterCompletedSource=
 |(SourceBase&{readonly kind:'combat_reward';readonly monsterId:string;readonly victory:boolean})
 |(SourceBase&{readonly kind:'gathering_claim';readonly nodeId:string;
   readonly profession:string;readonly professionLevelAtStart:number;readonly startedAtMs:number;
   readonly zoneId:string;readonly areaId:string;readonly safeAccessVerified:boolean;readonly completedActions:number})
 |(SourceBase&{readonly kind:'processing_claim';readonly processId:string;
   readonly startedAtMs:number;readonly professionLevelAtStart:number;readonly batches:number});
export interface StarterMaterialReceipt extends StarterPrincipal {
 readonly policy:typeof EQ2_STARTER_MATERIAL_POLICY|typeof EQ2_SUNSCAR_MATERIAL_POLICY;
 readonly sourceKey:string;
 readonly completedAtMs:number;
 readonly debit:Readonly<{id:PilotMaterialId;quantity:number}>|null;
 readonly credit:Readonly<{id:PilotMaterialId;quantity:number}>;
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
export function isPilotMaterialId(value:unknown):value is PilotMaterialId{
 return isStarterMaterialId(value)||SUNSCAR_MATERIALS.some(row=>row.id===value);
}
function equivalent(a:StarterMaterialReceipt,b:StarterMaterialReceipt){
 if(a.policy!==b.policy||a.sourceKey!==b.sourceKey||a.accountId!==b.accountId||
  a.characterId!==b.characterId||a.completedAtMs!==b.completedAtMs||
  a.debit?.id!==b.debit?.id||a.debit?.quantity!==b.debit?.quantity||
  a.credit?.id!==b.credit?.id||a.credit?.quantity!==b.credit?.quantity)fail('receipt_collision');
}
export async function settleStarterMaterialPilot(store:StarterMaterialStore,principal:StarterPrincipal,locator:StarterSourceLocator){
 if(!id(principal?.accountId)||!id(principal?.characterId)||!id(locator?.id)||
  !['combat_reward','processing_claim','gathering_claim'].includes(locator.kind))fail('invalid_scope');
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
   if(source.victory!==true)fail('ineligible_combat');
   if(source.monsterId==='MOSS_RAT')credit={id:STARTER_PELT,quantity:1};
   else if(source.monsterId==='SUNMON_001')credit={id:SUNSCAR_HIDE,quantity:1};
   else return fail('ineligible_combat');
  }else if(source.kind==='gathering_claim'){
   const gather=DUNE_FIBRE_GATHER;
   if(source.nodeId!==gather.id||source.profession!==gather.profession||
    source.zoneId!==gather.zoneId||source.areaId!==gather.areaId||source.safeAccessVerified!==true||
    !int(source.professionLevelAtStart)||source.professionLevelAtStart<gather.professionLevel||
    !int(source.startedAtMs)||source.startedAtMs<=activation||
    !int(source.completedActions)||source.completedActions<1||source.completedActions>100||
    source.completedAtMs-source.startedAtMs<gather.seconds*1000*source.completedActions)
    return fail('ineligible_gathering');
   // Fixed one per action for QA only. No caller-supplied output count.
   credit={id:DUNE_FIBRE,quantity:source.completedActions};
  }else{
   const process=processes.find(p=>p.id===source.processId);
   if(!process||!int(source.startedAtMs)||
    source.startedAtMs<=activation||!int(source.professionLevelAtStart)||
    source.professionLevelAtStart<process.professionLevel||
    !int(source.batches)||source.batches<1||source.batches>100||
    source.completedAtMs-source.startedAtMs<process.seconds*1000*source.batches)
    return fail('ineligible_processing');
   debit={id:process.input,quantity:source.batches*process.inputQuantity};
   credit={id:process.output,quantity:source.batches*process.outputQuantity};
  }
  const receipt:StarterMaterialReceipt={policy:isStarterMaterialId(credit.id)?EQ2_STARTER_MATERIAL_POLICY:EQ2_SUNSCAR_MATERIAL_POLICY,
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
