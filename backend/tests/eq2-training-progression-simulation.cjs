// Deterministic balance model, not a measured live playtest or grant path.
const assert=require('node:assert/strict');
const build='../.equipment-v2-foundation-build/backend/src/server/';
const {TRAINING_RECIPES}=require(build+'equipment/equipment-crafting-v2-training-catalogue.js');
const {TRAINING_GATHER_SOURCES}=require(build+'equipment/equipment-crafting-v2-training-gathering.js');
const {gatheringActionXp,trainingOverallXpPerBatch}=require(build+'equipment/equipment-crafting-v2-training-progression.js');
const {professionLevelFromXpV2,professionTotalXpForLevelV2,overallLevelFromXpV2,PROFESSION_TIER_FLOORS_V2}=require(build+'progression/v2/character-progression.js');
const {CORE_PROFESSION_ENTRY,reviewCoreProfessionEntry}=require(build+'progression/v2/core-profession-entry-review.js');
const floors=TRAINING_RECIPES.map(r=>r.level);
const round=n=>Math.round(n*100)/100;
function simulate(yieldPattern){
 let herbalism=0,tailoring=0,overall=0,seconds=0,gold=0,actions=0,batches=0;
 const milestones=[],stock=new Map(),outputs=new Map();
 for(let tier=0;tier<TRAINING_RECIPES.length;tier++){
  const recipe=TRAINING_RECIPES[tier],source=TRAINING_GATHER_SOURCES.find(s=>s.itemId===recipe.input);
  assert(source);assert.equal(source.level,recipe.level);assert.equal(recipe.level,CORE_PROFESSION_ENTRY.tailoring[tier].level);
  const target=professionTotalXpForLevelV2(recipe.level);
  assert(herbalism>=target&&tailoring>=target,'Both professions must reach the next tier naturally');
  milestones.push({tier:tier+1,sourceFloor:source.level,recipeFloor:recipe.level,historicalCareerFloor:PROFESSION_TIER_FLOORS_V2[tier],trainingEntryReady:reviewCoreProfessionEntry('tailoring',tier+1,tailoring).hasTrainingLevel,hours:round(seconds/3600),grossGold:gold,herbalismLevel:professionLevelFromXpV2(herbalism),tailoringLevel:professionLevelFromXpV2(tailoring),overallLevel:overallLevelFromXpV2(overall)});
  const next=professionTotalXpForLevelV2(TRAINING_RECIPES[tier+1]?.level??50);
  while(herbalism<next||tailoring<next){
   if(batches+actions>1000000)throw Error('progression stalled');
   if(tailoring<next&&(stock.get(source.itemId)??0)>=recipe.quantity){
    stock.set(source.itemId,stock.get(source.itemId)-recipe.quantity);
    outputs.set(recipe.output,(outputs.get(recipe.output)??0)+1);
    tailoring+=recipe.xp;overall+=trainingOverallXpPerBatch(recipe.seconds);seconds+=recipe.seconds;gold+=recipe.gold;batches++;
   }else{
    const earned=gatheringActionXp(source.skill,source.seconds,{speedBps:0,xpBps:0});
    stock.set(source.itemId,(stock.get(source.itemId)??0)+yieldPattern[actions%yieldPattern.length]);
    herbalism+=earned.professionXp;overall+=earned.overallXp;seconds+=source.seconds;actions++;
   }
  }
 }
 assert(professionLevelFromXpV2(herbalism)>=50&&professionLevelFromXpV2(tailoring)>=50);
 return {milestones,level50:{hours:round(seconds/3600),grossGold:gold,actions,batches,overallLevel:overallLevelFromXpV2(overall)},leftoverRaw:Object.fromEntries(stock),refinedOutputs:Object.fromEntries(outputs)};
}
const base=simulate([1,2]),low=simulate([1]),high=simulate([2]);
assert(low.level50.hours>=base.level50.hours&&base.level50.hours>=high.level50.hours);
assert.deepEqual(floors,[1,8,26,34,46]);
assert.deepEqual(CORE_PROFESSION_ENTRY.smithing.map(row=>row.level),floors);
console.log(JSON.stringify({status:'REVIEW_ONLY_NOT_AUTHORIZED',base,lowYield:low,highYield:high,limits:['No combat, market, travel, tool modifiers or guild bonuses. Gold is assumed available; costs are gross, not self-financing.','Alternating 1/2 is a deterministic mean-yield proxy, not the actual random stream.','Training entries now share the exact authored path; historical general tier licences and tool gates remain separate, not authorizations.','Model trains both professions to each next fibre gate before changing tiers; not an optimal player strategy.']},null,2));
