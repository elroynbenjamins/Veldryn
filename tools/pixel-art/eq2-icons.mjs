// Generated icons for Equipment 2.0 materials and master blueprints.
//
//   node tools/pixel-art/eq2-icons.mjs           write PNGs + apps/mobile/src/theme/eq2-icons.generated.ts
//   node tools/pixel-art/eq2-icons.mjs --check   fail if the committed output is stale
//
// One silhouette per material family (plank, cloth, fibre, hide, metal, vial, orb, feather, fang,
// crystals, coil), coloured by region and finished with a tier pip in the rarity colour
// (T1 grey, T2 green, T3 blue, T4 purple, T5 orange). Blueprints are a rolled scroll with a seal.
// Drawn on a 32px grid and exported nearest-neighbour at 4x (128px), deterministic run to run.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {PixelCanvas,rgba,noise} from './canvas.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const catalogPath=path.join(root,'apps/mobile/src/content/equipment-v2-launch-preview.generated.ts');
const assetDir=path.join(root,'apps/mobile/assets/eq2-icons');
const manifestPath=path.join(root,'apps/mobile/src/theme/eq2-icons.generated.ts');
const check=process.argv.includes('--check');
const GRID=32,SCALE=4;

const TIER=['#9aa4b2','#9aa4b2','#49c873','#62b8ff','#ad72ff','#ff9f35'];
const REGION={Asterfall:'#7fa65a',Sunscar:'#d8a85c',Frostmarch:'#9fc4e2'};
const INK='#1b1611';

const mix=(hex,to,t)=>{const a=rgba(hex),b=rgba(to);return [0,1,2].map(i=>Math.round(a[i]+(b[i]-a[i])*t)).concat(255);};
const shades=hex=>({base:rgba(hex),light:mix(hex,'#ffffff',.38),dark:mix(hex,'#000000',.38),deep:mix(hex,'#000000',.6)});

const source=fs.readFileSync(catalogPath,'utf8');
const materials=[...source.matchAll(/^\["(EQ2_[A-Z0-9_]+)","([^"]+)","([^"]+)",(\d),"/gm)].map(m=>({id:m[1],name:m[2],region:m[3],tier:Number(m[4])}));
const blueprintSet=new Map();
for(const m of source.matchAll(/^\["EQ2_[A-Z0-9_]+","[^"]+",(\d),"[a-z]+","[a-z]+",(?:"[A-Z_]+"|null),"[^"]+","([^"]+)".*?"(EQ2_BP_[A-Z0-9_]+)"/gm))
  blueprintSet.set(m[3],{name:m[2],tier:Number(m[1])});
if(materials.length<50||blueprintSet.size<4)throw new Error(`Catalogue parse failed: ${materials.length} materials, ${blueprintSet.size} blueprints`);

function family(id,name){
  const s=(id+' '+name).toLowerCase();
  if(/plank|treated_dunewood/.test(s))return 'plank';
  if(/bowstring|binding|grip/.test(s))return 'coil';
  if(/cloth|weave|lining|thread/.test(s))return 'cloth';
  if(/fibre|flax/.test(s))return 'fibre';
  if(/leather|hide|pelt|fur/.test(s))return 'hide';
  if(/feather|fletching/.test(s))return 'feather';
  if(/scale|horn|fang/.test(s))return 'fang';
  if(/dust|salt/.test(s))return 'crystals';
  if(/heart|focus/.test(s))return 'orb';
  if(/essence|oil|resin|polish/.test(s))return 'vial';
  return 'metal';
}
const FAMILY_COLOR={plank:'#b07a45',coil:'#c9a46a',metal:'#a9b1bb',feather:'#e7dccb',fang:'#e9dfc8',vial:'#7cc6d6',orb:'#e0607a'};
function baseColor(m,fam){
  if(fam==='cloth'||fam==='fibre')return REGION[m.region]??'#9aa4b2';
  if(fam==='hide')return m.region==='Frostmarch'?'#cfd6dc':m.region==='Sunscar'?'#a8743f':'#8a6a48';
  if(fam==='crystals')return m.region==='Frostmarch'?'#e8f2fb':'#d9c7ff';
  if(fam==='metal')return m.region==='Sunscar'?'#d6b46a':m.region==='Frostmarch'?'#b9d3ea':'#c08a5a';
  if(fam==='vial'||fam==='orb')return m.region==='Frostmarch'?'#8fd3ff':m.region==='Sunscar'?'#ffb44a':'#9be38a';
  return FAMILY_COLOR[fam];
}

// --- silhouettes (each paints base/light/dark; the outline pass adds ink) --------------------
const draw={
  plank(c,p){for(const [y,off] of [[12,0],[18,2]]){c.rect(5+off,y,20,5,p.base);c.rect(5+off,y,20,1,p.light);c.rect(5+off,y+4,20,1,p.dark);
    for(let x=8+off;x<24+off;x+=5)c.set(x,y+2,p.dark);c.rect(24+off,y,1,5,p.dark);}},
  cloth(c,p){c.rect(6,9,20,15,p.base);for(let y=9;y<24;y+=3)c.rect(6,y,20,1,p.light);c.rect(6,23,20,1,p.dark);
    c.rect(22,9,4,15,p.dark);c.rect(22,10,1,13,p.base);},
  fibre(c,p){for(let i=0;i<7;i++){const x=9+i*2;c.line(x,24,x+3-i%3,7,i%2?p.light:p.base);}c.rect(9,16,15,2,p.dark);},
  hide(c,p){c.ellipse(16,16,10,9,p.base);c.ellipse(9,8,3,3,p.base);c.ellipse(23,8,3,3,p.base);c.ellipse(9,24,3,3,p.base);c.ellipse(23,24,3,3,p.base);
    c.ellipse(14,13,5,4,p.light);for(let i=0;i<14;i++)c.set(8+Math.floor(noise(i,3,7)*16),9+Math.floor(noise(i,9,7)*14),p.dark);},
  metal(c,p){for(let y=0;y<10;y++){const inset=Math.max(0,3-Math.floor(y/2));c.rect(5+inset,12+y,22-inset*2,1,y<3?p.light:y>7?p.dark:p.base);}
    c.rect(9,14,10,1,mix('#ffffff','#ffffff',0));c.rect(24,14,2,6,p.dark);},
  vial(c,p){const glass=shades('#d9e6ef');c.rect(13,5,6,3,glass.dark);c.rect(14,8,4,4,glass.base);c.ellipse(16,19,8,7,glass.light);
    c.ellipse(16,20,7,5,p.base);c.ellipse(14,18,2,2,p.light);c.rect(12,4,8,2,shades('#8a5a34').base);},
  orb(c,p){c.ellipse(16,16,9,9,p.base);c.ellipse(16,18,7,6,p.dark);c.ellipse(16,15,7,6,p.base);c.ellipse(13,12,3,2,p.light);c.set(12,11,[255,255,255,255]);},
  feather(c,p){for(let i=2;i<=20;i++){const t=i/22,x=7+t*19,y=26-t*20,w=Math.max(1,Math.round(5*Math.sin(Math.PI*t)));c.ellipse(x,y,w*.8,w*.8,p.base);}
    for(let i=4;i<18;i+=3){const t=i/22,x=7+t*19,y=26-t*20;c.line(x,y,x-3,y-1,p.dark);c.line(x,y,x+1,y+3,p.light);}
    c.line(5,28,25,6,p.deep);},
  fang(c,p){for(let y=0;y<20;y++){const w=Math.max(1,Math.round(5*(1-y/20)));c.rect(14-w+Math.round(y/5),6+y,w*2,1,y<4?p.dark:p.base);}c.line(12,8,15,22,p.light);},
  crystals(c,p){for(const [x,h] of [[9,10],[14,15],[20,12],[24,8]]){for(let y=0;y<h;y++){const w=y<2?1:2;c.rect(x-w+1,25-h+y,w*2,1,x===14?p.light:p.base);}}
    c.rect(6,24,22,3,p.dark);c.ellipse(16,25,11,2,p.dark);},
  coil(c,p){for(let r=0;r<3;r++){c.ellipse(16,16,10-r*3,9-r*3,r%2?p.dark:p.base);}c.ellipse(16,16,2,2,[0,0,0,0]);c.clear(16,16);c.line(24,12,28,8,p.base);},
};

function pip(c,tier){const color=rgba(TIER[tier]??TIER[1]),light=mix(TIER[tier]??TIER[1],'#ffffff',.5);
  c.rect(25,2,4,4,color);c.set(25,2,[0,0,0,0]);c.set(28,2,[0,0,0,0]);c.set(25,5,[0,0,0,0]);c.set(28,5,[0,0,0,0]);c.set(26,3,light);}

function materialIcon(m){
  const fam=family(m.id,m.name),p=shades(baseColor(m,fam)),c=new PixelCanvas(GRID,GRID);
  draw[fam](c,p);c.outline(INK);pip(c,m.tier);c.outline(INK);
  return {canvas:c,family:fam};
}
function blueprintIcon(tier){
  const c=new PixelCanvas(GRID,GRID),paper=shades('#e9d9b0'),ink=shades('#3e5a8a');
  c.rect(7,7,18,18,paper.base);c.rect(7,7,18,2,paper.light);c.rect(7,23,18,2,paper.dark);
  c.ellipse(7,16,2,9,paper.dark);c.ellipse(25,16,2,9,paper.dark);
  for(let y=11;y<21;y+=3)c.rect(10,y,12,1,ink.base);c.rect(12,13,6,6,ink.light);c.rect(13,14,4,4,paper.base);
  c.ellipse(22,22,3,3,rgba('#b3322e'));c.set(21,21,mix('#b3322e','#ffffff',.4));
  c.outline(INK);pip(c,tier);c.outline(INK);
  return c;
}

const outputs=new Map(),entries=[];
const file=id=>id.toLowerCase().replace(/^eq2_/,'').replace(/_/g,'-')+'.png';
for(const m of materials){const {canvas,family:fam}=materialIcon(m);const name='materials/'+file(m.id);outputs.set(name,canvas.scaled(SCALE).png());entries.push({id:m.id,name,fam});}
for(const [id,row] of blueprintSet){const name='blueprints/'+file(id);outputs.set(name,blueprintIcon(row.tier).scaled(SCALE).png());entries.push({id,name,fam:'blueprint'});}

const manifest=`// GENERATED by tools/pixel-art/eq2-icons.mjs. Do not edit; run the script after catalogue changes.
import type {ImageSourcePropType} from 'react-native';

/** Equipment 2.0 material and blueprint icons, keyed by item id (${entries.length} icons). */
export const eq2IconById:Readonly<Record<string,ImageSourcePropType>>={
${entries.map(e=>`  ${e.id}:require('../../assets/eq2-icons/${e.name}'),`).join('\n')}
};
export function hasEq2Icon(itemId:string):boolean{return Object.prototype.hasOwnProperty.call(eq2IconById,itemId);}
`;

if(check){
  const stale=[...outputs].filter(([name,buf])=>{const f=path.join(assetDir,name);return !fs.existsSync(f)||!fs.readFileSync(f).equals(buf);}).map(([n])=>n);
  if(!fs.existsSync(manifestPath)||fs.readFileSync(manifestPath,'utf8')!==manifest)stale.push('eq2-icons.generated.ts');
  if(stale.length){console.error('EQ2 icons are stale. Run: node tools/pixel-art/eq2-icons.mjs\n'+stale.join('\n'));process.exit(1);}
  console.log(`PASS: ${outputs.size} EQ2 icons and the manifest are up to date`);
}else{
  for(const sub of ['materials','blueprints']){const dir=path.join(assetDir,sub);fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});}
  let bytes=0;for(const [name,buf] of outputs){fs.writeFileSync(path.join(assetDir,name),buf);bytes+=buf.length;}
  fs.writeFileSync(manifestPath,manifest);
  const counts={};for(const e of entries)counts[e.fam]=(counts[e.fam]??0)+1;
  console.log(`Wrote ${outputs.size} icons (${(bytes/1024).toFixed(0)} KiB)`,counts);
}
