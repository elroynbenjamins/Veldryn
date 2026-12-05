// Contact sheet of composed gathering scenes for art review:
//   node tools/pixel-art/preview.mjs <out.png> [mining|woodcutting|fishing|all]
// Writes nothing into the app; the output path is the caller's choice.
import fs from 'node:fs';
import {PixelCanvas} from './canvas.mjs';
import * as G from './gatherer.mjs';
import * as S from './scenes.mjs';

const out=process.argv[2],which=process.argv[3]??'all',scale=Number(process.argv[4]??3);
if(!out){console.error('usage: node tools/pixel-art/preview.mjs <out.png> [kind] [scale]');process.exit(1);}
const FEET=37,ground=S.SCENE.ground,rows=[];
const scene=(bg,parts)=>{const c=new PixelCanvas(S.SCENE.width,S.SCENE.height);c.blit(bg,0,0);for(const [sprite,x,y] of parts)c.blit(sprite,x,y);return c;};
if(which==='all'||which==='mining'){
  const mine=G.miningFrames(),left=64,top=ground-FEET;
  for(const [id,ore] of Object.entries(S.ORES)){
    const frame=mine.frames[rows.length%mine.frames.length];
    rows.push(scene(S.caveBackground(ore.biome),[[S.oreRock(id),left+mine.contact[0]-2,ground+1-S.ROCK.height],[frame,left,top]]));
  }
}
if(which==='all'||which==='woodcutting'){
  const chop=G.choppingFrames(),left=64,top=ground-FEET;
  for(const [id,wood] of Object.entries(S.WOODS)){
    const frame=chop.frames[rows.length%chop.frames.length];
    rows.push(scene(S.forestBackground(wood.biome),[[S.tree(id),left+chop.contact[0]-S.TREE.trunkLeft-1,ground+1-S.TREE.height],[frame,left,top]]));
  }
}
if(which==='all'||which==='herbalism'){
  const harvest=G.harvestFrames(),left=64,top=ground-FEET,biomeOf={SUNSCALE:'sunscar',FROSTBLOOM:'frostmarch',WINTERMINT:'frostmarch',ASHEN_MYRRH:'ashlands'};
  Object.keys(S.HERBS).forEach((id,index)=>{
    const frame=harvest.frames[index%harvest.frames.length],biome=biomeOf[id]??'asterfall';
    rows.push(scene(id==='CAVELICHEN'?S.caveBackground('asterfall'):S.forestBackground(biome,true),[[S.herbPatch(id),left+harvest.contact[0]-5,ground+1-S.HERB_PATCH.height],[frame,left,top]]));
  });
}
if(which==='all'||which==='workshop'){
  const X=await import('./workshop.mjs'),layout=X.workshopLayout();
  const tinted=(sprite,hex)=>{const c=new PixelCanvas(sprite.width,sprite.height),[r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));for(let y=0;y<sprite.height;y++)for(let x=0;x<sprite.width;x++){const a=sprite.alpha(x,y);if(a)c.set(x,y,[r,g,b,a]);}return c;};
  const stations={smithing:[X.anvil(),X.workBar(),['#ffb04a','#9fd6ff']],tailoring:[X.sewingTable(),X.workCloth(),['#b5485a','#5fb04a']],alchemy:[X.cauldron(),X.workBrew(),['#49c2b1','#c9423a']],cooking:[X.stove(),X.workFood(),['#e0a070','#c2553a']],enchanting:[X.plinth(),X.workCrystal(),['#8fd6ff','#f0cc5a']]};
  for(const [kind,[station,work,tones]] of Object.entries(stations))tones.forEach((tone,index)=>{
    const spot=layout[kind],clip=layout.clips[kind],sprite=clip.frames[index?clip.impactFrame:0],front=kind==='alchemy';
    const parts=[[station,spot.station.left,spot.station.top],[tinted(work,tone),spot.work.left,spot.work.top]];
    rows.push(scene(X.workshopBackground(kind),front?[[sprite,X.CRAFTER.left,X.CRAFTER.top],...parts]:[...parts,[sprite,X.CRAFTER.left,X.CRAFTER.top]]));
  });
}
if(which==='all'||which==='fishing'){
  const fishing=G.fishingFrames(),clips=[...fishing.cast.frames,...fishing.wait.frames,...fishing.pull.frames];
  const biomes=[...Object.keys(S.BIOMES),'cave'];
  const species=Object.values(G.FISH),pullStart=fishing.cast.frames.length+fishing.wait.frames.length;
  clips.forEach((frame,index)=>{
    const biome=biomes[index%biomes.length],parts=[[frame,52,40-FEET]],hook=index>=pullStart?fishing.pull.hooks[index-pullStart]:null;
    // The catch is a separate runtime layer; hang one here so the hook points can be checked.
    if(hook){const fish=G.fishSprite(species[(index*5)%species.length]);parts.push([fish,52+hook[0]-Math.floor(fish.width/2),40-FEET+hook[1]]);}
    rows.push(scene(biome==='cave'?S.watersideBackground('asterfall',true):S.watersideBackground(biome),parts));
  });
}
if(which==='catch'){
  const fishing=G.fishingFrames(),biomes=Object.keys(S.BIOMES);
  Object.values(G.FISH).forEach((spec,index)=>{
    const frameIndex=1+index%5,hook=fishing.pull.hooks[frameIndex],fish=G.fishSprite(spec);
    rows.push(scene(S.watersideBackground(biomes[index%biomes.length]),[[fishing.pull.frames[frameIndex],52,40-FEET],[fish,52+hook[0]-Math.floor(fish.width/2),40-FEET+hook[1]]]));
  });
}
if(which==='sheets'){
  const {sheet}=await import('./canvas.mjs');
  const mine=G.miningFrames(),chop=G.choppingFrames(),fishing=G.fishingFrames(),X=await import('./workshop.mjs');
  for(const frames of [X.cookingFrames().frames,X.enchantingFrames().frames,X.smithingFrames().frames,X.tailoringFrames().frames,X.alchemyFrames().frames,G.harvestFrames().frames,mine.frames,chop.frames,fishing.cast.frames,fishing.wait.frames,fishing.pull.frames]){
    const strip=sheet(frames),c=new PixelCanvas(S.SCENE.width*2+4,strip.height);
    c.rect(0,0,c.width,c.height,'#5a6472');c.blit(strip,0,0);rows.push(c);
  }
}
const columns=which==='sheets'?1:2,width=rows[0].width,height=Math.max(...rows.map(r=>r.height));
const sheetCanvas=new PixelCanvas(columns*(width+4),Math.ceil(rows.length/columns)*(height+4));
sheetCanvas.rect(0,0,sheetCanvas.width,sheetCanvas.height,'#10161d');
rows.forEach((row,index)=>sheetCanvas.blit(row,(index%columns)*(width+4)+2,Math.floor(index/columns)*(height+4)+2));
fs.writeFileSync(out,sheetCanvas.scaled(scale).png());
console.log(`wrote ${out} (${rows.length} scenes)`);
