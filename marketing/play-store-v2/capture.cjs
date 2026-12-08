// Captures a real in-game screen from the Expo web dev fixture at phone width.
// Usage: node capture.cjs <url> <out.png> [cssWidth=432] [cssHeight=936]
const path=require('node:path');
const runtime=process.env.VELDRYN_ART_NODE_MODULES||'C:/Users/elroy/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const {chromium}=require(path.join(runtime,'playwright'));
(async()=>{
 const [url,out,w='432',h='936']=process.argv.slice(2);
 let browser;try{browser=await chromium.launch();}catch{browser=await chromium.launch({channel:'msedge'});}
 const page=await browser.newPage({viewport:{width:+w,height:+h},deviceScaleFactor:2.5});
 await page.goto(url,{waitUntil:'networkidle',timeout:240000});
 await page.waitForTimeout(+(process.env.CAPTURE_WAIT_MS||4000));
 await page.screenshot({path:out});
 await browser.close();console.log('saved',out);
})().catch(e=>{console.error(e);process.exit(1);});
