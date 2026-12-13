const {chromium}=require('playwright-core')
require('node:fs').mkdirSync('saves-qa',{recursive:true})
;(async()=>{
 const server=require('child_process').spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'4198',DEMO:'1'},windowsHide:true})
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true})
 try{
 const a=await b.newPage({viewport:{width:1280,height:800}})
 const snap=async(p,n)=>p.screenshot({path:'saves-qa/'+n+'.png'})
 const pause=n=>a.waitForTimeout(n)


 a.setDefaultTimeout(16000)
 a.on("pageerror",e=>{throw e})
 await a.addInitScript(()=>{
 window.count=0;window.frames=[]
 const orig=AudioContext.prototype.createOscillator
 AudioContext.prototype.createOscillator=function(){window.count++;return orig.call(this)}
 requestAnimationFrame(function tick(t){window.frames.push(t);requestAnimationFrame(tick)})
 })
 await a.goto('http://127.0.0.1:4198/')
 await a.getByText('Dawnkeeper').click()
 await a.fill('#name','Sera');await a.click('.primary')
 const click=sel=>a.click(sel),key=k=>a.keyboard.press(k),wait=sel=>a.waitForSelector(sel)
 const shot=async n=>{await pause(200);await snap(a,n)}
 const guide=async()=>{await key('j');await click('[data-guide]')}
 await wait('#profile');await pause(770);await shot('plaza')
 const start=Date.now()
 await guide();await wait('#zone:has-text("Greenfields")');await pause(660);await shot('fields');await pause(2900);await shot('woods')

 await key('k');await click('[data-menu="Sound"]');await shot('mix')
 await a.locator('[data-mix="0"]').press('Home');await pause(700);await key('Escape')
 console.log(await a.evaluate(()=>[localStorage.mix0,count,frames.length,1000*(frames.length-1)/(frames.at(-1)-frames[0])]))
 await key('i');await click('[data-menu="Mastery"]');await click('[data-action="repeat"]');await pause(340);await shot('repeat');await key('Escape')
 await a.mouse.click(937,476);await pause(4580);await shot('ford')
 await a.getByText(/oak spans/).waitFor();await pause(660);await shot('log');console.log(await a.locator('#notices').innerText())
 await a.mouse.click(920,408);await pause(1400);await shot('across');await a.mouse.click(1074,435);await a.locator('#notices').getByText(/Meadow perch/).waitFor()
 }finally{await b.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})