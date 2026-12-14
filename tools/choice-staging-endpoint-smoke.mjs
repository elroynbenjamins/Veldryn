// Dedicated staging QA account only. Choice writes advance gameplay CAS, but never alter equipment, XP or rewards.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
const base='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const policyVersion='stat-constellation-v2-20261209';
const env=process.env;
const cfg=JSON.parse(readFileSync(new URL('../apps/mobile/eas.json',import.meta.url),'utf8')).build.staging.env;
assert.equal(cfg.EXPO_PUBLIC_SUPABASE_URL,base,'Staging origin mismatch');
assert.equal(env.CHOICE_SMOKE_CONFIRM,'I_UNDERSTAND_STAGING_CHOICE_WRITES');
assert.match(env.ONLINE_SMOKE_ACCOUNT_ID??'',/^[a-f0-9-]{36}$/);
assert.ok(env.ONLINE_SMOKE_EMAIL&&env.ONLINE_SMOKE_PASSWORD&&cfg.EXPO_PUBLIC_SUPABASE_ANON_KEY);
const headers={apikey:cfg.EXPO_PUBLIC_SUPABASE_ANON_KEY,'Content-Type':'application/json'};
const auth=await fetch(base+'/auth/v1/token?grant_type=password',{method:'POST',headers,body:JSON.stringify({email:env.ONLINE_SMOKE_EMAIL,password:env.ONLINE_SMOKE_PASSWORD}),signal:AbortSignal.timeout(20000)});
assert.equal(auth.status,200,'Dedicated QA authentication failed');
const session=await auth.json();assert.equal(session.user?.id,env.ONLINE_SMOKE_ACCOUNT_ID,'Dedicated QA account mismatch');assert.ok(session.access_token);
const version=JSON.parse(readFileSync(new URL('../apps/mobile/app.json',import.meta.url),'utf8')).expo.version;
const authorized={...headers,Authorization:'Bearer '+session.access_token,'x-app-version':version,'x-app-platform':'android'};
const endpoint=base+'/functions/v1/choice-loadouts-staging';
async function call(body,{auth=true,status=200,platform='android'}={}){
 const response=await fetch(endpoint,{method:'POST',headers:auth?{...authorized,'x-app-platform':platform}:headers,body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 assert.equal(response.status,status,'Choice endpoint HTTP '+response.status+' expected '+status);
 const json=await response.json();if(status===200){assert.equal(json.ok,true);assert.match(response.headers.get('cache-control')??'',/no-store/i);}
 return json;
}
async function game(){const response=await fetch(base+'/functions/v1/gameplay',{headers:authorized,signal:AbortSignal.timeout(20000)});assert.equal(response.status,200);const data=await response.json();assert.equal(data.accountId,session.user.id);assert.ok(data.state?.character);return data;}
const before=await game();const char=before.state.character;
assert.ok(Number.isSafeInteger(before.version)&&before.version>=1,'Invalid gameplay revision');
let expectedGameRevision=before.version;
async function verifyGameRevision(increment,label){
 expectedGameRevision+=increment;
 const current=await game();
 assert.equal(current.state.character.id,char.id,'QA character changed: '+label);
 assert.equal(current.version,expectedGameRevision,'Gameplay revision mismatch: '+label);
 for(const key of ['xp','gold','equipment','equipmentInstanceIds','savedLoadouts'])assert.deepEqual(current.state.character[key],char[key],'Gameplay data changed: '+key+' ('+label+')');
}
assert.ok(!before.state.activity,'QA account must be idle');
const read={characterId:char.id,policyVersion};
await call(read,{auth:false,status:401});
await call({...read,characterId:randomUUID()},{status:404});
let view=(await call(read)).view;
assert.equal(view.characterId,char.id);assert.equal(view.classId,char.classId);assert.equal(view.version,policyVersion);assert.equal(view.busy,false);assert.ok(view.level>=2,'QA character requires Combat level >=2');
assert.equal(view.slots[0].allowed,true);
// The second build slot is entitled once the character's own row exists, not
// by a fixed policy: the opening build is created under a single slot so it
// can inherit worn gear, and from the next request the character has both.
// A bare `false` here asserted a precondition that this smoke's own first
// successful run destroys, so it passed once and failed on every run after.
assert.equal(view.slots[1].allowed,view.revision>0,'Second slot follows the stored row, not a fixed policy');
if(!view.slots[0].tree){
 const opts=view.skillOptions,specializationId=opts.specializations.find(s=>s.unlocked)?.id??null;
 const request={...read,requestId:randomUUID(),request:{action:'create',slot:0,expectedRevision:view.revision,name:'Combat',gear:{},skills:{specializationId,capstoneId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[]}}};
 const created=await call(request);assert.equal(created.receiptRevision,view.revision+1);
 await verifyGameRevision(1,'create');
 assert.deepEqual(await call(request),created);
 await verifyGameRevision(0,'create replay');
 view=(await call(read)).view;
 assert.equal(view.revision,created.receiptRevision);
}
// Once entitled, the second slot is seeded and projects its own editable tree,
// independent of the first. Read-only: this smoke never writes to slot 1.
if(view.slots[1].allowed){
 assert.ok(view.slots[1].tree,'An entitled second slot projects its own tree');
 assert.equal(view.slots[1].tree.loadoutSlot,1);
 assert.notEqual(view.activeSlot,1,'Seeding the second slot must never equip it');
}
const tree=view.slots[0].tree;
assert.ok(tree&&tree.nodes.length===108&&tree.pointsAvailable>0,'QA tree must have a free point');
const picked=tree.nodes.filter(n=>n.allocated).map(n=>n.id).sort();
const node=tree.nodes.find(n=>n.canAllocate);
assert.ok(node,'QA tree must have an available node');
const allocate={...read,requestId:randomUUID(),request:{action:'tree_route',slot:0,expectedRevision:view.revision,nodeIds:[node.id]}};
let committed;
try {
 committed=await call(allocate);assert.equal(committed.receiptRevision,view.revision+1);
 await verifyGameRevision(1,'allocation');
 assert.deepEqual(await call(allocate),committed);
 await verifyGameRevision(0,'allocation replay');
 const reopened=(await call(read,{platform:'ios'})).view;
 assert.equal(reopened.revision,committed.receiptRevision);
 assert.deepEqual(reopened.slots[0].tree.nodes.filter(n=>n.allocated).map(n=>n.id).sort(),[...picked,node.id].sort());
 await call({...allocate,requestId:randomUUID()},{status:409});
 await call({...read,requestId:randomUUID(),request:{action:'activate',slot:0,expectedRevision:view.revision}},{status:409});
 await verifyGameRevision(0,'stale allocation and blocked activation');
} finally {
 // Only undo our own allocation, and only if the expected revision and exact
 // selection still match. Never reset a pre-existing tree or overwrite edits.
 const current=(await call(read)).view;
 const ids=current.slots[0].tree.nodes.filter(n=>n.allocated).map(n=>n.id).sort();
 if(current.revision===view.revision+1&&JSON.stringify(ids)===JSON.stringify([...picked,node.id].sort())){
  const refunded=await call({...read,requestId:randomUUID(),request:{action:'tree',slot:0,expectedRevision:current.revision,operation:{kind:'refund',nodeId:node.id}}});
  assert.equal(refunded.receiptRevision,current.revision+1);
  await verifyGameRevision(1,'refund');
  assert.deepEqual((await call(read)).view.slots[0].tree.nodes.filter(n=>n.allocated).map(n=>n.id).sort(),picked);
 }else if(JSON.stringify(ids)!==JSON.stringify(picked)){throw Error('QA tree changed concurrently; manual reconciliation required');}
}
// Read fresh skill options from the authenticated endpoint, not a local
// catalogue. Preserve the existing specialization and every unrelated pick.
const skillView=(await call(read)).view;
const slot=skillView.slots[0],originalSkills=slot.skills,opts=skillView.skillOptions;
assert.ok(originalSkills&&opts,'Saved ability editor is missing');
const changedSkills=structuredClone(originalSkills);
const unused=opts.skills.find(s=>s.unlocked&&!originalSkills.activeSkills.some(a=>a.skillId===s.id));
const alternate=originalSkills.activeSkills.map((a,index)=>({index,skill:opts.skills.find(s=>s.id===a.skillId),current:a.variantId})).find(a=>a.skill?.variants.some(v=>v.unlocked&&v.id!==a.current));
if(unused&&changedSkills.activeSkills.length<opts.activeSlots){
 changedSkills.activeSkills.push({skillId:unused.id,variantId:unused.defaultVariantId});
}else if(alternate){
 changedSkills.activeSkills[alternate.index].variantId=alternate.skill.variants.find(v=>v.unlocked&&v.id!==alternate.current).id;
}else if(unused&&changedSkills.activeSkills.length){
 changedSkills.activeSkills[0]={skillId:unused.id,variantId:unused.defaultVariantId};
}else if(changedSkills.activeSkills.length){
 changedSkills.activeSkills.pop();
}else throw Error('Dedicated QA character needs an unlocked active ability');
const spent=Object.values(originalSkills.talentRanks).reduce((sum,n)=>sum+n,0);
const talent=spent<opts.talentPoints?opts.talents.find(t=>t.unlocked&&(originalSkills.talentRanks[t.id]??0)<t.maxRank&&(!t.prerequisite||(originalSkills.talentRanks[t.prerequisite.id]??0)>=t.prerequisite.rank)):null;
if(talent)changedSkills.talentRanks[talent.id]=(changedSkills.talentRanks[talent.id]??0)+1;
const pickedIds=v=>v.slots[0].tree.nodes.filter(n=>n.allocated).map(n=>n.id).sort();
function same(a,b){
 try{assert.deepEqual(a,b);return true;}catch{return false;}
}
const skillEdit={...read,requestId:randomUUID(),request:{action:'skills',slot:0,expectedRevision:skillView.revision,selected:changedSkills}};
try{
 const saved=await call(skillEdit);
 assert.equal(saved.receiptRevision,skillView.revision+1);
 await verifyGameRevision(1,'skills save');
 assert.deepEqual(await call(skillEdit),saved);
 await verifyGameRevision(0,'skills replay');
 const reopened=(await call(read,{platform:'ios'})).view;
 assert.equal(reopened.revision,saved.receiptRevision);
 assert.deepEqual(reopened.slots[0].skills,changedSkills);
 assert.deepEqual(pickedIds(reopened),pickedIds(skillView));
 assert.deepEqual(reopened.slots[0].gear,slot.gear);
 assert.deepEqual(reopened.slots[0].extras,slot.extras);
 await call({...skillEdit,requestId:randomUUID()},{status:409});
 await verifyGameRevision(0,'stale skills save');
}finally{
 // Restore only our own exact edit, with CAS and independent readback.
 const current=(await call(read)).view;
 if(current.revision===skillView.revision+1&&same(current.slots[0].skills,changedSkills)){
  const restored=await call({...read,requestId:randomUUID(),request:{action:'skills',slot:0,expectedRevision:current.revision,selected:originalSkills}});
  assert.equal(restored.receiptRevision,current.revision+1);
  await verifyGameRevision(1,'skills restoration');
  const reopened=(await call(read)).view;
  assert.deepEqual(reopened.slots[0].skills,originalSkills);
  assert.deepEqual(pickedIds(reopened),pickedIds(skillView));
  assert.deepEqual(reopened.slots[0].gear,slot.gear);
 }else if(!same(current.slots[0].skills,originalSkills))throw Error('QA abilities changed concurrently; manual reconciliation required');
}
console.log(talent?'PASS ability and talent persistence, replay, independent tree/gear, restoration':'PASS ability persistence, replay, independent tree/gear, restoration; talent not exercised (requires free unlocked talent point)');
await verifyGameRevision(0,'final readback');
console.log('PASS authenticated staging creation/reopen, allocation, exact replay, stale revision, iOS read, refund, abilities, exactly-once gameplay revision increments, unchanged gameplay data');
