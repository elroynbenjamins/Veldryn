const {chromium}=require('playwright-core')
require('node:fs').mkdirSync('saves-qa',{recursive:true})
;(async()=>{
 const server=require('child_process').spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'4201',DEMO:'1'},windowsHide:true})
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true})
 try{
 const a=await b.newPage({viewport:{width:1280,height:800}})
 const snap=async(p,n)=>p.screenshot({path:'saves-qa/'+n+'.png'})
 const pause=n=>a.waitForTimeout(n)


 a.setDefaultTimeout(22000)
 a.on("pageerror",e=>{throw e})
 await a.goto('http://127.0.0.1:4201/')
 await a.getByText('Dawnkeeper').click()
 await a.fill('#name','Sera');await a.click('.primary')
 const click=sel=>a.click(sel),key=k=>a.keyboard.press(k),wait=sel=>a.waitForSelector(sel)
 const shot=async n=>{await pause(200);await snap(a,n)}
 const guide=async()=>{await key('j');await click('[data-guide]')}
 await wait('#profile');await pause(770);await shot('square')

 await key('m');await click('[data-go="5"]');await wait('#zone:has-text("Ironwood Forest")');await pause(1300);await shot('brook')
 await key('m');await a.getByText('Light waystone',{exact:false}).first().click()
 await pause(3250);await shot('fordwalk')
 await a.locator('#notices').getByText(/Waystone lit/).waitFor()
 await pause(1200);await shot('raised')
 await click('#talk');await wait('#zone:has-text("Asterfall")');await pause(800)
 await a.reload();await wait('#profile');await key('m');await a.locator('#content').getByText(/Travel to Ironwood/).click()
 await wait('#zone:has-text("Ironwood Forest")');await pause(1400);await shot('shortcut')
 console.log('Lit the stone and traveled both ways after reload')
 }finally{await b.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})