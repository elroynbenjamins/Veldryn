// Draws the gear slot icons: white on transparent, tinted by the app. Run from apps/mobile:
//   node scripts/generate-slot-icons.mjs
import {mkdirSync,writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';

// Shapes live on a 24 x 24 grid and are applied in order: add paints, cut erases.
const poly=(...p)=>(x,y)=>{let inside=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [ax,ay]=p[i],[bx,by]=p[j];if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;}return inside;};
const rect=(x0,y0,x1,y1)=>(x,y)=>x>=x0&&x<=x1&&y>=y0&&y<=y1;
const circle=(cx,cy,r)=>(x,y)=>(x-cx)**2+(y-cy)**2<=r*r;
const line=(ax,ay,bx,by,width)=>(x,y)=>{const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));return (x-ax-t*dx)**2+(y-ay-t*dy)**2<=(width/2)**2;};
const turned=(shape,degrees)=>{const a=degrees*Math.PI/180,c=Math.cos(a),n=Math.sin(a);return (x,y)=>shape(12+(x-12)*c+(y-12)*n,12-(x-12)*n+(y-12)*c);};
const add=shape=>[true,shape],cut=shape=>[false,shape];
const sword=shape=>add(turned(shape,45));

const ICONS={
 helmet:[add(circle(12,11,9)),cut(rect(0,11,24,24)),add(poly([3,11],[21,11],[21,20],[16,22],[8,22],[3,20])),
  cut(rect(5.5,11,18.5,13.8)),cut(rect(9.2,13,10.8,22)),cut(rect(13.2,13,14.8,22))],
 chest:[add(poly([2,7],[8,2.5],[9.5,5],[12,6],[14.5,5],[16,2.5],[22,7],[20,12],[18,11],[17.5,22],[6.5,22],[6,11],[4,12])),
  cut(line(12,8.5,12,20,1.1)),cut(line(6.6,17.5,17.4,17.5,1.1))],
 legs:[add(poly([5.5,2],[18.5,2],[20.5,22],[14,22],[12,10],[10,22],[3.5,22])),cut(rect(0,4.8,24,6.2)),cut(rect(0,16.5,24,17.8))],
 gloves:[add(line(7.5,5.5,7.5,13,3)),add(line(11,3.5,11,13,3)),add(line(14.5,4,14.5,13,3)),add(line(18,6.5,18,13,3)),
  add(poly([6,11],[19.5,11],[19.5,15],[17.5,17],[8,17],[6,15])),add(line(3.5,10.5,7.5,15,3.2)),
  add(poly([7,18.5],[18.5,18.5],[19.5,22],[6,22])),
  cut(line(9.25,3,9.25,11,.7)),cut(line(12.75,3,12.75,11,.7)),cut(line(16.25,3,16.25,11,.7))],
 boots:[add(poly([6,2],[14,2],[14,11.5],[16.5,13.5],[21,15],[22,19],[6,19])),add(rect(6,20.3,22,22.5)),cut(rect(0,5,24,6.4))],
 weapon:[sword(poly([12,-1.5],[14.2,2.5],[14.2,15],[9.8,15],[9.8,2.5])),sword(line(6.8,16.2,17.2,16.2,2.6)),
  sword(rect(10.8,17,13.2,22)),sword(circle(12,23,2))],
 offhand:[add(poly([3,4],[12,1.5],[21,4],[21,11],[18,18],[12,23],[6,18],[3,11])),
  cut(poly([5.4,5.8],[12,4],[18.6,5.8],[18.6,11],[16,16.5],[12,20],[8,16.5],[5.4,11])),
  add(poly([7.2,7.2],[12,5.9],[16.8,7.2],[16.8,11],[14.8,15.2],[12,17.8],[9.2,15.2],[7.2,11]))],
 cape:[add(poly([8,2],[16,2],[18.5,8],[22,21],[17,19],[12,22.5],[7,19],[2,21],[5.5,8])),
  cut(poly([9,2],[15,2],[12,6.5])),cut(line(9.5,10,7.5,18,1)),cut(line(14.5,10,16.5,18,1))],
 amulet:[add(line(4,2,12,13,1.8)),add(line(20,2,12,13,1.8)),add(circle(12,17,5.5)),cut(poly([12,13.8],[15.2,17],[12,20.2],[8.8,17])),add(circle(12,17,1.3))],
 ring:[add(circle(12,15,8)),cut(circle(12,15,5)),add(poly([8.5,4.5],[10,2],[14,2],[15.5,4.5],[12,9]))],
};

const SIZE=96,SAMPLES=4;
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
const crc=buffer=>{let c=0xffffffff;for(const byte of buffer)c=crcTable[(c^byte)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
const chunk=(type,data)=>{const body=Buffer.concat([Buffer.from(type),data]),out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length,0);body.copy(out,4);out.writeUInt32BE(crc(body),data.length+8);return out;};
function png(ops){
 const rows=Buffer.alloc((SIZE*4+1)*SIZE);
 for(let py=0;py<SIZE;py++)for(let px=0;px<SIZE;px++){
  let hits=0;
  for(let sy=0;sy<SAMPLES;sy++)for(let sx=0;sx<SAMPLES;sx++){
   const x=(px+(sx+.5)/SAMPLES)*24/SIZE,y=(py+(sy+.5)/SAMPLES)*24/SIZE;
   let on=false;for(const [paint,shape] of ops)if(shape(x,y))on=paint;
   if(on)hits++;
  }
  rows.set([255,255,255,Math.round(hits*255/SAMPLES**2)],py*(SIZE*4+1)+1+px*4);
 }
 const header=Buffer.alloc(13);header.writeUInt32BE(SIZE,0);header.writeUInt32BE(SIZE,4);header[8]=8;header[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}

mkdirSync('assets/slot-icons-v1',{recursive:true});
for(const [slot,ops] of Object.entries(ICONS))writeFileSync(`assets/slot-icons-v1/${slot}.png`,png(ops));
console.log('wrote',Object.keys(ICONS).length,'icons');
