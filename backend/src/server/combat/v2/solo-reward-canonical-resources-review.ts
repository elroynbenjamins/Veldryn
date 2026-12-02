/** Private, nonpaying reward resource projection. No SQL, no routes.
 * The supplied allowlist and stack limits must come from an approved server
 * catalogue. Never infer a V2 skill XP destination from a legacy skill ID.
 */
type Json=Record<string,unknown>;
export type CanonicalResourceReviewPolicyV2={
 readonly essenceResourceId:string;
 readonly materials:Readonly<Record<string,{readonly maxStack:number}>>;
};
const fail=(s:string):never=>{throw Error('combat_v2_resource_review_'+s);};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(v);
const object=(v:unknown):Json=>{
 if(v===null||typeof v!=='object'||Array.isArray(v))return fail('invalid_object');
 return v as Json;
};
const count=(v:unknown):number=>{
 if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return fail('invalid_count');
 return v;
};
const add=(a:number,b:number):number=>{
 if(a>Number.MAX_SAFE_INTEGER-b)return fail('overflow');
 return a+b;
};
export function projectCanonicalSoloResourceReviewV2(input:{
 readonly state:unknown;readonly characterId:string;
 readonly grant:{readonly kind:string;readonly resourceId:string;readonly amount:number};
 readonly policy:CanonicalResourceReviewPolicyV2;
}){
 const state=object(input.state),character=object(state.character),g=input.grant;
 if(!id(input.characterId)||character.id!==input.characterId||!g||!id(g.resourceId)||count(g.amount)===0)fail('scope');
 const next=structuredClone(state);
 if(g.kind==='companion_essence'){
  if(!id(input.policy?.essenceResourceId)||g.resourceId!==input.policy.essenceResourceId)fail('unapproved_essence');
  const account=object(next.account);
  // Canonical companion runtime treats an absent field as zero. Explicit
  // malformed or null values fail; do not overwrite corrupted balances.
  const before=Object.hasOwn(account,'companionEssence')?count(account.companionEssence):0;
  const after=add(before,g.amount);
  next.account={...account,companionEssence:after};
  return {state:next,before,after,releaseEnabled:false as const,canCommit:false as const};
 }
 if(g.kind==='material'){
  if(!input.policy?.materials||!Object.hasOwn(input.policy.materials,g.resourceId))fail('unapproved_material');
  const limit=count(input.policy.materials[g.resourceId]?.maxStack);
  if(limit===0||g.amount>limit)fail('stack_limit');
  const inv=object(next.inventory),cap=count(inv.capacity);
  if(!Array.isArray(inv.stacks)||!Array.isArray(inv.gear)||cap===0||inv.stacks.length+inv.gear.length>cap)return fail('inventory_shape');
  const stacks=inv.stacks.map(object);
  let before=0;
  for(const s of stacks){
   if(!id(s.itemId)||count(s.quantity)===0)fail('invalid_stack');
   if(s.itemId===g.resourceId){
    if(Object.hasOwn(s,'instanceId')||count(s.quantity)>limit)fail('material_copy_conflict');
    before=add(before,count(s.quantity));
   }
  }
  let remaining=g.amount;
  for(const s of stacks){
   if(s.itemId!==g.resourceId||remaining===0)continue;
   const move=Math.min(limit-count(s.quantity),remaining);
   s.quantity=count(s.quantity)+move;remaining-=move;
  }
  if(remaining>0){
   // Conservative base capacity: never use unknown entitlement/overflow rules.
   if(stacks.length+inv.gear.length>=cap)fail('inventory_full');
   stacks.push({itemId:g.resourceId,quantity:remaining});
  }
  next.inventory={...inv,stacks};
  return {state:next,before,after:add(before,g.amount),releaseEnabled:false as const,canCommit:false as const};
 }
 // No skill XP write until class/overall/profession policy is explicit.
 return fail('unsupported_reward_kind');
}
