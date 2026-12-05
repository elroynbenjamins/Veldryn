/**
 * Which miniature workshop represents a running crafting batch, and what colour the work on
 * the bench takes. Presentation only: derived from the batch's own recipe, never from
 * anything the scene animates, and it grants or predicts nothing.
 */
export type WorkshopStation='smithing'|'tailoring'|'alchemy'|'cooking'|'enchanting';
const STATIONS:readonly string[]=['smithing','tailoring','alchemy','cooking','enchanting'];
export function isWorkshopStation(skill:string|undefined):skill is WorkshopStation{return !!skill&&STATIONS.includes(skill);}
export interface WorkshopSceneModel{
  station:WorkshopStation;
  /** Colour of the metal on the anvil, the cloth on the table, the brew, the food in the pan or the crystal. */
  tint:string;
  /** Identifies the batch so the scene restarts when the recipe changes. */
  recipeId:string;
}

type Stack={itemId:string};
type Batch={recipeId:string;skillId?:string;inputsPerBatch?:readonly Stack[];outputPerBatch?:Stack|readonly Stack[]};
type CraftingActivity={kind:string;brew?:Batch;processing?:Batch};

export const WORKSHOP_DEFAULT_TINT:Readonly<Record<WorkshopStation,string>>={smithing:'#c8ccd4',tailoring:'#c9b79a',alchemy:'#6fd08a',cooking:'#e0a070',enchanting:'#8fd6ff'};

/** Material keywords in priority order: the first one found in a recipe names its colour. */
const TINTS:Readonly<Record<WorkshopStation,readonly (readonly [string,string])[]>>={
  smithing:[
    ['COPPER','#d98a4e'],['ASTER_IRON','#aab4c4'],['OATHSTONE','#8f7fd0'],['SUNSTONE','#f2b53c'],['FROSTIRON','#9fd6ff'],
    ['BLACKGLASS','#6a5a94'],['ECHO_QUARTZ','#b9a6f0'],['CHRISTMAS','#e0524f'],['TIMBER','#b0875a'],
    // Bows, staves and hafts: wooden work takes the colour of its timber.
    ['WHITEPINE','#d9c9a4'],['PINE','#d9c9a4'],['DUNEWOOD','#d2a56b'],['CROWNWOOD','#b98b52'],['IRONWOOD','#8f7a4a'],['WOOD','#a8794a'],['LOG','#a8794a'],
  ],
  tailoring:[
    ['MOSS','#7fae5a'],['SUNSCALE','#d9a83a'],['ECHO','#b9a6f0'],['FROST','#bfe0f5'],['RIME','#bfe0f5'],['ASH','#7a6a6a'],['CINDER','#c2553a'],
    ['WOLF','#9a7a5a'],['PELT','#9a7a5a'],['HIDE','#9a7a5a'],['LEATHER','#9a7a5a'],['SILK','#e8dcc8'],['DYE','#b84a7a'],['WAX','#c23b3b'],
    ['OIL','#e0b040'],['BANNER','#4a78c2'],['CHRISTMAS','#e0524f'],
  ],
  alchemy:[
    ['DEWLEAF','#bfeaf2'],['VERDANT','#5fb04a'],['RIVERHEART','#c9a6f0'],['RIVER_MINT','#c9a6f0'],['IRONBLOOM','#7f9ac0'],['IRONWOOD','#8f7a4a'],
    ['CAVELICHEN','#49c2b1'],['CROWN_SAGE','#f0b63e'],['OATHBLOOM','#8a72c4'],['OATHBLOSSOM','#8a72c4'],['OATHGLASS','#8fd6e0'],
    ['SUNFUSED','#f0763a'],['SUNSCALE','#f0763a'],['GLASSBOUND','#f2b53c'],['DUNE','#e0b86a'],['FROSTBLOOM','#9fd6ff'],['RIMEWARD','#9fd6ff'],
    ['WINTERMINT','#e4f6fc'],['CINDERHEART','#ff7a3c'],['ASHEN_MYRRH','#ff7a3c'],
    ['VIGOR','#f08a3a'],['WARD','#5aa0e0'],['HARMONY','#8fd08a'],['DRAUGHT','#e0524f'],
  ],
  cooking:[
    ['EMBER','#e0683a'],['SPICED','#d9843a'],['IRONWOOD','#a8794a'],['STEW','#b0683a'],['GLASSFIN','#bfe6ee'],['ICEFISH','#cfe8f5'],['SILVERFIN','#c9d2dc'],
    ['CROWN_CARP','#e8b84a'],['OASIS_CARP','#e0a45a'],['OATHSCALE','#a08ad0'],['RIVER_EEL','#7a8a5a'],['CAVE_LOACH','#9a8a7a'],['TROUT','#e08a7a'],['PERCH','#c9c06a'],['EMBERFIN','#e0683a'],
  ],
  enchanting:[['RADIANT','#f0cc5a'],['REGIONAL','#8fd6ff'],['DUST','#c9a6f0']],
};

/**
 * The colour of what is being made. What comes out of the recipe decides first, then the
 * recipe's own name, then what goes in; an unknown material keeps the station's default.
 */
export function workshopTint(station:WorkshopStation,batch:Batch):string{
  const outputs=batch.outputPerBatch?(Array.isArray(batch.outputPerBatch)?batch.outputPerBatch as readonly Stack[]:[batch.outputPerBatch as Stack]):[];
  const names=[...outputs.map(stack=>stack.itemId),batch.recipeId,...(batch.inputsPerBatch??[]).map(stack=>stack.itemId)];
  for(const name of names){
    const match=TINTS[station].find(([keyword])=>name.includes(keyword));
    if(match)return match[1];
  }
  return WORKSHOP_DEFAULT_TINT[station];
}

/** The scene for one recipe, whatever is running it. */
export function workshopSceneForRecipe(recipe:{id:string;skillId:string;inputs?:readonly Stack[];output?:Stack}|undefined):WorkshopSceneModel|undefined{
  if(!recipe||!isWorkshopStation(recipe.skillId))return undefined;
  return {station:recipe.skillId,tint:workshopTint(recipe.skillId,{recipeId:recipe.id,inputsPerBatch:recipe.inputs,outputPerBatch:recipe.output}),recipeId:recipe.id};
}

/** A batch for a craft without workshop art shows no scene rather than a wrong one. */
export function workshopSceneModel(activity:CraftingActivity|null|undefined):WorkshopSceneModel|undefined{
  if(!activity)return undefined;
  if(activity.kind==='alchemy'&&activity.brew)return {station:'alchemy',tint:workshopTint('alchemy',activity.brew),recipeId:activity.brew.recipeId};
  if(activity.kind==='processing'&&activity.processing){
    const skill=activity.processing.skillId;
    if(isWorkshopStation(skill)&&skill!=='alchemy')return {station:skill,tint:workshopTint(skill,activity.processing),recipeId:activity.processing.recipeId};
  }
  return undefined;
}
