import {projectSimplifiedGemInspectionQA} from '../simplified-gem-inspection-review';
import {SIMPLIFIED_STAT_GEMS_V2,SIMPLIFIED_GEM_POLICY_V2,EFFECT_GEMS_REVIEW_V2,simplifiedGemPresentationReviewV2} from '../../../equipment/gems/gem-catalog-v2-review';
import type {SimplifiedCoreGemSourceQA} from '../simplified-core-gem-sources';
import {reviewSimplifiedRatingInputsQA} from '../role-rating-candidate-review';
/** Test-only generated equipment compatibility. Do not mount in gameplay. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadDisabledCoreCatalogue,coreDigest} from '../../../equipment/equipment-crafting-v2-core-catalogue';
import {CORE_AFFIXES,CORE_RARITY_BANDS,previewCoreRoll,coreRollCandidateConsistent,coreQualityMultiplier,SIMPLIFIED_CORE_AFFIXES,previewSimplifiedCoreRoll,simplifiedCoreRollCandidateConsistent} from '../../../equipment/equipment-crafting-v2-core-roll-policy';
import {V2_SERVER_RARITY_BASE_MULTIPLIER} from '../../../equipment/equipment-crafting-v2-rolls';
import type {CombatantDefinition,CombatInput} from '../../types';
import {issueSimplifiedEffectGemAuthorityQA,authorizePrivateDamageGemReviewV2} from '../effect-gem-private-damage-authority';
import {EQUIPMENT_V2_TRAIT_ENGINE_POLICY,type VerifiedV2EquipmentEffectSource} from '../equipment-trait-engine-authority';
import {enemyV2SnapshotDigest} from '../enemy-engine-authority';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {compileVerifiedCoreCandidateAffixesQA,compileVerifiedSimplifiedCoreAffixesQA,simplifiedSpeedProjectionQA,validateTrustedAffixesV2,EQUIPMENT_AFFIXES_V2,type ServerAffixPolicyV2} from '../equipment-affixes';
import type {GearSlotV2} from '../build-contract';
const [stagePath,templatePath,joinPath,simplifiedTemplatePath]=process.argv.slice(2);
assert(stagePath&&templatePath&&joinPath);
const stageText=readFileSync(stagePath,'utf8'),templatesText=readFileSync(templatePath,'utf8');
const stage=JSON.parse(stageText),templates=JSON.parse(templatesText),join=JSON.parse(readFileSync(joinPath,'utf8'));
// Self-derived expected hashes are acceptable ONLY for this offline fixture.
const expected={recipeDigest:stage.candidateDigest,templateDigest:templates.templateCatalogueDigest};
const catalogue=loadDisabledCoreCatalogue(stageText,templatesText,expected);
assert.equal(catalogue.count,469);
assert.equal(join.recipeCandidateDigest,expected.recipeDigest);
assert.equal(join.templateCatalogueDigest,expected.templateDigest);
assert.equal(join.matchedSimulationPieces,64);
assert.throws(()=>loadDisabledCoreCatalogue(stageText,templatesText,{...expected,recipeDigest:'0'.repeat(64)}),/digest_mismatch/);
const bands=CORE_RARITY_BANDS.map((b,i)=>({...b,start:CORE_RARITY_BANDS.slice(0,i).reduce((s,x)=>s+x.buckets,0)}));
const round=(n:number)=>Math.round(n*100)/100;
const drawForQuality=(q:number)=>{for(let n=0;n<1000000;n+=100){if(Math.floor(Math.pow(n/1000000,1.25)*101)===q)return n;}throw Error('missing_quality_sample');};
const q75=drawForQuality(75);
const policy:ServerAffixPolicyV2={
 limits:Object.fromEntries(Object.keys(EQUIPMENT_AFFIXES_V2).map(id=>{const a=CORE_AFFIXES.find(a=>a.id===id);const bounds=a?.ranges[4]??[0,0];return [id,{min:bounds[0]/100,max:bounds[1]/100}];})) as ServerAffixPolicyV2['limits'],
 countsByTierRarity:{'T5:common':1,'T5:rare':1},maxFinalHaste:1,maxFinalCritChance:1,maxFinalCritMultiplier:10,
 maxAdvancedEffects:{accuracyPp:1,evasionPp:1,penetrationPp:1,wardPp:1,shieldStrengthPct:1,hexPotencyPct:1,abilityDamagePct:1,forgeHealingPowerPct:1,tenacityPp:0}
};
let compiledCases=0,innateBlockedCases=0,negativeCases=0;
type ItemJoin={id:string;recipeId:string;termsDigest:string;templateDigest:string};
const byPiece=new Map<string,{templateDigest:string}>(templates.templates.map((t:{template:{id:string};templateDigest:string})=>[t.template.id,t]));
const rare:ItemJoin[]=stage.recipes.filter((r:{terms:{blueprintId:string|null}})=>r.terms.blueprintId!==null).map((r:{terms:{pieceId:string;recipeId:string};termsDigest:string})=>({id:r.terms.pieceId,recipeId:r.terms.recipeId,termsDigest:r.termsDigest,templateDigest:byPiece.get(r.terms.pieceId)!.templateDigest}));
assert.equal(rare.length,20);
const scope:ItemJoin[]=[...join.joined,...rare];
assert.equal(new Set(scope.map(j=>j.id)).size,84);
const rows=scope.map(j=>{
 const c=catalogue.lookup(j.recipeId);assert(c);assert.equal(c.identity.pieceId,j.id);
 assert.equal(c.identity.recipeTermsDigest,j.termsDigest);assert.equal(c.identity.templateDigest,j.templateDigest);
 const slot=c.template.template.slot as GearSlotV2;
 const eligible=CORE_AFFIXES.filter(a=>EQUIPMENT_AFFIXES_V2[a.id].slots.includes(slot)).map(a=>a.id);
 const blocked=CORE_AFFIXES.filter(a=>!EQUIPMENT_AFFIXES_V2[a.id].slots.includes(slot)).map(a=>a.id);
 assert.equal(eligible.length+blocked.length,10);
 for(const a of CORE_AFFIXES)assert.equal(EQUIPMENT_AFFIXES_V2[a.id].unit,a.unit);
 const examples=[];
 for(const rarity of ['common','rare'] as const){
  const b=bands.find(b=>b.rarity===rarity)!;
  // Enumerate all ten possible first affixes, including ineligible slots.
  for(let index=0;index<CORE_AFFIXES.length;index++){
   let n=0;const r=previewCoreRoll(c.identity,max=>{const draw=[b.start,q75,index,5000][n++];assert(draw!==undefined&&draw<max);return draw;});
   assert(coreRollCandidateConsistent(r,c.identity));assert.equal(r.quality,75);assert.equal(r.affixes.length,1);
   assert.equal(r.affixes[0].id,CORE_AFFIXES[index].id);
   assert.equal(r.baseStatMultiplier,V2_SERVER_RARITY_BASE_MULTIPLIER[rarity]*coreQualityMultiplier(75));
   assert(!coreRollCandidateConsistent({...r,recipeTermsDigest:'f'.repeat(64)},c.identity));
   const base=c.template.baseStats;
   const scaled={attack:round(base.attack*r.baseStatMultiplier),defense:round(base.defense*r.baseStatMultiplier),hp:round(base.hp*r.baseStatMultiplier)};
   const classId=(c.template.template.classRestriction??Object.keys(CLASS_ROLES_V2).find(k=>CLASS_ROLES_V2[k as ClassIdV2]===c.template.template.role)) as ClassIdV2;
   assert(CLASS_ROLES_V2[classId]);
   const principal={accountId:'QA_ACCOUNT',characterId:'QA_CHAR_'+classId,classId,level:60};
   const actor:CombatantDefinition={id:'QA_PLAYER_'+classId,classId,name:'QA',team:'players',role:CLASS_ROLES_V2[classId],level:60,
    stats:{maxHp:1000+scaled.hp,attackPower:100+scaled.attack,defense:100+scaled.defense,healingPower:50,accuracy:450,evasion:200,critChance:.05,critMultiplier:1.5,haste:0},
    basicAttackMs:2400,basicAttackCoeff:1,abilities:[],tags:['combat-v2-gear-base-resolved'],combatV2:{version:2,resource:'fury',specializationId:'QA_SPEC'}};
   const receipt={accountId:principal.accountId,characterId:principal.characterId,candidateId:'QA_ITEM_'+j.id,equippedSlot:slot,roll:r,mayMint:false as const,mayEquip:false as const};
   const selected=[{candidateId:receipt.candidateId,slot}];
   const compile=(p=principal,stored=receipt)=>compileVerifiedCoreCandidateAffixesQA(actor,p,selected,id=>catalogue.lookup(id),id=>id===stored.candidateId?stored:undefined,policy);
   const innateBlocked=c.template.innate.some(i=>i.blockers.length>0);
   if(innateBlocked){assert.throws(()=>compile(),/core_candidate_qa_innate_blocked/);innateBlockedCases++;}
   else {
    const out=compile();assert(out.actor.tags?.includes('combat-v2-core-unified-output-v1'));assert.equal(out.sources.length,1+c.template.innate.length);assert.equal(out.sources[0].id,r.affixes[0].id);
    assert.deepEqual(out.fixedInnateSources.map(a=>({id:a.id,unit:a.unit,value:a.value})),c.template.innate.map(i=>({id:i.stat,unit:i.unit,value:Math.round(i.value/100*100000)/100000})));
    assert(Math.abs(out.sources[0].value-r.affixes[0].percent/100)<1e-8);
    assert.deepEqual(out,compile());compiledCases++;
    assert.throws(()=>compile({...principal,accountId:'QA_FOREIGN'}),/core_candidate_qa_custody/);
    assert.throws(()=>compile(principal,{...receipt,roll:{...r,templateDigest:'f'.repeat(64)}}),/core_candidate_qa_contract/);
    assert.throws(()=>compile(principal,{...receipt,characterId:'QA_SIBLING'}),/core_candidate_qa_custody/);
    negativeCases+=3;
    const generic={instanceId:receipt.candidateId,slot,tier:'T5',rarity:r.rarity,quality:r.quality,affixes:[{id:r.affixes[0].id,value:r.affixes[0].percent/100}]};
    if(blocked.includes(r.affixes[0].id)){assert.throws(()=>validateTrustedAffixesV2(generic,policy),/slot_ineligible/);negativeCases++;}
    else assert.equal(validateTrustedAffixesV2(generic,policy).length,1);
   }
   examples.push({rarity,affix:r.affixes[0],slotCompatible:eligible.includes(r.affixes[0].id),scaledBase:scaled,rollDigest:coreDigest(r),qaCompiled:!innateBlocked});
  }
 }
 return {id:j.id,slot,eligible,blocked,examples,mayEquip:false};
});
assert.equal(rows.length,84);
const examples=rows.flatMap((r:typeof rows[number])=>r.examples);
assert.equal(examples.length,1680);


// V2 simplified rolls are independent of historical V1 receipts and draw
// order. Exercise real ordinary generated templates, not invented item IDs.
assert.equal(SIMPLIFIED_CORE_AFFIXES.length,9);
assert.equal(new Set(SIMPLIFIED_CORE_AFFIXES.map(a=>a.id)).size,9);
assert.deepEqual(simplifiedSpeedProjectionQA(.10),{haste:.10,evasionPp:.025});
assert.deepEqual(simplifiedSpeedProjectionQA(.40),{haste:.40,evasionPp:.10});
assert.deepEqual(simplifiedSpeedProjectionQA(.50),{haste:.50,evasionPp:.125});
assert.deepEqual(simplifiedSpeedProjectionQA(.70),{haste:.68,evasionPp:.17});
assert.deepEqual(simplifiedSpeedProjectionQA(1),{haste:.875,evasionPp:.21875});
assert.throws(()=>simplifiedSpeedProjectionQA(-.1),/simplified_speed_out_of_range/);
const simplifiedText=readFileSync(simplifiedTemplatePath,'utf8');
const simplifiedCatalogue=loadDisabledCoreCatalogue(stageText,simplifiedText,{...expected,templateDigest:JSON.parse(simplifiedText).templateCatalogueDigest,rollVersion:'eq2-core-roll-candidate-v2'});
let simplifiedCases=0,simplifiedRareCases=0,simplifiedBlocked=0,simplifiedGemCases=0,effectSocketCases=0;
for(const j of scope){
 const c=simplifiedCatalogue.lookup(j.recipeId)!;
 assert.equal(c.rollVersion,'eq2-core-roll-candidate-v2');
 const old=catalogue.lookup(j.recipeId)!;
 assert.notEqual(c.identity.templateDigest,old.identity.templateDigest);
 assert.deepEqual(c.template.baseStats,old.template.baseStats);
 assert.equal(c.identity.recipeTermsDigest,old.identity.recipeTermsDigest);
 const slot=c.template.template.slot as GearSlotV2;
 const classId=(c.template.template.classRestriction??Object.keys(CLASS_ROLES_V2).find(k=>CLASS_ROLES_V2[k as ClassIdV2]===c.template.template.role)) as ClassIdV2;
 assert(CLASS_ROLES_V2[classId]);
 const principal={accountId:'QA_ACCOUNT',characterId:'QA_CHAR_'+classId,classId,level:60};
 for(const rarity of ['common','rare'] as const)for(let index=0;index<SIMPLIFIED_CORE_AFFIXES.length;index++){
  const b=bands.find(b=>b.rarity===rarity)!;
  let n=0;const r=previewSimplifiedCoreRoll(c.identity,max=>{const draw=[b.start,q75,index,5000][n++];assert(draw!==undefined&&draw<max);return draw;});
  assert(simplifiedCoreRollCandidateConsistent(r,c.identity));
  assert.equal(r.affixes.length,1);assert.equal(r.affixes[0].id,SIMPLIFIED_CORE_AFFIXES[index].id);
  assert(!simplifiedCoreRollCandidateConsistent({...r,templateDigest:'f'.repeat(64)},c.identity));
  const actor:CombatantDefinition={id:'QA_PLAYER_'+classId,classId,name:'QA',team:'players',role:CLASS_ROLES_V2[classId],level:60,
   stats:{maxHp:1000,attackPower:100,defense:100,healingPower:50,accuracy:450,evasion:200,critChance:.05,critMultiplier:1.5,haste:0},
   basicAttackMs:2400,basicAttackCoeff:1,abilities:[],tags:['combat-v2-gear-base-resolved'],combatV2:{version:2,resource:'fury',specializationId:'QA_SPEC'}};
  const receipt={accountId:principal.accountId,characterId:principal.characterId,candidateId:'QA_SIMPLE_'+j.id,equippedSlot:slot,roll:r,mayMint:false as const,mayEquip:false as const};
  const selected=[{candidateId:receipt.candidateId,slot}];
  const compile=(p=principal)=>compileVerifiedSimplifiedCoreAffixesQA(actor,p,selected,id=>simplifiedCatalogue.lookup(id),id=>id===receipt.candidateId?receipt:undefined,policy);
  if(c.template.innate.some(a=>a.blockers.length)){assert.throws(()=>compile(),/simplified_core_qa_innate_blocked/);simplifiedBlocked++;continue;}
  const out=compile(),value=r.affixes[0].percent/100,effects=out.actor.combatV2!.equipmentEffects!;
  assert.equal(out.simplifiedSources.length,1);assert.equal(out.simplifiedSources[0].id,r.affixes[0].id);
  assert(out.actor.tags?.includes('combat-v2-core-simplified-stats-v2'));
  assert.equal(effects.abilityDamagePct,effects.forgeHealingPowerPct);
  const fixed=(id:string)=>c.template.innate.filter(a=>a.stat===id).reduce((n,a)=>n+a.value/100,0);
  const expectedPower=fixed('ability_power_pct')+(r.affixes[0].id==='ability_power_pct'?value:0);
  const expectedSpeed=fixed('speed_pp')+(r.affixes[0].id==='speed_pp'?value:0);
  assert(Math.abs(effects.abilityDamagePct!-expectedPower)<1e-8);
  assert.deepEqual({haste:out.actor.stats.haste,evasionPp:effects.evasionPp},simplifiedSpeedProjectionQA(Math.round(expectedSpeed*100000)/100000));
  assert.equal(out.sources.length,1+c.template.innate.length);
  assert.deepEqual(out,compile());assert.throws(()=>compile({...principal,accountId:'QA_FOREIGN'}),/simplified_core_qa_custody/);
  if(!c.terms.blueprintRequired&&index===0&&rarity==='common'){
   const rules=[{thresholdId:'eq2_t5_whitefang:2',stat:'speed' as const,value:.03},{thresholdId:'eq2_t5_nightglass:2',stat:'abilityPower' as const,value:.03}];
   // Isolate typed arithmetic, not set membership authorization: the
   // saved set audit tests separately verify actual threshold crossings.
   const withSet=(bonuses:typeof rules)=>compileVerifiedSimplifiedCoreAffixesQA(actor,principal,selected,id=>simplifiedCatalogue.lookup(id),id=>id===receipt.candidateId?receipt:undefined,policy,bonuses);
   const boosted=withSet(rules);
   // Exact source fixture for the accepted V2 copy. Test all ten families
   // at both grade and roll endpoints. No live socket ledger is issued.
   const socket=(gemId:string,rollPercent:number):SimplifiedCoreGemSourceQA=>({
    policy:SIMPLIFIED_GEM_POLICY_V2,accountId:principal.accountId,characterId:principal.characterId,revision:1,
    sidecar:{slots:[{instanceId:receipt.candidateId,stat:{gemId,rollPercent}}],
     receipts:[{requestId:'QA_SOCKET',fingerprint:'gem:'+receipt.candidateId+':'+gemId,instanceId:receipt.candidateId,socket:'stat',gemId,source:'gem_pouch',rollPercent,burnedGemId:null,version:1}]},
    verifyPersisted:(digest,revision)=>/^[a-f0-9]{64}$/.test(digest)&&revision===1
   });
   const compileGem=(source:SimplifiedCoreGemSourceQA)=>compileVerifiedSimplifiedCoreAffixesQA(actor,principal,selected,id=>simplifiedCatalogue.lookup(id),id=>id===receipt.candidateId?receipt:undefined,policy,rules,source);
   const r5=(v:number)=>Math.round(v*100000)/100000;
   for(const gem of SIMPLIFIED_STAT_GEMS_V2)for(const grade of [1,5] as const)for(const rollPercent of [80,120]){
    const source=socket('gem:'+gem.familyId+':g'+grade,rollPercent),result=compileGem(source);
    const v=gem.values[grade]*rollPercent/100;
    assert.equal(result.simplifiedGemEvidence?.sources.length,1);
    assert.equal(result.simplifiedGemEvidence?.sources[0].stat,gem.stat);
    assert.equal(result.simplifiedGemEvidence?.sources[0].value,Math.round(v*1e9)/1e9);
    assert.deepEqual(result.simplifiedSources,boosted.simplifiedSources);
    const actual=result.actor.stats,prior=boosted.actor.stats,ae=result.actor.combatV2!.equipmentEffects!,be=boosted.actor.combatV2!.equipmentEffects!;
    if(gem.stat==='speed_pp'){
     const speed=simplifiedSpeedProjectionQA(r5(expectedSpeed+.03+v));
     assert.equal(actual.haste,speed.haste);assert.equal(ae.evasionPp,speed.evasionPp);
    }else if(gem.stat==='ability_power_pct'){
     assert.equal(ae.abilityDamagePct,r5(expectedPower+.03+v));assert.equal(ae.forgeHealingPowerPct,ae.abilityDamagePct);
    }else if(gem.stat==='attack_pct')assert.equal(actual.attackPower,r5(prior.attackPower+actor.stats.attackPower*v));
    else if(gem.stat==='defense_pct')assert.equal(actual.defense,r5(prior.defense+actor.stats.defense*v));
    else if(gem.stat==='max_hp_pct')assert.equal(actual.maxHp,r5(prior.maxHp+actor.stats.maxHp*v));
    else if(gem.stat==='crit_rate_pp')assert.equal(actual.critChance,r5(prior.critChance+v));
    else if(gem.stat==='crit_damage_pct')assert.equal(actual.critMultiplier,r5(prior.critMultiplier+actor.stats.critMultiplier*v));
    else if(gem.stat==='accuracy_pp')assert.equal(ae.accuracyPp,r5(be.accuracyPp+v));
    else if(gem.stat==='ward_pp')assert.equal(ae.wardPp,r5(be.wardPp+v));
    else if(gem.stat==='penetration_pp')assert.equal(ae.penetrationPp,r5(be.penetrationPp+v));
    assert.deepEqual(result,compileGem(source));
    simplifiedGemCases++;
   }
   const swift=socket('gem:stat_swift:g5',100);
   // One source-linked item is sufficient to check every effect family
   // alongside a permanent stat gem. This is the runtime authority
   // boundary, not a four-player combat balance test.
   if(effectSocketCases===0){
    const base=compileGem(swift);
    for(const gem of EFFECT_GEMS_REVIEW_V2){
     const gemId='gem:'+gem.familyId+':g5',rollPercent=120;
     const source:SimplifiedCoreGemSourceQA={...swift,revision:2,
      sidecar:{slots:[{...swift.sidecar.slots[0],effect:{gemId,rollPercent}}],
       receipts:[...swift.sidecar.receipts,{requestId:'QA_EFFECT_SOCKET',fingerprint:'gem:'+receipt.candidateId+':'+gemId,instanceId:receipt.candidateId,socket:'effect',gemId,source:'gem_pouch',rollPercent,burnedGemId:null,version:2}]},
      verifyPersisted:(_digest,revision)=>revision===2};
     assert.throws(()=>compileGem(source),/effect_gem_requires_runtime/);
     const projected=compileVerifiedSimplifiedCoreAffixesQA(actor,principal,selected,id=>simplifiedCatalogue.lookup(id),id=>id===receipt.candidateId?receipt:undefined,policy,rules,source,true);
     assert.deepEqual(projected.actor,base.actor,'effect gems must not alter permanent stat totals');
     const evidence=projected.simplifiedGemEvidence!;
     assert.equal(evidence.actorDigest,enemyV2SnapshotDigest(projected.actor));
     const inspection=projectSimplifiedGemInspectionQA(evidence,receipt.candidateId);
     assert.equal(inspection.revision,2);assert.equal(inspection.instanceId,receipt.candidateId);
     assert.equal(inspection.stat?.label,'Speed');assert.equal(inspection.stat?.value,.016);
     assert.equal(inspection.effect?.gemId,gemId);assert.equal(inspection.effect?.copies,1);
     assert.deepEqual(inspection.effect?.resonance.map(r=>r.copies),[2,3]);
     assert.throws(()=>projectSimplifiedGemInspectionQA(evidence,'QA_UNKNOWN'),/simplified_gem_inspection_scope/);
     assert.throws(()=>projectSimplifiedGemInspectionQA({...evidence,effects:undefined},receipt.candidateId),/simplified_gem_inspection_scope/);

     assert.equal(evidence.effects?.effectSources.length,1);
     assert.equal(evidence.effects?.effectResonanceReview.families[0].familyId,gem.familyId);
     assert.equal(evidence.effects?.effectResonanceReview.families[0].totalValue,Math.round(gem.values[5]*1.2*1e9)/1e9);
     const players=[projected.actor,...[1,2,3].map(i=>({...base.actor,id:'QA_PLAYER_EFFECT_'+i}))];
     const input:CombatInput={seed:'QA_SIMPLIFIED_EFFECT_'+gem.familyId,players,enemies:[{...actor,id:'QA_ENEMY',team:'enemies',role:'enemy',combatV2:undefined}]};
     const expectedDigest=enemyV2SnapshotDigest(input);
     const token=issueSimplifiedEffectGemAuthorityQA(input,projected.actor.id,evidence,(p,digest)=>p===evidence&&digest===expectedDigest);
     const gear=new Map<string,VerifiedV2EquipmentEffectSource>(players.map((p,i)=>[p.id,{source:'server-persisted-equipment-v2',policy:EQUIPMENT_V2_TRAIT_ENGINE_POLICY,revision:2,
      accountId:i===0?evidence.accountId:'QA_OTHER_ACCOUNT_'+i,characterId:i===0?evidence.characterId:'QA_OTHER_CHAR_'+i,actorId:p.id,
      ownedEquippedInstanceIds:i===0?evidence.equippedInstanceIds:[],equipmentReceiptDigest:i===0?evidence.digest:'a'.repeat(64),traits:[],basicAttackDamagePct:0,abilityDamagePct:0,reflectDamagePct:0}]));
     assert.ok(authorizePrivateDamageGemReviewV2(input,token,gear));
     assert.throws(()=>issueSimplifiedEffectGemAuthorityQA(input,projected.actor.id,{...evidence,actorDigest:'b'.repeat(64)},()=>true),/simplified_actor_binding/);
     assert.throws(()=>issueSimplifiedEffectGemAuthorityQA(input,projected.actor.id,evidence,()=>false),/not_verified/);
     assert.throws(()=>authorizePrivateDamageGemReviewV2({...input,seed:'QA_CHANGED'},token,gear),/token_mismatch/);
     const mismatched=new Map(gear);mismatched.set(projected.actor.id,{...gear.get(projected.actor.id)!,revision:3});
     assert.throws(()=>authorizePrivateDamageGemReviewV2(input,token,mismatched),/equipment_binding/);
     effectSocketCases++;
    }
   }
   assert.throws(()=>compileGem({...swift,accountId:'QA_FOREIGN'}),/simplified_core_gem_qa_scope/);
   assert.throws(()=>compileGem({...swift,verifyPersisted:()=>false}),/unverified_snapshot/);
   assert.throws(()=>compileGem(socket('gem:stat_swift:g5',125)),/invalid_v2_installed_gem/);
   assert.throws(()=>compileGem(socket('gem:stat_elusive:g5',100)),/retired_requires_migration/);
   assert.throws(()=>compileGem({...swift,sidecar:{...swift.sidecar,slots:[...swift.sidecar.slots,...swift.sidecar.slots]}}),/invalid_v2_gem_copy_sockets/);

   const cpInputs=reviewSimplifiedRatingInputsQA(boosted.actor);
   assert.equal(Object.keys(cpInputs.values).length,10);
   assert.equal(cpInputs.values.speed,simplifiedSpeedProjectionQA(expectedSpeed+.03).haste);
   assert.equal(cpInputs.values.abilityPower,boosted.actor.combatV2!.equipmentEffects!.abilityDamagePct);
   assert.equal(cpInputs.cp,null);assert.equal(cpInputs.canGateContent,false);
   const meta=boosted.actor.combatV2!;
   assert.throws(()=>reviewSimplifiedRatingInputsQA({...boosted.actor,combatV2:{...meta,equipmentEffects:{...meta.equipmentEffects!,forgeHealingPowerPct:.5}}}),/simplified_projection_mismatch/);

   assert.equal(boosted.actor.stats.haste,simplifiedSpeedProjectionQA(expectedSpeed+.03).haste);
   assert.equal(boosted.actor.combatV2!.equipmentEffects!.abilityDamagePct,Math.round((expectedPower+.03)*100000)/100000);
   assert.equal(boosted.actor.combatV2!.equipmentEffects!.forgeHealingPowerPct,boosted.actor.combatV2!.equipmentEffects!.abilityDamagePct);
   assert.throws(()=>withSet([...rules,rules[0]]),/simplified_core_qa_set_bonus/);
  }
  simplifiedCases++;if(c.terms.blueprintRequired)simplifiedRareCases++;
 }
}
assert.equal(simplifiedCases+simplifiedBlocked,84*2*9);
assert(simplifiedRareCases>0);
assert.equal(simplifiedGemCases,64*10*2*2);
assert.equal(effectSocketCases,20);
const gemPresentation=simplifiedGemPresentationReviewV2();
assert.equal(gemPresentation.statGems.length,10);
assert.equal(gemPresentation.effectGems.length,20);
assert.equal(new Set(gemPresentation.statGems.map(g=>g.label)).size,10);
assert.deepEqual(gemPresentation.retiredStatFamilies,['stat_elusive','stat_resolute']);
for(const g of gemPresentation.statGems)assert.deepEqual(g.values,SIMPLIFIED_STAT_GEMS_V2.find(d=>d.familyId===g.familyId)!.values);
for(const g of gemPresentation.effectGems){
 const source=EFFECT_GEMS_REVIEW_V2.find(d=>d.familyId===g.familyId)!;
 assert.deepEqual(g.values,source.values);
 assert.equal(g.durationMs,source.durationMs??null);
 assert.equal(g.triggerCooldownMs,source.triggerCooldownMs??null);
 assert.deepEqual(g.resonance.map(r=>r.copies),[2,3]);
 assert.ok(!/\b(Haste|Potency)\b/.test([g.description,...g.resonance.map(r=>r.text)].join(' ')));
}
assert.equal(gemPresentation.releaseEnabled,false);
assert.ok(gemPresentation.effectGems.find(g=>g.familyId==='effect_bulwark')!.limitations.length);

console.log(JSON.stringify({releaseEnabled:false,policy:'eq2-core-roll-candidate-v1',exactItems:rows.length,cases:examples.length,compiledCases,innateBlockedCases,negativeCases,slotCompatibleCases:examples.filter((e:typeof examples[number])=>e.slotCompatible).length,slotRejectedCases:examples.filter((e:typeof examples[number])=>!e.slotCompatible).length,
 currentFixtureDifferences:{commonAffixCount:{matrix:0,core:1},rareMultiplier:{matrix:1.05,core:V2_SERVER_RARITY_BASE_MULTIPLIER.rare},quality75Multiplier:coreQualityMultiplier(75)},
 simplified:{effectSocketCases,gemCases:simplifiedGemCases,cases:simplifiedCases,rareCases:simplifiedRareCases,blockedCases:simplifiedBlocked,affixes:SIMPLIFIED_CORE_AFFIXES.map(a=>a.id),releaseEnabled:false,scope:'source-linked T5 ordinary and blueprint templates; fixed innates only, no set activation'},rows,limits:'QA-only affix compiler with synthetic custody; no persisted assembly claim, actual equip authority, or full encounter. Only explicit slot/unit-compatible fixed innates compile; unresolved authored innate items fail closed. Generic slot policy unchanged.'},null,2));
