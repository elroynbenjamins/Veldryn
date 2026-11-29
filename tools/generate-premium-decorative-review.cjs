// Deterministic review-only sprite art. Run: node tools/generate-premium-decorative-review.cjs
const fs=require('node:fs');
function build(){
 const names=["celestial","draconic","abyssal","paradox","sakura","stormforged"];
 const P={
 celestial:{glow:[255,190,75],layers:[
 [[255,180,60],[[16,2],[19,12],[29,16],[19,19],[16,30],[12,19],[3,16],[12,12]]],
 [[255,244,181],[[16,5],[18,13],[25,16],[18,18],[16,26],[14,18],[7,16],[14,13]]],
 [[255,255,242],[[16,11],[20,16],[16,21],[12,16]]],
 [[255,207,105],[[6,5],[9,8],[6,11],[3,8]]]]},
 draconic:{glow:[255,70,19],layers:[
 [[165,40,19],[[5,25],[8,19],[12,13],[13,5],[17,11],[20,3],[25,12],[26,20],[23,25],[17,29],[10,28]]],
 [[255,98,28],[[8,25],[12,19],[15,11],[18,17],[21,8],[24,17],[23,24],[17,27],[12,26]]],
 [[255,195,66],[[13,25],[16,19],[18,15],[20,20],[20,24],[17,26]]],
 [[255,246,174],[[16,25],[18,20],[19,24],[18,26]]]]},
 abyssal:{glow:[42,202,222],layers:[
 [[17,111,150],[[5,14],[10,7],[20,5],[27,10],[28,18],[24,25],[15,28],[7,23],[4,18]]],
 [[69,218,222],[[6,14],[11,8],[19,7],[25,11],[26,18],[22,24],[15,26],[8,22],[6,18]]],
 [[8,81,120],[[10,14],[14,10],[20,10],[24,14],[23,20],[19,23],[13,23],[9,19]]],
 [[147,246,241],[[8,15],[12,10],[18,8],[20,10],[14,12],[11,17]]],
 [[229,255,250],[[12,11],[16,9],[17,11],[14,13]]]]},
 paradox:{glow:[160,105,255],layers:[
 [[83,43,162],[[15,2],[25,10],[27,20],[16,30],[5,21],[7,11]]],
 [[174,122,250],[[15,4],[24,11],[24,19],[16,28],[8,20],[9,12]]],
 [[237,209,255],[[15,4],[16,15],[9,12]]],
 [[105,55,195],[[16,15],[24,11],[24,19],[16,28]]],
 [[255,244,255],[[16,10],[20,15],[16,20],[12,15]]],
 [[196,160,255],[[3,4],[6,7],[3,10],[1,7]]]]},
 sakura:{glow:[255,122,187],layers:[
 [[168,53,113],[[4,24],[7,15],[12,8],[20,5],[26,7],[24,12],[29,15],[26,22],[20,27],[11,29]]],
 [[247,128,184],[[6,24],[9,16],[14,10],[20,7],[23,9],[21,14],[27,16],[24,22],[19,25],[11,27]]],
 [[255,198,219],[[9,22],[12,15],[17,11],[22,9],[20,15],[24,17],[20,21],[15,24]]],
 [[255,236,240],[[11,20],[16,14],[20,12],[18,17],[15,21]]],
 [[222,86,149],[[7,25],[13,23],[19,20],[13,26],[9,27]]]]},
 stormforged:{glow:[70,150,255],layers:[
 [[42,73,170],[[19,2],[6,18],[13,18],[8,30],[27,13],[19,13],[24,2]]],
 [[76,158,255],[[19,4],[9,16],[16,16],[12,26],[24,14],[17,14],[22,4]]],
 [[202,241,255],[[19,6],[12,15],[18,15],[15,21],[22,15],[16,15]]],
 [[248,253,255],[[19,6],[15,12],[18,13],[20,9]]]]}
 };
 function inside(x,y,poly){let v=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [a,b]=poly[i],[c,d]=poly[j];if((b>y)!=(d>y)&&x<(c-a)*(y-b)/(d-b)+a)v=!v}return v}
 function render(n){const data=new Uint8Array(32*32*4),p=P[n];for(let y=0;y<32;y++)for(let x=0;x<32;x++){let A=0,R=0,G=0,B=0;for(let sy=0;sy<4;sy++)for(let sx=0;sx<4;sx++){let xx=x+(sx+.5)/4,yy=y+(sy+.5)/4,col=null;for(const [c,poly] of p.layers)if(inside(xx,yy,poly))col=c;let alpha=col?1:0;if(!col&&x>=2&&y>=2&&x<30&&y<30){let d=Math.hypot((xx-16)*.95,(yy-16)*.95);alpha=Math.max(0,1-d/14)**2*.36;col=p.glow}if(col){A+=alpha;R+=col[0]*alpha;G+=col[1]*alpha;B+=col[2]*alpha}}let i=(y*32+x)*4;data[i]=A?Math.round(R/A):0;data[i+1]=A?Math.round(G/A):0;data[i+2]=A?Math.round(B/A):0;data[i+3]=Math.round(A/16*255)}return data}
 const u32=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
 function crc(a){let c=0xffffffff;for(const b of a){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
 function png(w,h,data){let raw=[];for(let y=0;y<h;y++)raw.push(0,...data.slice(y*w*4,(y+1)*w*4));let z=[0x78,0x01];for(let i=0;i<raw.length;i+=65535){const len=Math.min(65535,raw.length-i),inv=(~len)&65535;z.push(i+len===raw.length?1:0,len&255,len>>8,inv&255,inv>>8,...raw.slice(i,i+len))}let a=1,b=0;for(const v of raw){a=(a+v)%65521;b=(b+a)%65521}z.push(...u32((b<<16)|a));const chunk=(n,d)=>{let q=[...n].map(c=>c.charCodeAt(0)).concat(d);return [...u32(d.length),...q,...u32(crc(q))]};return Uint8Array.from([137,80,78,71,13,10,26,10,...chunk("IHDR",[...u32(w),...u32(h),8,6,0,0,0]),...chunk("IDAT",z),...chunk("IEND",[])])}
 const assets=names.map(n=>({name:n,rgba:render(n)}));const files=assets.map(({name,rgba})=>({name:name+".png",bytes:png(32,32,rgba)}));
 // actual 8/12/16px samples beside an enlarged sprite, on the same dark surface.
 const w=384,h=120,canvas=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4;canvas.set([19,18,28,255],i)}
 function place(data,x,y,size){for(let j=0;j<size;j++)for(let k=0;k<size;k++){let r=0,g=0,b=0,a=0;const m=size<32?4:1;for(let sy=0;sy<m;sy++)for(let sx=0;sx<m;sx++){let xx=Math.min(31,Math.floor((k+(sx+.5)/m)*32/size)),yy=Math.min(31,Math.floor((j+(sy+.5)/m)*32/size)),i=(yy*32+xx)*4,f=data[i+3]/255;r+=data[i]*f;g+=data[i+1]*f;b+=data[i+2]*f;a+=f}const i=((y+j)*w+x+k)*4,n=m*m;canvas[i]=Math.round(r/n+canvas[i]*(1-a/n));canvas[i+1]=Math.round(g/n+canvas[i+1]*(1-a/n));canvas[i+2]=Math.round(b/n+canvas[i+2]*(1-a/n))}}
 assets.forEach(({rgba},i)=>{place(rgba,i*64+4,4,56);place(rgba,i*64+24,69,16);place(rgba,i*64+26,91,12);place(rgba,i*64+28,110,8)});
 files.push({name:"comparison.png",bytes:png(w,h,canvas)});return {files,assets};
}
const dir='docs/art-review/premium-decorative-sprites-v2';fs.mkdirSync(dir,{recursive:true});for(const f of build().files)fs.writeFileSync(dir+'/'+f.name,f.bytes);
