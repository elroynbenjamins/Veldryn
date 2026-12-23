import {ALCHEMY_RECIPES,alchemyRecipeDef} from '../src/content/alchemy';
import {potionDef} from '../src/content/alchemy';
import {alchemyRefund,normalizeAlchemyBatch} from '../src/core/alchemy';

/** A brew reserves its ingredients when it starts. Changing the recipe later must
 * not make that save unreadable, or change what the player gets back. */
function check(value:unknown,reason:string):asserts value{if(!value)throw new Error(reason);}
const parse=(value:string)=>value.split(',').map(part=>{const [itemId,quantity]=part.split(':');return {itemId,quantity:Number(quantity)};});
const paidBeforeRebalance:readonly (readonly [string,string])[]=[
 ['BREW_DEWLEAF_DRAUGHT','DEWLEAF:10'],
 ['BREW_RIVERHEART_DRAUGHT','RIVER_MINT:25'],
 ['BREW_OATHBLOOM_DRAUGHT','DEWLEAF:20,OATHBLOSSOM:10'],
 ['BREW_VIGOR_TONIC','DEWLEAF:20'],
 ['BREW_WARD_TONIC','DEWLEAF:25'],
 ['BREW_HARMONY_TONIC','DEWLEAF:30'],
 ['BREW_GREATER_VIGOR_TONIC','RIVER_MINT:15,IRONBLOOM:10'],
 ['BREW_GREATER_WARD_TONIC','IRONBLOOM:15,RIVER_MINT:15'],
 ['BREW_GREATER_HARMONY_TONIC','RIVER_MINT:15,IRONBLOOM:20'],
 ['BREW_OATH_VIGOR_TONIC','CAVELICHEN:15,OATHBLOSSOM:15'],
 ['BREW_OATH_WARD_TONIC','CROWN_SAGE:15,OATHBLOSSOM:15'],
 ['BREW_OATH_HARMONY_TONIC','CROWN_SAGE:20,OATHBLOSSOM:15'],
 ['BREW_GREATER_VIGOR_TONIC_SUNSCAR','SUNSCALE:10,RIVER_MINT:10'],
 ['BREW_OATH_VIGOR_TONIC_FROSTMARCH','WINTERMINT:10,OATHBLOSSOM:10'],
 ['BREW_OATH_WARD_TONIC_ASHLANDS','ASHEN_MYRRH:10,FROSTBLOOM:10'],
 ['BREW_OATHGLASS_SOLVENT','IRONBLOOM:4,OATHGLASS_SHARD:4,ECHO_QUARTZ:2,ASTERFALL_BOTANICAL_ESSENCE:1'],
 ['BREW_GLASSBOUND_BINDER','SUNSTONE_ORE:4,ASTRAL_SCRIPT:1,GLASSBOUND_CORE:1'],
 ['REFINE_OATHGLASS_TO_DUNE_BINDER','OATHGLASS_SOLVENT:1,DUNEWOOD:3,AMBERGLASS:1'],
 ['REFINE_OATHGLASS_TO_GLASSBOUND_BINDER','OATHGLASS_SOLVENT:1,SUNSTONE_ORE:4,GLASSBOUND_CORE:1'],
];
function snapshot(id:string,inputsPerBatch:{itemId:string;quantity:number}[]){
 const recipe=alchemyRecipeDef(id);
 check(recipe,'Unknown recipe '+id);
 return {version:1 as const,recipeId:id,totalBatches:3,remainingBatches:2,inputsPerBatch,goldPerBatch:recipe.gold,
  outputPerBatch:recipe.output,cycleSeconds:recipe.seconds,xpPerBatch:recipe.xp};
}
function loads(id:string,inputs:{itemId:string;quantity:number}[]){
 try{return normalizeAlchemyBatch(snapshot(id,inputs),id);}catch{return undefined;}
}
let restored=0;
for(const [id,value] of paidBeforeRebalance){
 const base=parse(value),tonic=potionDef(alchemyRecipeDef(id)!.output.itemId)?.effect.kind==='preparation';
 const versions=tonic?[base,...[2,4].map(dust=>[...base,{itemId:'HOLY_WATER',quantity:3},{itemId:'TEMPERING_DUST',quantity:dust}])]:[base];
 for(const inputs of versions){
  const batch=loads(id,inputs);
  check(batch,'Saved brew must still load: '+id+' '+JSON.stringify(inputs));
  check(JSON.stringify(batch.inputsPerBatch)===JSON.stringify(inputs),'Saved brew keeps the ingredients that were paid: '+id);
  check(JSON.stringify(alchemyRefund(batch).items)===JSON.stringify(inputs.map(row=>({...row,quantity:row.quantity*2}))),'Refund returns what was paid: '+id);
  check(!loads(id,[...inputs,{itemId:'MOSS_FIBER',quantity:1}]),'An unexpected ingredient is still rejected: '+id);
  check(!loads(id,inputs.map((row,i)=>i?row:{...row,quantity:row.quantity+1})),'An unexpected amount is still rejected: '+id);
  restored++;
 }
}
for(const recipe of ALCHEMY_RECIPES)check(loads(recipe.id,recipe.inputs.map(row=>({...row}))),'Current recipe loads: '+recipe.id);
console.log('PASS: '+restored+' brews saved before the material rebalance load and refund what was paid');
