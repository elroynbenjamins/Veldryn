// Renders feature-graphic.html to exports/feature-graphic-1024x500.png (Google Play feature graphic, RGB, no alpha).
const path=require('node:path');
const runtime=process.env.VELDRYN_ART_NODE_MODULES||'C:/Users/elroy/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const {chromium}=require(path.join(runtime,'playwright'));const sharp=require(path.join(runtime,'sharp'));
(async()=>{let b;try{b=await chromium.launch();}catch{b=await chromium.launch({channel:'msedge'});}
 const p=await b.newPage({viewport:{width:1024,height:500},deviceScaleFactor:1});
 await p.goto('file:///'+path.resolve(__dirname,'feature-graphic.html').split(path.sep).join('/'));await p.waitForTimeout(500);
 await sharp(await p.screenshot()).flatten({background:'#050505'}).removeAlpha().png({compressionLevel:9}).toFile(path.join(__dirname,'exports','feature-graphic-1024x500.png'));
 console.log('rendered feature graphic');await b.close();})().catch(e=>{console.error(e);process.exit(1);});
