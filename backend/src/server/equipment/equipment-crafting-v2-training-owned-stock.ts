/** Review-only bridge from persisted 1.x save + relational wallet proof to
 * the hidden processing catalogue. Not a route, migration or inventory writer.
 * The service must obtain both inputs under the same account lock/snapshot.
 * Never pass a client-submitted save, balance, recipe terms or tool roll.
 */
import {gatheringToolDef} from '../../../../apps/mobile/src/content/gathering-tools';
import {processingRecipe,type ProcessingProfession} from './equipment-crafting-v2-training-catalogue';
import {professionLevelFromXpV2} from '../progression/v2/character-progression';

export const TRAINING_OWNED_STOCK_RELEASED=false as const;
type Row={account_id:unknown;character_id:unknown;revision:unknown;state:unknown};
type Proof={accountId:string;characterId:string;revision:number;walletGold:number;professionXp:Readonly<Partial<Record<ProcessingProfession,number>>>};
type Stack={itemId:string;quantity:number;instanceId?:string};
type Debit=Readonly<{itemId:string;inventory:number;bank:number}>;
const fail=(s:string):never=>{throw Error('eq2_owned_stock_'+s);};
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:fail('invalid_save');
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const identifier=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=256;
function stacks(raw:unknown):Stack[]{
 const store=obj(raw);
 if(!Array.isArray(store.stacks))return fail('invalid_stacks');
 return store.stacks.map(raw=>{
  const r=obj(raw);
  if(!identifier(r.itemId)||!integer(r.quantity)||r.quantity<1||
    (r.instanceId!==undefined&&(!identifier(r.instanceId)||r.quantity!==1)))return fail('invalid_stack');
  return {itemId:r.itemId,quantity:r.quantity,...(r.instanceId!==undefined?{instanceId:r.instanceId as string}:{})};
 });
}
function total(rows:readonly Stack[],itemId:string){
 let n=0;
 for(const r of rows)if(r.itemId===itemId&&r.instanceId===undefined){
  n+=r.quantity;if(!integer(n))fail('balance_overflow');
 }
 return n;
}
function scope(row:Row,proof:Proof){
 if(!row||!proof||!identifier(row.account_id)||!identifier(row.character_id)||
   !integer(row.revision)||row.account_id!==proof.accountId||row.character_id!==proof.characterId||
   row.revision!==proof.revision)return fail('scope');
 const state=obj(row.state),character=obj(state.character);
 if(character.id!==proof.characterId)return fail('scope');
 if(!integer(character.gold)||!integer(proof.walletGold)||character.gold!==proof.walletGold)return fail('wallet_drift');
 return {state,character};
}
/** Calculate exact source deductions. No duplicate balance or grant is created.
 * Existing processing uses Inventory then Bank; Bank Gold and overflow are
 * excluded. Exact physical copies are never stackable training ingredients.
 * A fresh revision and full ownership/legacy activity checks are required
 * before a future transaction can apply this plan.
 */
export function planOwnedTrainingReservation(row:Row,proof:Proof,recipeId:string,batches:number){
 const {state}=scope(row,proof);
 if(state.activity!==null)return fail('legacy_activity_not_drained');
 const recipe=processingRecipe(recipeId);
 if(!recipe)return fail('unknown_recipe');
 if(!integer(batches)||batches<1||batches>3375||recipe.seconds*batches>108000)return fail('duration');
 const xp=proof.professionXp[recipe.profession];
 if(!integer(xp)||professionLevelFromXpV2(xp)<recipe.level)return fail('profession_level');
 const gold=recipe.gold*batches;
 if(!integer(gold)||gold>proof.walletGold)return fail('insufficient_gold');
 const inv=stacks(state.inventory),bank=stacks(state.bank);
 const debits:Debit[]=[];
 for(const input of recipe.inputs){
  const required=input.quantity*batches;
  const fromInventory=Math.min(total(inv,input.id),required),fromBank=required-fromInventory;
  if(total(bank,input.id)<fromBank)return fail('insufficient_material');
  debits.push(Object.freeze({itemId:input.id,inventory:fromInventory,bank:fromBank}));
 }
 return Object.freeze({accountId:proof.accountId,characterId:proof.characterId,expectedRevision:proof.revision,
  recipeId:recipe.id,batches,gold,profession:recipe.profession,debits:Object.freeze(debits),authorizesWrite:false as const});
}
/** Exact equipped copy evidence. Never reclassify legacy rolls into candidate
 * EQ2 tool ranges: the source rarity, quality, receipt and basis points must
 * survive until the conversion/preservation policy is explicitly approved.
 */
export function inspectOwnedTrainingTools(row:Row,proof:Proof){
 const {state,character}=scope(row,proof);
 const account=obj(state.account);
 const all=account.craftedGatheringToolInstances??[];
 if(!Array.isArray(all))return fail('invalid_tool_ledger');
 const byId=new Map<string,Record<string,unknown>>();
 for(const raw of all){
  const copy=obj(raw);
  if(!identifier(copy.id)||byId.has(copy.id))return fail('duplicate_tool_copy');
  byId.set(copy.id,copy);
 }
 const definitions={...obj(character.equippedToolIdsByTier??{})};
 // The caller's persisted legacy pointer is only a fallback when a tier map is absent.
 const old=obj(character.equippedToolIds??{});
 for(const [skill,itemId] of Object.entries(old)){
  if(definitions[skill]!==undefined)continue;
  const def=gatheringToolDef(typeof itemId==='string'?itemId:undefined);
  if(!def||def.skillId!==skill)return fail('legacy_tool_mapping_required');
  definitions[skill]={[def.tier]:def.id};
 }
 const pointers=obj(character.equippedToolInstanceIdsByTier??{});
 const seen=new Set<string>(),stored=new Set<string>();
 const record=(raw:unknown)=>{for(const r of stacks(raw))if(r.instanceId)stored.add(r.instanceId);};
 record(state.inventory);record(state.bank);record(state.overflow);
 if(character.equipmentPouch!==undefined)record(character.equipmentPouch);
 const reservePointers=(c:Record<string,unknown>)=>{
  for(const tiers of Object.values(obj(c.savedToolInstanceIdsByTier??{})))for(const id of Object.values(obj(tiers)))if(identifier(id))stored.add(id);
 };
 reservePointers(character);
 const parked=state.otherCharacters??[];
 if(!Array.isArray(parked))return fail('invalid_roster');
 for(const raw of parked){
  const p=obj(raw),c=obj(p.character);
  record(p.inventory);record(p.overflow);
  if(c.equipmentPouch!==undefined)record(c.equipmentPouch);
  reservePointers(c);
  for(const tiers of Object.values(obj(c.equippedToolInstanceIdsByTier??{})))
   for(const id of Object.values(obj(tiers)))if(identifier(id))stored.add(id);
 }
 const result:Array<Readonly<{skill:string;tier:number;itemId:string;copyId:string|null;sourceRoll:Readonly<Record<string,unknown>>|null}>>=[];
 for(const [skill,raw] of Object.entries(definitions)){
  if(!['mining','woodcutting','fishing','herbalism'].includes(skill))return fail('invalid_tool_slot');
  const tierPointers=obj(pointers[skill]??{});
  for(const [key,itemId] of Object.entries(obj(raw))){
   const tier=Number(key),copyId=tierPointers[key];
   if(!Number.isInteger(tier)||tier<1||tier>4||String(tier)!==key||!identifier(itemId))return fail('invalid_tool_slot');
   const def=gatheringToolDef(itemId);
   if(!def||def.skillId!==skill||def.tier!==tier)return fail('invalid_tool_slot');
   if(copyId===undefined){result.push(Object.freeze({skill,tier,itemId,copyId:null,sourceRoll:null}));continue;}
   if(!identifier(copyId)||seen.has(copyId)||stored.has(copyId))return fail('tool_custody');
   const copy=byId.get(copyId);
   if(!copy||copy.itemId!==itemId||copy.ownerCharacterId!==proof.characterId)return fail('tool_custody');
   seen.add(copyId);
   // Detached raw evidence, not a converted or newly authorized roll.
   result.push(Object.freeze({skill,tier,itemId,copyId,sourceRoll:JSON.parse(JSON.stringify(copy)) as Record<string,unknown>}));
  }
 }
 const pointerIds=new Set<string>();
 for(const tiers of Object.values(pointers))for(const id of Object.values(obj(tiers))){
  if(!identifier(id)||!seen.has(id)||pointerIds.has(id))return fail('orphan_tool_pointer');
  pointerIds.add(id);
 }
 for(const [skill,itemId] of Object.entries(old)){
  if(!result.some(r=>r.skill===skill&&r.itemId===itemId))return fail('legacy_tool_mapping_required');
 }
 return Object.freeze({accountId:proof.accountId,characterId:proof.characterId,expectedRevision:proof.revision,
  tools:Object.freeze(result),conversionRequired:result.length>0,authorizesBonus:false as const});
}
