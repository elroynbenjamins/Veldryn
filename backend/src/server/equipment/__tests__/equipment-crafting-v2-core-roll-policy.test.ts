import assert from 'node:assert/strict';
import {CORE_AFFIXES,CORE_RARITY_BANDS,CORE_ROLL_RELEASED,coreQualityMultiplier,coreRarityAt,previewCoreRoll,coreRollCandidateConsistent,type CoreTier,type CoreRollIdentity} from '../equipment-crafting-v2-core-roll-policy';
import {V2_SERVER_AFFIX_RANGES,V2_SERVER_RARITY_BANDS,draftEquipmentV2Outcome} from '../equipment-crafting-v2-rolls';
assert.equal(CORE_ROLL_RELEASED,false);
assert.equal(CORE_RARITY_BANDS.reduce((s,b)=>s+b.buckets,0),1000000);
assert.equal(CORE_RARITY_BANDS.find(b=>b.rarity==='epic')?.buckets,6000);
assert.equal(CORE_RARITY_BANDS.find(b=>b.rarity==='mythic')?.buckets,1000);
assert.equal(V2_SERVER_RARITY_BANDS.find(b=>b.rarity==='epic')?.buckets,15000);
assert.equal(CORE_AFFIXES.length,10);
assert.equal(new Set(CORE_AFFIXES.map(a=>a.id)).size,10);
assert(CORE_AFFIXES.every(a=>!['tenacity_pp','resolute_pp','potency'].includes(a.id)));
// Generic Power is not a 2.0 roll. Preserve the explicitly named ability
// damage and healing/shielding channels, never reinterpret old receipts.
assert(CORE_AFFIXES.every(a=>!['power','power_pct','power_pp','hex_potency_pct','shield_strength_pct'].includes(a.id)));
assert(CORE_AFFIXES.some(a=>a.id==='ability_damage_pct'));
assert(CORE_AFFIXES.some(a=>a.id==='forge_healing_power_pct'));
for(let q=0;q<=100;q++)assert(Math.abs(coreQualityMultiplier(q)-(.75+q/200))<1e-12);
assert.throws(()=>coreQualityMultiplier(-1),/invalid_quality/);
assert.throws(()=>coreQualityMultiplier(101),/invalid_quality/);
const template=(tier:CoreTier):CoreRollIdentity=>({tier,pieceId:'EQ2_TEST_T'+tier,recipeId:'EQ2_TEST_T'+tier+'_FOUNDATION_REVIEW',templateDigest:'a'.repeat(64),recipeTermsDigest:'b'.repeat(64)});
let cursor=0,cases=0;
for(const band of CORE_RARITY_BANDS){
 assert.equal(coreRarityAt(cursor).rarity,band.rarity);
 assert.equal(coreRarityAt(cursor+band.buckets-1).rarity,band.rarity);
 for(const tier of [1,2,3,4,5] as const){
  for(const sample of [cursor,cursor+band.buckets-1]){
   for(const maxRoll of [false,true]){
    let n=0;
    const r=previewCoreRoll(template(tier),max=>n++===0?sample:maxRoll?max-1:0);
    assert.equal(r.rarity,band.rarity);assert.equal(r.quality,maxRoll?100:0);
    assert.equal(r.affixes.length,tier>=3?band.affixesHighTier:band.affixesLowTier);
    assert(coreRollCandidateConsistent(r,template(tier)));
    if(r.affixes.length)for(const retired of ['power','power_pct','power_pp','hex_potency_pct','shield_strength_pct']){
     const forged={...r,affixes:r.affixes.map((a,i)=>i===0?{...a,id:retired as typeof a.id}:a)};
     assert.equal(coreRollCandidateConsistent(forged,template(tier)),false);
    }
    assert.equal(coreRollCandidateConsistent({...r,templateDigest:'c'.repeat(64)},template(tier)),false);
    assert.equal(coreRollCandidateConsistent({...r,affixes:r.affixes.map(a=>({...a,percent:a.percent+100}))},template(tier)),false);
    assert.equal(coreRollCandidateConsistent({...r,affixes:r.affixes.map(a=>({...a,grade:-1}))},template(tier)),false);
    cases++;
   }
  }
 }
 cursor+=band.buckets;
}
for(const a of CORE_AFFIXES){
 assert.equal(a.ranges.length,5);
 for(let i=0;i<2;i++)assert(Math.abs(a.ranges[4][i]-Math.round(a.ranges[3][i]*120)/100)<1e-9);
}
assert.throws(()=>previewCoreRoll(template(5),max=>max),/invalid_draw/);
assert.throws(()=>previewCoreRoll({...template(5),tier:6 as CoreTier},()=>0),/invalid_identity/);
assert.throws(()=>previewCoreRoll({...template(5),recipeTermsDigest:'forged'},()=>0),/invalid_identity/);
// Legacy rarity/quality and Tenacity range remain unchanged; old roller still denies T5.
assert.deepEqual(V2_SERVER_AFFIX_RANGES.tenacity[3],[2,4]);
assert.throws(()=>draftEquipmentV2Outcome({pieceId:'EQ2_TEST_T5',recipeId:'EQ2_TEST_T5_FOUNDATION',tier:5 as never,role:'tank',slot:'helmet'},()=>0),/invalid_trusted_v2_recipe/);
console.log('PASS: '+cases+' T1–T5 rarity boundary/quality cases, universal nonduplicate affixes, T5 range step, exact digest binding, historical isolation');
