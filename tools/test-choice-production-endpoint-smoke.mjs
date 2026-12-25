// Completely offline exercise of the real smoke script, including restoration.
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
const routingSource=readFileSync(new URL('../apps/mobile/src/core/activity-loadout-routing.ts',import.meta.url),'utf8');
const mappingSource=readFileSync(new URL('../backend/review/choice-loadout-activity-mapping.ts',import.meta.url),'utf8');
const releasedCategories=routingSource.split('\n').find(line=>line.startsWith('export const ACTIVITY_LOADOUT_ROUTE_CATEGORIES:'))?.match(/'[^']+'/g)??[];
assert.equal(releasedCategories.length,9,'Released activity category count changed');
assert.ok(mappingSource.includes('bindings.length>ACTIVITY_LOADOUT_ROUTE_CATEGORIES.length'),'Server binding cap must match every released category');
const base='https://nyjwigipamnvpdvpauuv.supabase.co';
const A='11111111-1111-4111-8111-111111111111',C='22222222-2222-4222-8222-222222222222';
const root=mkdtempSync(path.join(tmpdir(),'choice-prod-smoke-'));
try{
 const app=path.join(root,'apps/mobile'),tools=path.join(root,'tools');
 mkdirSync(app,{recursive:true});mkdirSync(tools,{recursive:true});
 writeFileSync(path.join(app,'eas.json'),JSON.stringify({build:{production:{env:{EXPO_PUBLIC_SUPABASE_URL:base,EXPO_PUBLIC_SUPABASE_ANON_KEY:'fake-public-key'}}}}));
 writeFileSync(path.join(app,'app.json'),JSON.stringify({expo:{version:'2.0.1'}}));
 const script=path.join(tools,'choice-production-endpoint-smoke.mjs'),mock=path.join(root,'mock.mjs'),audit=path.join(root,'audit.json');
 copyFileSync(fileURLToPath(new URL('./choice-production-endpoint-smoke.mjs',import.meta.url)),script);
 writeFileSync(mock,`
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const base=${JSON.stringify(base)},A=${JSON.stringify(A)},C=${JSON.stringify(C)};
const scenario=process.env.MOCK_SCENARIO;
const version='stat-constellation-v2-20261209';
const options={specializations:[],skills:[{id:'skill-one',unlocked:true,defaultVariantId:'v1',variants:[{id:'v1',unlocked:true}]}],activeSlots:2,talentPoints:0,talents:[]};
const initialSkills={specializationId:null,capstoneId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[]};
const tree={nodes:Array.from({length:108},(_,i)=>({id:'node-'+i,allocated:false,canAllocate:i===0})),pointsAvailable:1};
const view={characterId:C,classId:'BASTION',version,revision:0,level:2,busy:false,slots:[{allowed:true,tree:null,gear:{},skills:null,extras:null},{allowed:false}],skillOptions:options};
const requests=[],mutations=[],receipts=new Map();
const game={accountId:A,version:5,state:{activity:null,character:{id:scenario==='wrong-character'?'another-character':C,classId:'BASTION',xp:5,gold:7,equipment:{},equipmentInstanceIds:{},savedLoadouts:[]}}};
const respond=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
globalThis.fetch=async(url,init={})=>{
 assert.equal(typeof url,'string');assert.ok(url.startsWith(base+'/'),'Unexpected network origin');
 requests.push(url.slice(base.length));
 if(url===base+'/auth/v1/token?grant_type=password'){
  assert.deepEqual(JSON.parse(init.body),{email:'qa@example.invalid',password:'fake-password'});
  return respond({user:{id:scenario==='wrong-account'?'another-account':A},access_token:'fake-token'});
 }
 if(url===base+'/functions/v1/gameplay'){assert.equal(init.headers.Authorization,'Bearer fake-token');return respond(game);}
 assert.equal(url,base+'/functions/v1/choice-loadouts');
 if(!init.headers.Authorization)return respond({ok:false},401);
 assert.equal(init.headers.Authorization,'Bearer fake-token');
 const body=JSON.parse(init.body);
 if(body.characterId!==C)return respond({ok:false},404);
 if(!body.request)return respond({ok:true,view:structuredClone(view)});
 if(receipts.has(body.requestId))return respond(receipts.get(body.requestId));
 const req=body.request;
 if(req.expectedRevision!==view.revision)return respond({ok:false},409);
 mutations.push(req.action);
 const slot=view.slots[0];
 switch(req.action){
  case 'create':assert.equal(slot.tree,null);slot.tree=structuredClone(tree);slot.skills=structuredClone(req.skills);break;
  case 'tree_route':assert.deepEqual(req.nodeIds,['node-0']);slot.tree.nodes[0].allocated=true;slot.tree.pointsAvailable=0;break;
  case 'tree':assert.deepEqual(req.operation,{kind:'refund',nodeId:'node-0'});slot.tree.nodes[0].allocated=false;slot.tree.pointsAvailable=1;break;
  case 'skills':slot.skills=structuredClone(req.selected);break;
  case 'activate':view.activeSlot=req.slot;break;
  default:throw Error('Unexpected mutation');
 }
 view.revision++;
 const receipt={ok:true,receiptRevision:view.revision,view:structuredClone(view)};
 receipts.set(body.requestId,receipt);return respond(receipt);
};
process.on('exit',()=>writeFileSync(process.env.MOCK_AUDIT,JSON.stringify({requests,mutations,view,initialSkills,receiptCount:receipts.size})));
`);
 const run=(mode,scenario='normal',patch={})=>{
  rmSync(audit,{force:true});
  const result=spawnSync(process.execPath,['--import',pathToFileURL(mock).href,script],{encoding:'utf8',env:{...process.env,CHOICE_PROD_SMOKE_MODE:mode,CHOICE_PROD_QA_ACCOUNT_ID:A,CHOICE_PROD_QA_CHARACTER_ID:C,CHOICE_PROD_QA_EMAIL:'qa@example.invalid',CHOICE_PROD_QA_PASSWORD:'fake-password',MOCK_SCENARIO:scenario,MOCK_AUDIT:audit,...patch}});
  return {result,audit:JSON.parse(readFileSync(audit,'utf8'))};
 };
 let x=run('READ_ONLY');assert.equal(x.result.status,0,x.result.stderr);assert.deepEqual(x.audit.mutations,[]);assert.equal(x.audit.receiptCount,0);assert.match(x.result.stdout,/no choice mutations requested/);
 x=run('I_UNDERSTAND_PRODUCTION_QA_CHOICE_WRITES');assert.equal(x.result.status,0,x.result.stderr);
 assert.deepEqual(x.audit.mutations,['create','tree_route','activate','tree','skills','skills']);
 assert.equal(x.audit.receiptCount,6);assert.equal(x.audit.view.revision,6);
 assert.equal(x.audit.view.slots[0].tree.pointsAvailable,1);
 assert.ok(x.audit.view.slots[0].tree.nodes.every(n=>!n.allocated));
 assert.deepEqual(x.audit.view.slots[0].skills,x.audit.initialSkills);
 for(const [mode,scenario,patch,requestCount] of [['', 'normal',{},0],['READ_ONLY','normal',{CHOICE_PROD_QA_CHARACTER_ID:'bad'},0],['READ_ONLY','wrong-account',{},1],['READ_ONLY','wrong-character',{},2]]){
  x=run(mode,scenario,patch);assert.notEqual(x.result.status,0);assert.equal(x.audit.requests.length,requestCount);assert.deepEqual(x.audit.mutations,[]);
 }
 console.log('PASS offline production smoke: read-only, exact write/replay/refund/skill restoration, and fail-closed account/character/mode checks.');
}finally{rmSync(root,{recursive:true,force:true});}
