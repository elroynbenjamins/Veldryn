// Verify exact T1–T5 training-entry policies against checked-out source data.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const build='../.equipment-v2-foundation-build/backend/src/server/';
const {CORE_PROFESSION_ENTRY,CORE_GATHER_TOOL_ENTRY_LEVELS,CORE_PROFESSION_ENTRY_RELEASED,requireCoreTrainingEntry,reviewCoreProfessionEntry}=require(build+'progression/v2/core-profession-entry-review.js');
const {professionTotalXpForLevelV2}=require(build+'progression/v2/character-progression.js');
const {TRAINING_RECIPES,T4_SMITHING_TRAINING_RECIPE}=require(build+'equipment/equipment-crafting-v2-training-catalogue.js');
const {TRAINING_GATHER_SOURCES}=require(build+'equipment/equipment-crafting-v2-training-gathering.js');
const root=join(__dirname,'../..'),read=p=>readFileSync(join(root,p),'utf8');
const gathering=JSON.parse(read('docs/2-0/gathering-v2-resource-families-review-v1.json'));
const training=JSON.parse(read('docs/2-0/tailoring-training-parity-review-v1.json'));
const skills=read('apps/mobile/src/content/skills.ts');
(async()=>{
 const {TOOL_CANDIDATES}=await import('../../tools/gathering-v2-modifier-review.mjs');
 assert.equal(CORE_PROFESSION_ENTRY_RELEASED,false);
 const rows=[];
 for(const [skill,entries] of Object.entries(CORE_PROFESSION_ENTRY)){
  assert.equal(entries.length,5);
  for(const [i,row] of entries.entries()){
   const tier=i+1;
   assert(row,'Every core training tier needs an exact entry');
   if(['mining','woodcutting','fishing','herbalism'].includes(skill)){
    const nodes=gathering.resources.filter(r=>r.skill===skill&&r.tier===tier&&r.source.kind==='targeted_node');
    const floor=r=>(r.source.authoredLocation??r.source.locationCandidate).unlockLevel;
    const node=nodes.find(r=>r.source.candidateNodeId===row.targetId);
    assert(node);assert.equal(row.level,floor(node));assert.equal(row.level,Math.min(...nodes.map(floor)));
    assert.equal(TOOL_CANDIDATES.find(t=>t.skill===skill&&t.tier===tier).level,CORE_GATHER_TOOL_ENTRY_LEVELS[i]);
   }else if(skill==='tailoring'){
    assert.equal(training.tiers[i].recipeId,row.targetId);assert.equal(training.tiers[i].professionLevel,row.level);
    assert.equal(TRAINING_RECIPES[i].level,row.level);
    assert.equal(TRAINING_GATHER_SOURCES.find(s=>s.itemId===TRAINING_RECIPES[i].input).level,row.level);
   }else if(tier===4){
    assert.equal(row.targetId,training.t4Smithing.id);assert.equal(row.level,training.t4Smithing.level);
    const {releaseEnabled,profession,baseGold,gold,...recipe}=T4_SMITHING_TRAINING_RECIPE;
    assert.deepEqual(recipe,{id:training.t4Smithing.id,outputId:training.t4Smithing.outputId,level:training.t4Smithing.level,inputs:training.t4Smithing.inputs,outputQuantity:training.t4Smithing.outputQuantity,xp:training.t4Smithing.xp,seconds:training.t4Smithing.seconds,repeatableTraining:true});
    assert.equal(profession,'smithing');assert.equal(baseGold,training.t4Smithing.gold);assert.equal(gold,240);assert.equal(releaseEnabled,false);
    assert.equal(row.level,CORE_PROFESSION_ENTRY.tailoring[i].level);
   }else{
    const line=skills.split('\n').find(l=>l.includes("id:'"+row.targetId+"'")&&l.includes("skillId:'smithing'"));
    assert(line);assert(line.includes('repeatableTraining:true'));
    assert.equal(Number(line.match(/level:(\d+)/)[1]),row.level);
    assert.equal(row.level,CORE_PROFESSION_ENTRY.tailoring[i].level,'Existing training pair unlock parity');
   }
   const xp=professionTotalXpForLevelV2(row.level);
   const v=reviewCoreProfessionEntry(skill,tier,xp);
   assert.equal(v.hasTrainingLevel,true);assert.equal(v.mayAuthorize,false);assert.equal(v.releaseEnabled,false);
   if(xp>0)assert.equal(reviewCoreProfessionEntry(skill,tier,xp-1).hasTrainingLevel,false);
   assert.equal(requireCoreTrainingEntry(skill,tier,row.targetId),row.level);
   assert.throws(()=>requireCoreTrainingEntry(skill,tier,'UNRELATED_TARGET'),/target_mismatch/);
   rows.push(v);
  }
 }
 for(const tier of [0,6,9,1.5])assert.throws(()=>reviewCoreProfessionEntry('tailoring',tier,0),/invalid_scope/);
 assert.throws(()=>reviewCoreProfessionEntry('constructor',1,0),/invalid_scope/);
 console.log(JSON.stringify({status:'REVIEW_ONLY_NOT_AUTHORIZED',rows,limits:['Entry milestones are exact candidate targets, not all-tier permissions.','Existing career/tool preservation audit and T6–T9 unchanged.','Safe routes and production registration are not implied.']},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
