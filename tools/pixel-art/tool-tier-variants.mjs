// Tier 5 gathering tool art, recoloured from the painted Tier 4 (Frostiron/Rimeglass) art so the
// set keeps one painted style. Blue/cyan hues are rotated to dawn gold (the T5 legendary colour);
// wood, leather and neutral metal keep their colours.
//
//   node tools/pixel-art/tool-tier-variants.mjs           write the PNGs
//   node tools/pixel-art/tool-tier-variants.mjs --check   fail if the committed PNGs are stale
import fs from 'node:fs';
import path from 'node:path';
import {inflateSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {encodePng} from './png.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const dir=path.join(root,'apps/mobile/assets/tools/individual');
const VARIANTS=[
  ['frostiron-pickaxe.png','dawnforged-pickaxe.png'],
  ['frostiron-hatchet.png','dawnforged-hatchet.png'],
  ['rimeglass-rod.png','dawnforged-rod.png'],
];
const check=process.argv.includes('--check');

function decode(buffer){
  let offset=8,width=0,height=0;const idat=[];
  while(offset<buffer.length){
    const length=buffer.readUInt32BE(offset),type=buffer.toString('ascii',offset+4,offset+8),data=buffer.subarray(offset+8,offset+8+length);
    if(type==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);if(data[8]!==8||data[9]!==6||data[12]!==0)throw new Error('Only RGBA8 non-interlaced PNGs are supported');}
    if(type==='IDAT')idat.push(data);
    offset+=12+length;
  }
  const bytes=inflateSync(Buffer.concat(idat)),stride=width*4,out=new Uint8Array(stride*height);
  const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
  let pos=0;
  for(let y=0;y<height;y++){
    const filter=bytes[pos++],row=y*stride;
    for(let x=0;x<stride;x++){
      const a=x>=4?out[row+x-4]:0,b=y?out[row-stride+x]:0,c=x>=4&&y?out[row-stride+x-4]:0;
      const p=filter===0?0:filter===1?a:filter===2?b:filter===3?(a+b)>>1:filter===4?paeth(a,b,c):NaN;
      if(Number.isNaN(p))throw new Error('Unknown PNG filter');
      out[row+x]=(bytes[pos++]+p)&255;
    }
  }
  return {width,height,rgba:out};
}
function rgbToHsl(r,g,b){r/=255;g/=255;b/=255;const max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2;
  if(max===min)return [0,0,l];const d=max-min,s=l>.5?d/(2-max-min):d/(max+min);
  const h=max===r?((g-b)/d+(g<b?6:0)):max===g?(b-r)/d+2:(r-g)/d+4;return [h*60,s,l];}
function hslToRgb(h,s,l){const k=n=>(n+h/30)%12,a=s*Math.min(l,1-l),f=n=>l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1));
  return [f(0),f(8),f(4)].map(v=>Math.round(v*255));}

function recolor({width,height,rgba}){
  const out=new Uint8Array(rgba);
  for(let i=0;i<out.length;i+=4){
    if(!out[i+3])continue;
    const [h,s,l]=rgbToHsl(out[i],out[i+1],out[i+2]);
    // Cool hues (cyan through blue) become dawn gold; weight by saturation so grey steel stays neutral.
    if(h<170||h>255||s<.12)continue;
    const weight=Math.min(1,(s-.12)/.25);
    const [r,g,b]=hslToRgb(38+(h-170)*.12,Math.min(1,s*1.05),Math.min(.92,l*.96+.02));
    out[i]=Math.round(out[i]+(r-out[i])*weight);out[i+1]=Math.round(out[i+1]+(g-out[i+1])*weight);out[i+2]=Math.round(out[i+2]+(b-out[i+2])*weight);
  }
  return encodePng(width,height,out);
}

const stale=[];
for(const [from,to] of VARIANTS){
  const png=recolor(decode(fs.readFileSync(path.join(dir,from)))),target=path.join(dir,to);
  if(check){if(!fs.existsSync(target)||!fs.readFileSync(target).equals(png))stale.push(to);}
  else fs.writeFileSync(target,png);
}
if(check&&stale.length){console.error('Tier 5 tool art is stale. Run: node tools/pixel-art/tool-tier-variants.mjs\n'+stale.join('\n'));process.exit(1);}
console.log(check?'PASS: Tier 5 tool art is up to date':`Wrote ${VARIANTS.length} Tier 5 tool images`);
