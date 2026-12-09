// Verify and generate the actual hidden launch bills from the checked-out
// canonical tool/component definitions; never write a live recipe table.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {
 FABRIC_UTILITY_CONSUMERS,FABRIC_UTILITY_RELEASED,FABRIC_UTILITY_POLICY,
 projectFabricUtilityRecipe,assertFabricUtilityReleased,
}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-fabric-utility.js');
const root=join(__dirname,'../..');
const read=p=>readFileSync(join(root,p),'utf8');
const tools=read('apps/mobile/src/content/gathering-tools.ts');
const guild=read('apps/mobile/src/content/guild-components.ts');
const guildServer=read('packages/guild-shop/src/catalogue.ts');
const guildClient=read('apps/mobile/src/content/guild-construction-blueprints.ts');
const training=JSON.parse(read('docs/2-0/tailoring-training-parity-review-v1.json'));
const levels=new Map(training.tiers.map(t=>[t.outputId,t]));
const number=(line,key)=>{
 const m=line.match(new RegExp('(?:^|[,{}])'+key+':(\\d+)'));
 assert(m,'Missing '+key+' in '+line);return Number(m[1]);
};
const inputs=line=>[...line.slice(line.indexOf('inputs:['),line.indexOf(']',line.indexOf('inputs:['))+1).matchAll(/itemId:'([^']+)',quantity:(\d+)/g)].map(m=>({itemId:m[1],quantity:+m[2]}));
const multipliers=Object.fromEntries([...tools.split('TOOL_CRAFT_COST_MULTIPLIER_BY_TIER:')[1].split('};')[0].matchAll(/(\d):(\d+)/g)].map(m=>[+m[1],+m[2]]));
assert.deepEqual(multipliers,{1:3,2:5,3:7,4:9,5:11});
assert.match(tools,/inputs:definition\.recipe\.inputs\.map\(input=>\(\{\.\.\.input,quantity:input\.quantity\*TOOL_CRAFT_COST_MULTIPLIER_BY_TIER\[definition\.tier\]\}\)\)/);
assert.equal(FABRIC_UTILITY_RELEASED,false);
assert.throws(assertFabricUtilityReleased,/not_released/);
const results=[],coverage=new Map();
for(const consumer of FABRIC_UTILITY_CONSUMERS){
 const isTool=consumer.kind==='tool';
 const line=(isTool?tools:guild).split('\n').find(l=>l.includes("id:'"+(isTool?consumer.outputId:consumer.recipeId)+"'"));
 assert(line,'Missing source recipe '+consumer.recipeId);
 const level=number(line,isTool?'unlockLevel':'level');
 const scale=isTool?multipliers[number(line,'tier')]:1;
 const baseInputs=inputs(line).map(x=>({...x,quantity:x.quantity*scale}));
 assert(baseInputs.length>=2);
 const original={id:consumer.recipeId,level:isTool?1:level,inputs:baseInputs,
  output:{itemId:consumer.outputId,quantity:1},
  sourceBaseXp:number(line,'xp'),sourceBaseSeconds:number(line,'seconds'),sourceBaseGold:number(line,'gold'),
  sourceBlueprint:isTool?line.match(/blueprint:blueprint\((.*?)\)/)?.[1]??null:null};
 if(!isTool){
  assert(line.includes("output:{itemId:'"+consumer.outputId+"',quantity:1}"));
  assert(line.includes('repeatableTraining:true'));
  // Existing construction outputs must be consumed by BOTH shared server
  // catalogue and client blueprints. Do not add a new project or alter quotas.
  const projects=[...guildServer.matchAll(new RegExp('materialKey:"'+consumer.outputId+'",amount:(\\d+)','g'))].map(m=>+m[1]);
  const mobile=[...guildClient.matchAll(new RegExp("itemId:'"+consumer.outputId+"',amount:(\\d+)",'g'))].map(m=>+m[1]);
  assert(projects.length>0);assert.deepEqual(projects.sort((a,b)=>a-b),mobile.sort((a,b)=>a-b));
 }
 const before=JSON.stringify(original),candidate=projectFabricUtilityRecipe(original,level);
 assert.equal(JSON.stringify(original),before,'Source mutated');
 const {inputs:_,...priorMeta}=original,{inputs:__,...nextMeta}=candidate;
 assert.deepEqual(nextMeta,priorMeta,'Output, identity, recipe metadata changed');
 const inputMap=new Map(candidate.inputs.map(i=>[i.itemId,i.quantity]));
 assert.equal(inputMap.size,candidate.inputs.length);
 for(const i of baseInputs)assert(inputMap.get(i.itemId)>0&&inputMap.get(i.itemId)<=i.quantity);
 const used=consumer.replacements.map(c=>{
  const t=levels.get(c.component);assert(t);assert.equal(c.minTailoringLevel,t.professionLevel);
  assert(t.professionLevel<=level);assert.equal(inputMap.get(c.component),c.units);
  const uses=coverage.get(c.component)??{tool:0,guild_construction:0};
  uses[consumer.kind]++;coverage.set(c.component,uses);
  return {...c,underlyingFibre:t.inputQuantity*c.units,processingSeconds:t.seconds*c.units,processingBaseGold:t.baseGold*c.units,processingXp:t.xp*c.units};
 });
 assert.throws(()=>projectFabricUtilityRecipe({...original,output:{itemId:'WRONG',quantity:1}},level),/source_drift/);
 assert.throws(()=>projectFabricUtilityRecipe(original,level+1),/source_drift/);
 assert.throws(()=>projectFabricUtilityRecipe(candidate,level),/ingredient_drift/);
 const changed=structuredClone(original);changed.inputs[0].quantity=0;
 assert.throws(()=>projectFabricUtilityRecipe(changed,level),/invalid_source_inputs/);
 results.push({recipeId:consumer.recipeId,kind:consumer.kind,purpose:consumer.purpose,effectiveAccessLevel:level,before:original,after:candidate,used,
  releaseEnabled:false,mayCraft:false,mayConsume:false,mayGrant:false});
}
assert.equal(new Set(results.map(r=>r.recipeId)).size,10);
assert.equal(results.filter(r=>r.kind==='tool').length,6);
assert.equal(results.filter(r=>r.kind==='guild_construction').length,4);
for(const t of training.tiers){
 const c=coverage.get(t.outputId);assert(c&&c.guild_construction>0,'Missing non-equipment use '+t.outputId);
}
const untouched={id:'CRAFT_COPPER_PICKAXE',level:1,inputs:[{itemId:'COPPER_INGOT',quantity:24}],output:{itemId:'COPPER_PICKAXE',quantity:1}};
assert.equal(projectFabricUtilityRecipe(untouched,3),untouched);
console.log(JSON.stringify({status:'REVIEW_ONLY_NOT_AUTHORIZED',policy:FABRIC_UTILITY_POLICY,recipes:results,coverage:Object.fromEntries(coverage),
 limits:['Candidate substitution quantities only; total acquisition effort, processing cost and optional guild use need balancing.','Tool and guild outputs, gates, XP, duration and Gold unchanged; processing adds its own cost.','Existing guild construction is finite, not proof of recurring stock demand. Weekly skilling may reward processing activity only after actual integration.','No live catalogue or project changes.']},null,2));
