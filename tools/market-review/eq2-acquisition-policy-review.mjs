// Hidden, synthetic acquisition policy review; never mount in gameplay or use as authority.
// Approved V16 T1-T4 floors and rarity premiums; no T5+ or resource approvals.
import {readFileSync} from 'node:fs';
function previewAcquisition(snapshot,input) {
  const deny=(reason,requiredLevel=null,meetsRequirements=false)=>({reason,requiredLevel,meetsRequirements,marketAuthorized:false,canTradeNow:false});
  const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
  const validId=x=>typeof x==="string"&&x.length>0&&x.trim()===x;
  const validLevel=x=>Number.isSafeInteger(x)&&x>=1&&x<=100;
  const floors={1:6,2:18,3:30,4:52};
  const premiums={common:0,uncommon:0,rare:2,epic:4,legendary:6,mythic:8};
  if(!snapshot||snapshot.schema!=="market-source-review-v1"||snapshot.reviewOnly!==true||snapshot.marketAuthorized!==false||!Array.isArray(snapshot.equipment)||!Array.isArray(snapshot.materials))return deny("invalid_source_review");
  if(!input||input.fixture!=="synthetic-market-acquisition-v1"||!["purchase","delivery","bank","equip"].includes(input.action)||!validId(input.itemId))return deny("review_only");
  const {actor,recipient,copy,policy}=input;
  if(!actor||!recipient||actor.verified!==true||recipient.verified!==true||!validId(actor.account)||!validId(actor.activeCharacter)||!validId(recipient.character)||recipient.account!==actor.account||!validLevel(recipient.level)||!validId(recipient.classId))return deny("unverified_recipient");
  if(input.action==="purchase"&&recipient.character!==actor.activeCharacter)return deny("active_character_required");
  const rows=snapshot.equipment.filter(row=>row?.itemId===input.itemId);
  const materials=snapshot.materials.filter(row=>row?.itemId===input.itemId);
  if(rows.length+materials.length!==1)return deny("unknown_or_ambiguous_identity");
  if(materials.length===1)return deny("resource_policy_unapproved");
  const row=rows[0];
  if(row.mayTrade!==false||!Number.isSafeInteger(row.tier))return deny("invalid_source_review");
  if(row.sourceGroup==="t5_bellwake_4")return deny("source_conflict");
  if(!own(floors,row.tier))return deny("tier_not_approved");
  if(!copy||copy.generation!=="equipment-2.0"||copy.itemId!==row.itemId||!validId(copy.instanceId)||!validId(copy.originalReceipt)||!own(premiums,copy.rarity)||typeof copy.rarity!=="string")return deny("invalid_exact_copy");
  // These are synthetic inputs from a future canonical resolver, NOT proof
  // that the item exists, was minted, or may trade.
  if(!policy||policy.itemId!==row.itemId||policy.tier!==row.tier||!validLevel(policy.exactRequiredLevel)||!Array.isArray(policy.allowedClasses)||policy.allowedClasses.length===0||!policy.allowedClasses.every(validId)||new Set(policy.allowedClasses).size!==policy.allowedClasses.length)return deny("unverified_item_policy");
  const requiredLevel=Math.max(floors[row.tier],policy.exactRequiredLevel)+premiums[copy.rarity];
  if(requiredLevel>100)return deny("unattainable_requirement",requiredLevel);
  if(!policy.allowedClasses.includes(recipient.classId))return deny("class_required",requiredLevel);
  if(recipient.level<requiredLevel)return deny("level_required",requiredLevel);
  return deny("requirements_met_review_only",requiredLevel,true);
}
function runTests(snapshot){
  let count=0;
  const check=(v,name)=>{if(!v)throw Error(name);count++};
  const floors={1:6,2:18,3:30,4:52};
  const premiums={common:0,uncommon:0,rare:2,epic:4,legendary:6,mythic:8};
  const base=(row,rarity="common",level=100)=>({fixture:"synthetic-market-acquisition-v1",action:"purchase",itemId:row.itemId,actor:{verified:true,account:"buyer",activeCharacter:"main"},recipient:{verified:true,account:"buyer",character:"main",level,classId:"TEST_CLASS"},copy:{generation:"equipment-2.0",itemId:row.itemId,instanceId:"copy",originalReceipt:"receipt",rarity},policy:{itemId:row.itemId,tier:row.tier,exactRequiredLevel:1,allowedClasses:["TEST_CLASS"]}});
  const go=input=>{const out=previewAcquisition(snapshot,input);check(out.marketAuthorized===false&&out.canTradeNow===false,"authorization fence");return out};
  for(const row of snapshot.equipment){
    if(row.tier>4){check(["tier_not_approved","source_conflict"].includes(go(base(row)).reason),"unapproved later tier "+row.itemId);continue}
    for(const [rarity,premium] of Object.entries(premiums)){
      const required=floors[row.tier]+premium;
      const under=go(base(row,rarity,required-1));
      const ready=go(base(row,rarity,required));
      check(under.reason==="level_required"&&under.requiredLevel===required&&!under.meetsRequirements,"below "+row.itemId+" "+rarity);
      check(ready.reason==="requirements_met_review_only"&&ready.requiredLevel===required&&ready.meetsRequirements,"at "+row.itemId+" "+rarity);
    }
  }
  for(const row of snapshot.materials)check(go(base(row)).reason==="resource_policy_unapproved","resource "+row.itemId);
  const row=snapshot.equipment.find(x=>x.tier===4);
  const good=base(row,"mythic",60);
  const checkReason=(obj,reason)=>check(go(obj).reason===reason,reason);
  checkReason({...good,action:"buy"},"review_only");
  checkReason({...good,fixture:"runtime"},"review_only");
  checkReason({...good,itemId:"EQ2_FAKE"},"unknown_or_ambiguous_identity");
  checkReason({...good,copy:{...good.copy,generation:"v33"}},"invalid_exact_copy");
  checkReason({...good,copy:{...good.copy,itemId:"EQ2_FAKE"}},"invalid_exact_copy");
  checkReason({...good,copy:{...good.copy,rarity:"constructor"}},"invalid_exact_copy");
  checkReason({...good,copy:{...good.copy,originalReceipt:""}},"invalid_exact_copy");
  checkReason({...good,policy:{...good.policy,tier:1}},"unverified_item_policy");
  checkReason({...good,policy:{...good.policy,allowedClasses:[]}},"unverified_item_policy");
  checkReason({...good,recipient:{...good.recipient,account:"other"}},"unverified_recipient");
  checkReason({...good,recipient:{...good.recipient,verified:false}},"unverified_recipient");
  checkReason({...good,recipient:{...good.recipient,level:60.5}},"unverified_recipient");
  checkReason({...good,recipient:{...good.recipient,classId:"OTHER_CLASS"}},"class_required");
  checkReason({...good,recipient:{...good.recipient,character:"alt"}},"active_character_required");
  checkReason({...good,policy:{...good.policy,exactRequiredLevel:95}},"unattainable_requirement");
  check(go({...good,policy:{...good.policy,exactRequiredLevel:55}}).requiredLevel===63,"exact item floor");
  for(const action of ["delivery","bank","equip"]){
    checkReason({...good,action,recipient:{...good.recipient,character:"alt",level:5}},"level_required");
    checkReason({...good,action,recipient:{...good.recipient,character:"alt",level:60}},"requirements_met_review_only");
  }
  const duplicate={...snapshot,equipment:[...snapshot.equipment,row]};
  check(previewAcquisition(duplicate,good).reason==="unknown_or_ambiguous_identity","duplicate item");
  check(previewAcquisition({...snapshot,marketAuthorized:true},good).reason==="invalid_source_review","tampered review");
  return count;
}
const snapshot=JSON.parse(readFileSync(new URL('./source-crosswalk-v1.json',import.meta.url),'utf8'));
console.log('Market EQ2 acquisition review checks passed: '+runTests(snapshot));
