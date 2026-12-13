import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {World,createPlayer} from './world.js'
const db=new DatabaseSync(process.env.DEMO==='1'?':memory:':new URL('./saves.sqlite',import.meta.url))
db.exec('CREATE TABLE IF NOT EXISTS heroes(token TEXT PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, data TEXT)')
const save=db.prepare('INSERT OR REPLACE INTO heroes VALUES(?,?,?)')
const clients=new Map()
const world=new World((event,id)=>{
 const msg=JSON.stringify(event)+'\n'
 for(const {res,p} of clients.values())if(!id||p.id===id)res.write(msg)
})
function persist(token,p){
 const data=Object.fromEntries(Object.keys(createPlayer()).map(k=>[k,p[k]]))

 data.cds=p.cds.map(t=>Math.max(0,t-world.time))
 if(data.z===5)Object.assign(data,{z:4,x:567,y:653})
 if(!data.hp)Object.assign(data,{hp:100,z:0,x:748,y:535})
 save.run(token,p.name,JSON.stringify(data))
}
setInterval(()=>{
 world.step()
 const zones=new Map()
 for(const [token,{res,p}] of clients){
  if(!res.writableNeedDrain){
   const room=world.instances.get(p.id)
   if(!room&&!zones.has(p.z))zones.set(p.z,JSON.stringify(world.snapshot(p.z))+'\n')
   res.write(room?JSON.stringify(room.snapshot())+'\n':zones.get(p.z))
  }
  if(world.time%30===0)persist(token,p)
 }
},50)
const types={html:'text/html',js:'text/javascript',css:'text/css',webp:'image/webp'}
const port=Number(process.env.PORT||4173)
createServer(async(req,res)=>{
 const fail=(msg,status=400)=>{res.writeHead(status);res.end(msg)}
 try{
  if(req.method==='GET'){
   const file=req.url==='/'?'index.html':req.url.slice(1)
   if(!/^(art\/)?[a-z0-9_-]+\.(js|css|html|webp)$/.test(file))return fail('Missing',404)
   const buf=readFileSync(new URL('public/'+file,import.meta.url))
   res.writeHead(200,{'Content-Type':types[file.split('.').pop()]});return res.end(buf)
  }
  if(req.method!=='POST'||req.headers.origin!=='http://127.0.0.1:'+port||req.headers['content-type']!=='application/json')return fail('Invalid origin',403)
  let body=''
  for await(const part of req){body+=part;if(body.length>2048)return fail('Too long')}
  const a=JSON.parse(body)
  let token=req.headers.authorization
  if(req.url==='/join'){
   let p
   if(token){
    const row=db.prepare('SELECT data FROM heroes WHERE token=?').get(token)
    if(!row)return fail('Unknown traveller',401)
    const old=clients.get(token)
    p=old?.p||JSON.parse(row.data)
    if(!old){
     p={...createPlayer(p.name,p.job,p.id),...p}
     p.cds=(p.cds||[]).map(t=>t+world.time)
     if(!world.valid(p,p.x,p.y))world.travel(p,p.z)
    }
    p.focus??=100;p.cds??=[];p.auto??=[true,true,true];p.seen??=1
    p.patrol??=Math.min(p.kills,3);p.elderQuest??=0;p.herbal??=0
    old?.res.end()
   }else{
    if(!/^[a-zA-Z0-9 ]{2,16}$/.test(a.name)||typeof a.name!=='string'||a.name.trim().length<2||![0,1,2,3].includes(a.job))return fail('Use 2–16 letters or numbers.')
    if(db.prepare('SELECT 1 FROM heroes WHERE name=?').get(a.name.trim()))return fail('Name in use. Try another.')
    token=randomUUID();p=createPlayer(a.name.trim(),a.job,randomUUID());p.x+=((clients.size%3)*110);persist(token,p)
   }
   world.stop(p);world.players.set(p.id,p);clients.set(token,{p,res})
   res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'})
   res.write(JSON.stringify({token,id:p.id})+'\n')
   res.on('close',()=>{
    if(clients.get(token)?.res!==res)return
    persist(token,p);world.instances.delete(p.id);clients.delete(token);world.players.delete(p.id)
    for(const o of world.objects)o.hits?.delete(p.id)
   })
   return
  }
  const client=clients.get(token)
  if(req.url!=='/act'||!client)return fail('Join first',401)
  if(client.time!==world.time){client.time=world.time;client.count=0}
  if(++client.count<=5){
   world.act(client.p,a)
   if(a.kind==='advance')persist(token,client.p)
   if(a.kind==='buy'){
    db.exec('BEGIN')
    try{for(const [key,c] of clients)persist(key,c.p);db.exec('COMMIT')}
    catch(e){db.exec('ROLLBACK');throw e}
   }
  }
  res.end()
 }catch{if(!res.headersSent)fail('Invalid request');else res.end()}
}).listen(port,'127.0.0.1',()=>console.log('Veldryn • http://127.0.0.1:'+port))
