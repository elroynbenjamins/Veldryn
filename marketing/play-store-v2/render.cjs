// Renders slide-NN.html to exports/NN.png at exactly 1080x1920, RGB without alpha.
const path=require('node:path');
const runtime=process.env.VELDRYN_ART_NODE_MODULES||'C:/Users/elroy/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const {chromium}=require(path.join(runtime,'playwright'));const sharp=require(path.join(runtime,'sharp'));
(async()=>{let b;try{b=await chromium.launch();}catch{b=await chromium.launch({channel:'msedge'});}const p=await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1});
 for(const n of process.argv.slice(2)){await p.goto('file:///'+path.resolve(__dirname,`slide-${n}.html`).split(path.sep).join('/'));await p.waitForTimeout(500);
  const buf=await p.screenshot();await sharp(buf).flatten({background:'#050505'}).removeAlpha().png({compressionLevel:9}).toFile(path.join(__dirname,'exports',`${n}.png`));console.log('rendered',n);}
 await b.close();})().catch(e=>{console.error(e);process.exit(1);});
