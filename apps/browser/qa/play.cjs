const {chromium}=require('playwright-core')
require('node:fs').mkdirSync('saves-qa',{recursive:true})
;(async()=>{
 const server=require('child_process').spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'4197',DEMO:'1'},windowsHide:true})
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true})
 try{
 const a=await b.newPage({viewport:{width:1280,height:800}})
 const snap=async(p,n)=>p.screenshot({path:'saves-qa/'+n+'.png'})
 const pause=n=>a.waitForTimeout(n)


 a.setDefaultTimeout(22000)
 a.on("pageerror",e=>{throw e})
 await a.goto('http://127.0.0.1:4197/')
 await a.getByText('Dawnkeeper').click()
 await a.fill('#name','Sera');await a.click('.primary')
 const click=sel=>a.click(sel),key=k=>a.keyboard.press(k),wait=sel=>a.waitForSelector(sel)
 const shot=async n=>{await pause(200);await snap(a,n)}
 const guide=async()=>{await key('j');await click('[data-guide]')}
 await wait('#profile');await pause(770);await shot('plaza')
 const start=Date.now()
 await guide();await wait('#zone:has-text("Greenfields")');await pause(660);await shot("fields")
 for(let i=0;i<14;i++){
  await key('j');await wait('[data-guide]')
  const desc=await a.locator('#content article p').first().textContent()
  console.log(desc)
  if(/Smelt/.test(desc)){await click('[data-guide]');break}
  await click('[data-guide]')
  if(/Defeat/.test(desc)){await a.locator('#notices').getByText(/XP/).first().waitFor();await pause(2200);continue}
  await pause(1700);await shot('harvest'+i)
  await a.locator('#notices').getByText(/ XP/).first().waitFor()
  await pause(3000)
 }
 await click('[data-menu="Forge"]');await shot('forge')
 await click('[data-craft="0"]');await click('[data-craft="1"]')
 await key('i');await click('[data-equip="1"]');await pause(500);await shot('pack')
 console.log('equipped', (Date.now()-start)/1000)
 await key('Escape');await guide();await wait('#zone:has-text("Old Mines")');await pause(650);await shot('cave')
 await guide();await wait('#zone:has-text("Sunfall Abbey")');await pause(650);await shot('abbey')
 await guide();await wait('#party');await pause(2200);await key('t')
 for(let i=0;i<6;i++){
  await pause(i===5?5200:2950);await shot('room'+i)
  if(i===5){await pause(9500);await shot('phase')}
  await a.waitForSelector('[data-advance]',{timeout:42000})
  await shot('clear'+i)
  console.log(await a.locator('#content').innerText())
  await click('[data-advance]')
 }
 await wait('[data-action="home"]');await shot('won');await click('[data-action="home"]')
 await wait('#zone:has-text("Asterfall")');await a.reload();await wait('#profile');await key('i');await wait('[data-equip="3"]');console.log("reward persisted") }finally{await b.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
