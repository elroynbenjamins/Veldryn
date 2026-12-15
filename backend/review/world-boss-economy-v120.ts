/** UNMOUNTED review adapter. Physical save mutations use the same
 * transaction as the camp or grant ledger, never a separate RPC. */
import {itemDef} from '../../apps/mobile/src/content/items';
import type {GameState,ItemStack,InventoryState} from '../../apps/mobile/src/core/types';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import type {WorldBossBundleDebitV113,WorldBossGrantDeliveryV120} from '../src/server/combat/v2/world-boss-store-pg-v110';
import {worldBossCampRecipeV120,WORLD_BOSS_CAMP_RECIPE_VERSION_V120} from '../src/server/combat/v2/world-boss-camp-recipes-v120';
import type {PointCampDebitV122,PointCampAccountReadV131} from '../src/server/combat/v2/world-boss-point-camp-v122';
import {PERSONAL_DONATION_PREMIUM_CAP_V121,WORLD_BOSS_CONTRIBUTION_VERSION_V121} from '../src/server/combat/v2/world-boss-contribution-policy-v121';
import type {PremiumCosmeticPortV124,PremiumCosmeticSetV124,PremiumCosmeticSlotV124} from '../src/server/combat/v2/world-boss-premium-shop-v124';
import {verifyGatheringEntitlementReadbackV125} from '../src/server/combat/v2/world-boss-gathering-loadouts-v125';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const whole=(v:unknown,min=0,max=Number.MAX_SAFE_INTEGER):number=>{
 const n=typeof v==='string'&&/^\d+$/.test(v)?Number(v):v;
 if(typeof n!=='number'||!Number.isSafeInteger(n)||n<min||n>max)return fail('invalid_balance');
 return n;
};
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const unmarked=(s:ItemStack)=>!Object.hasOwn(s,'instanceId');
function validateBag(bag:InventoryState){
 if(!bag||!Array.isArray(bag.stacks)||!Number.isSafeInteger(bag.capacity)||bag.capacity<0||
  bag.stacks.some(s=>!record(s)||typeof s.itemId!=='string'||!Number.isSafeInteger(s.quantity)||s.quantity<1||s.quantity>2147483647))
  return fail('invalid_inventory');
}
export async function lockedSave(sql:WorldBossSqlV110,accountId:string){
 // Caller already holds party-account advisory lock on this connection.
 const r=await sql.query<{character_id:string;revision:string;state:unknown}>(
  'select character_id::text,revision::text,state from public.online_game_states where account_id=$1::uuid for update',[accountId]);
 if(r.rows.length!==1)return fail('online_character_required');
 const row=r.rows[0],revision=whole(row.revision,1),raw=typeof row.state==='string'?JSON.parse(row.state):row.state;
 if(!record(raw)||!record(raw.character)||raw.character.id!==row.character_id||!record(raw.account)||
  (raw.account.longTermAccountScopeId!==undefined&&raw.account.longTermAccountScopeId!==accountId))return fail('invalid_game_state');
 const state=structuredClone(raw) as unknown as GameState;
 validateBag(state.inventory);validateBag(state.bank);
 const owned=await sql.query<{id:string;gold:string}>('select id::text,gold::text from public.characters where id=$1::uuid and account_id=$2::uuid for update',[row.character_id,accountId]);
 if(owned.rows.length!==1)return fail('character_not_owned');
 // The ordinary online commit uses character_wallets, not an inferred
 // balance from the save. Verify both relational projections under lock.
 const wallet=await sql.query<{gold:string}>('select gold::text from public.character_wallets where character_id=$1::uuid for update',[row.character_id]);
 if(wallet.rows.length!==1)return fail('gold_projection_missing');
 const characterGold=whole(wallet.rows[0].gold);
 if(whole(owned.rows[0].gold)!==characterGold)return fail('gold_projection_mismatch');
 return {state,revision,characterId:row.character_id,characterGold};
}
export async function writeSave(sql:WorldBossSqlV110,accountId:string,s:Awaited<ReturnType<typeof lockedSave>>){
 const r=await sql.query<{revision:string}>('update public.online_game_states set state=$2::jsonb,revision=revision+1,updated_at=now() where account_id=$1::uuid and character_id=$3::uuid and revision=$4 returning revision::text',
  [accountId,JSON.stringify(s.state),s.characterId,s.revision]);
 if(r.rows.length!==1||whole(r.rows[0].revision)!==s.revision+1)return fail('save_revision_changed');
 return s.revision+1;
}
function material(id:string){
 const d=itemDef(id);
 if(d.id!==id||!['material','food'].includes(d.type))return fail('unsupported_material');
 return d;
}
export function debitCampMaterialsV120(stacks:readonly ItemStack[],materials:readonly {itemId:string;quantity:number}[]):ItemStack[]{
 let next=stacks.map(s=>({...s}));
 for(const m of materials){
  material(m.itemId);
  let remaining=whole(m.quantity,1,1000000);
  next=next.flatMap(s=>{
   if(remaining===0||s.itemId!==m.itemId||!unmarked(s))return [s];
   const taken=Math.min(remaining,s.quantity);remaining-=taken;
   return s.quantity===taken?[]:[{...s,quantity:s.quantity-taken}];
  });
  if(remaining)return fail('insufficient_camp_materials');
 }
 return next;
}
export const debitWorldBossBundleV120:WorldBossBundleDebitV113=async({sql,accountId,bossId,track,recipeVersion})=>{
 if(recipeVersion!==WORLD_BOSS_CAMP_RECIPE_VERSION_V120)return fail('unknown_recipe_version');
 const recipe=worldBossCampRecipeV120(bossId,track),s=await lockedSave(sql,accountId);
 s.state.inventory.stacks=debitCampMaterialsV120(s.state.inventory.stacks,recipe.materials);
 const gameRevision=await writeSave(sql,accountId,s);
 return {recipeId:recipe.recipeId,version:recipe.version,track,characterId:s.characterId,gameRevision,paidMaterials:recipe.materials};
};
function creditMaterial(state:GameState,id:string,quantity:number){
 material(id);
 for(const bag of [state.inventory,state.bank]){
  const stack=bag.stacks.find(s=>s.itemId===id&&unmarked(s));
  if(stack){stack.quantity=whole(stack.quantity+quantity,1,2147483647);return;}
 }
 for(const bag of [state.inventory,state.bank])if(bag.stacks.length<bag.capacity){bag.stacks.push({itemId:id,quantity});return;}
 return fail('reward_storage_full');
}
/** Resource delivery, including chests whose separate gathering entitlement is already committed. Unsupported cosmetics remain pending. */
export const deliverWorldBossResourcesV120:WorldBossGrantDeliveryV120=async({sql,accountId,eventId,key,grant})=>{
 const s=await lockedSave(sql,accountId),state=s.state;
 let gold=0;
 const credit=(id:string,q:number)=>{
  const quantity=whole(q,1,1000000);
  if(id==='gold'){gold=whole(gold+quantity);return;}
  if(id==='companion_essence'){state.account.companionEssence=whole((state.account.companionEssence??0)+quantity,0,2147483647);return;}
  if(id==='bondstones'){state.account.bondstones=whole((state.account.bondstones??0)+quantity,0,2147483647);return;}
  creditMaterial(state,id==='gem_dust'?'GEM_DUST':id==='tempering_dust'?'TEMPERING_DUST':id,quantity);
 };
 if(grant.kind==='chest'){
  if(grant.loot.gear){
   // Gear ownership was committed with the original chest, not minted here.
   // Release guaranteed resources only after independently checking that exact copy.
   const row=(await sql.query<{doc:unknown;event_id:string;source_key:string;account_doc:unknown}>('select e.doc,e.event_id,e.source_key,a.doc as account_doc from world_boss_v110.gathering_entitlements e join world_boss_v110.accounts a on a.account_id=e.account_id and a.event_id=e.event_id where e.account_id=$1::uuid and e.event_id=$2 and e.instance_id=$3',[accountId,eventId,grant.loot.gear.instanceId])).rows[0];
   if(!row)return fail('gathering_entitlement_missing');
   const item=verifyGatheringEntitlementReadbackV125(row,accountId);
   if(key!=='chest:'+item.sourceKey||enemyV2SnapshotDigest(grant.loot.gear)!==enemyV2SnapshotDigest({...item.roll,instanceId:item.instanceId,name:item.name}))return fail('gathering_grant_mismatch');
  }
  if(!Array.isArray(grant.loot.resources)||new Set(grant.loot.resources.map(r=>r.itemId)).size!==grant.loot.resources.length)return fail('invalid_reward');
  for(const r of grant.loot.resources)credit(r.itemId,r.quantity);
 }else if(grant.kind==='shop'){
  const r=grant.grant;
  if(r.kind==='collectible')return fail('collectible_delivery_pending');
  if(r.kind==='item'&&r.itemId)credit(r.itemId,r.quantity);
  else if(r.kind==='companion_essence'||r.kind==='bondstones')credit(r.kind,r.quantity);
  else return fail('invalid_reward');
 }else return fail('invalid_reward');
 if(gold){
  const wallet=await sql.query<{gold:string}>('select gold::text from public.character_wallets where character_id=$1::uuid for update',[s.characterId]);
  if(wallet.rows.length!==1||!state.character||whole(wallet.rows[0].gold)!==s.characterGold||whole(state.character.gold)!==s.characterGold)return fail('gold_projection_mismatch');
  const next=whole(s.characterGold+gold);
  const a=await sql.query<{gold:string}>('update public.character_wallets set gold=$2,updated_at=now() where character_id=$1::uuid and gold=$3 returning gold::text',[s.characterId,next,s.characterGold]);
  const b=await sql.query<{gold:string}>('update public.characters set gold=$2 where id=$1::uuid and account_id=$4::uuid and gold=$3 returning gold::text',[s.characterId,next,s.characterGold,accountId]);
  if(a.rows.length!==1||b.rows.length!==1||whole(a.rows[0].gold)!==next||whole(b.rows[0].gold)!==next)return fail('gold_write_failed');
  state.character.gold=next;
 }
 return {characterId:s.characterId,gameRevision:await writeSave(sql,accountId,s)};
};

/** Review-only: use the existing account premium field, never the World Sigil wallet.
 * The private point store supplies its locked authoritative quote. Reconcile
 * the production premium-currency ownership/write contract before activation. */
export const debitWorldBossPointContributionV122:PointCampDebitV122=async({sql,accountId,quote})=>{
 if(quote.policy!==WORLD_BOSS_CONTRIBUTION_VERSION_V121)return fail('unknown_recipe_version');
 const s=await lockedSave(sql,accountId),amount=whole(quote.premiumAwards.reduce((n,a)=>n+a.premiumCurrency,0),0,PERSONAL_DONATION_PREMIUM_CAP_V121);
 s.state.inventory.stacks=debitCampMaterialsV120(s.state.inventory.stacks,[{itemId:quote.itemId,quantity:quote.acceptedQuantity}]);
 const premiumBefore=whole(s.state.account.premiumCurrencyBalance??0),premiumAfter=whole(premiumBefore+amount);
 s.state.account.premiumCurrencyBalance=premiumAfter;
 return {characterId:s.characterId,gameRevision:await writeSave(sql,accountId,s),premiumBefore,premiumAfter};
};

/** Review-only wardrobe grant. Default readiness is empty: no player may
 * spend on reserved art ids until actual server and mobile catalogues certify
 * every piece of the set. The caller cannot supply a price or grant list. */
const cosmeticFields={icon:'unlockedProfileIconIds',border:'unlockedProfileBorderIds',background:'unlockedProfileBackgroundIds',pet:'unlockedCosmeticPetIds'} as const satisfies Record<PremiumCosmeticSlotV124,keyof GameState['account']>;
const ownedCosmetics=(state:GameState)=>Object.values(cosmeticFields).flatMap(k=>state.account[k]??[]);
export function createWorldBossPremiumCosmeticPortV124(certifiedSetIds:readonly string[]=[]):PremiumCosmeticPortV124{
 const certified=new Set(certifiedSetIds);
 const ready=(set:PremiumCosmeticSetV124)=>certified.has(set.id);
 return {ready,
  async read(sql,accountId){const s=await lockedSave(sql,accountId);return {balance:whole(s.state.account.premiumCurrencyBalance??0),ownedIds:ownedCosmetics(s.state)};},
  async purchase(sql,accountId,set,requestId){
   if(!ready(set))return fail('cosmetic_set_not_ready');
   const s=await lockedSave(sql,accountId),a=s.state.account,balanceBefore=whole(a.premiumCurrencyBalance??0);
   const grantedIds:string[]=[];
   if(balanceBefore<set.price)return fail('insufficient_premium');
   for(const p of set.pieces){
    const field=cosmeticFields[p.slot],ids=a[field]??[];
    if(!ids.includes(p.id)){a[field]=[...ids,p.id];grantedIds.push(p.id);}
   }
   if(!grantedIds.length)return fail('cosmetic_set_owned');
   const balanceAfter=balanceBefore-set.price;a.premiumCurrencyBalance=balanceAfter;
   return {requestId,setId:set.id,premiumSpent:set.price,balanceBefore,balanceAfter,grantedIds,characterId:s.characterId,gameRevision:await writeSave(sql,accountId,s)};
  },
 };
}

/** Save-only review port. Deliberately refuses gold changes and requires the
 * caller to supply real timed-window and cross-mode fences. Production must
 * replace persist with the normal gameplay writer including side effects. */
export function createGatheringSaveReviewPortV126(config:Pick<import('./world-boss-gathering-settlement-v126').GatheringSettlementPortV126,'prepare'|'verifyActivityFence'>):import('./world-boss-gathering-settlement-v126').GatheringSettlementPortV126{
 return {...config,read:lockedSave,async persist(sql,accountId,source,state){
  const locked=await lockedSave(sql,accountId);
  if(locked.revision!==source.revision||locked.characterId!==source.characterId||state.character?.id!==source.characterId||
   enemyV2SnapshotDigest(locked.state)!==enemyV2SnapshotDigest(source.state))return fail('gathering_save_revision_changed');
  if(locked.state.character?.gold!==locked.characterGold||state.character.gold!==locked.characterGold)return fail('gathering_gold_projection_required');
  // These are server-injected windows, not persisted account state.
  const saved={...state};delete saved.winterHearthBonusWindows;delete saved.frostfallRedeemWindow;delete saved.guildSkillEffects;
  return writeSave(sql,accountId,{...locked,state:saved});
 }};
}

/** Review-only account screen source. Same active inventory and unmarked
 * material eligibility as the debit adapter; no bank/parked stacks. */
export const readWorldBossPointAccountV131:PointCampAccountReadV131=async({sql,accountId,itemIds})=>{
 const s=await lockedSave(sql,accountId),inventory:Record<string,number>={};
 for(const id of itemIds){
  try{material(id);}catch{inventory[id]=0;continue;}
  inventory[id]=whole(s.state.inventory.stacks.filter(x=>x.itemId===id&&unmarked(x)).reduce((sum,x)=>sum+x.quantity,0));
 }
 return {premiumBalance:whole(s.state.account.premiumCurrencyBalance??0),inventory};
};
