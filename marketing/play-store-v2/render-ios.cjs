// Renders slide-NN.html to exports-ios/NN.png at 1320x2868 (6.9" iPhone), RGB without alpha.
// The slide is laid out on a 1080-wide canvas as for Play, then the screenshot cards are
// moved and scaled to fill the taller iPhone frame. Optional per-slide overrides live in IOS_FIT.
const path=require('node:path');const fs=require('node:fs');
const runtime=process.env.VELDRYN_ART_NODE_MODULES||'C:/Users/elroy/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const {chromium}=require(path.join(runtime,'playwright'));const sharp=require(path.join(runtime,'sharp'));
const [OW,OH]=(process.env.IOS_SIZE||'1320x2868').split('x').map(Number); // e.g. IOS_SIZE=1206x2622
const OUT='exports-ios'+(OW===1320?'':'-'+OW+'x'+OH);
const W=1080,H=Math.round(OH*1080/OW);
const IOS_FIT={}; // e.g. {'01':{grow:300}} extends a .shot card's height by 300 px before fitting
(async()=>{let b;try{b=await chromium.launch();}catch{b=await chromium.launch({channel:'msedge'});}
 const p=await b.newPage({viewport:{width:W,height:H},deviceScaleFactor:OW/1080});
 fs.mkdirSync(path.join(__dirname,OUT),{recursive:true});
 for(const n of process.argv.slice(2)){
  await p.goto('file:///'+path.resolve(__dirname,`slide-${n}.html`).split(path.sep).join('/'));
  await p.evaluate(({H,fit})=>{
   const st=document.createElement('style');st.textContent=`html,body{height:${H}px!important}
    .logo{top:70px}.tag{top:96px}h1{top:200px;font-size:108px}.sub{top:452px;font-size:40px}`;
   document.head.appendChild(st);
   const els=[...document.querySelectorAll('.shot,.crop,.plain')];
   if(fit.grow)els.filter(e=>e.classList.contains('shot')).forEach(e=>{e.style.height=(e.offsetHeight+fit.grow)+'px';});
   let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const e of els){x0=Math.min(x0,e.offsetLeft);y0=Math.min(y0,e.offsetTop);x1=Math.max(x1,e.offsetLeft+e.offsetWidth);y1=Math.max(y1,e.offsetTop+e.offsetHeight);}
   const top=560,bottom=H-90,maxW=1000;
   const s=Math.min(fit.scale||9,maxW/(x1-x0),(bottom-top)/(y1-y0));
   const wrap=document.createElement('div');wrap.style.cssText=`position:absolute;left:0;top:0;width:1080px;height:${H}px;transform-origin:0 0;`+
    `transform:translate(${540-(x0+x1)/2*s}px,${top-y0*s}px) scale(${s})`;
   document.body.appendChild(wrap);els.forEach(e=>wrap.appendChild(e));
  },{H,fit:IOS_FIT[n]||{}});
  await p.waitForTimeout(500);
  const buf=await p.screenshot();
  await sharp(buf).resize(OW,OH,{fit:'fill'}).flatten({background:'#050505'}).removeAlpha().png({compressionLevel:9}).toFile(path.join(__dirname,OUT,`${n}.png`));
  console.log('rendered ios',n);}
 await b.close();})().catch(e=>{console.error(e);process.exit(1);});
