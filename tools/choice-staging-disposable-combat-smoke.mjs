// Isolated Staging account. Credentials live only in GitHub Environment secrets.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {api,projectKeys,project,backend} from './online-context.mjs';

assert.equal(project,'iqfmmpvwanvvmxcftfxw');
assert.equal(process.env.CHOICE_SMOKE_CONFIRM,'I_UNDERSTAND_STAGING_CHOICE_WRITES');
const email='veldryn-codex-qa-20261211@example.invalid';
const password=process.env.CODEX_STAGING_PASSWORD;
assert.ok(password&&password.length>=32);
const priorQa=process.env.ONLINE_SMOKE_ACCOUNT_ID;
assert.match(priorQa??'',/^[a-f0-9-]{36}$/);
const keys=projectKeys();
const version=JSON.parse(readFileSync(new URL('../apps/mobile/app.json',import.meta.url),'utf8')).expo.version;
const origin=`https://${project}.supabase.co`;
function secrets(...items){
 execFileSync('supabase',['secrets','set',...items,'--project-ref',project,'--yes'],{cwd:backend+'/supabase',env:process.env,stdio:'ignore'});
}
function deployChoice(){
 execFileSync('supabase',['functions','deploy','choice-loadouts-staging','--project-ref',project,'--yes'],{cwd:backend+'/supabase',env:process.env,stdio:'ignore'});
}
function deployGameplay(){
 execFileSync('supabase',['functions','deploy','gameplay','--project-ref',project,'--yes'],{cwd:backend+'/supabase',env:process.env,stdio:'ignore'});
}
async function request(path,method='GET',body,token=keys.service,key=keys.service){
 const response=await fetch(origin+path,{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json','x-app-version':version,'x-app-platform':'android'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 const raw=await response.text();let data;try{data=JSON.parse(raw);}catch{data={error:raw.slice(0,200)}}
 return {status:response.status,ok:response.ok,data};
}
function expect(result,label){assert.ok(result.ok,`${label}: HTTP ${result.status} ${JSON.stringify(result.data).slice(0,250)}`);return result.data;}
function command(type,args,version,requestId=randomUUID()){return {requestId,expectedVersion:version,command:{type,...(args?{args}:{})}};}
let token,accountId,characterId,choiceDeploymentConfirmed=false,choiceDeploymentStarted=false,combatFlagsChanged=false;
try{
 const created=await api('/auth/v1/admin/users',keys.service,{method:'POST',body:{email,password,email_confirm:true}});
 if(!created.ok)assert.equal(created.status,422,'Create confirmed QA user');
 const session=expect(await request('/auth/v1/token?grant_type=password','POST',{email,password},keys.anon,keys.anon),'QA login');
 accountId=session.user.id;token=session.access_token;
 assert.match(accountId,/^[a-f0-9-]{36}$/);
 let game=expect(await request('/functions/v1/gameplay','GET',undefined,token,keys.anon),'Initial gameplay');
 if(!game.state.character){
  game=expect(await request('/functions/v1/gameplay','POST',command('create',{name:'Release Probe',classId:'WAYFINDER'},game.version),token,keys.anon),'Create QA character');
 }
 characterId=game.state.character.id;
 assert.equal(game.state.character.classId,'WAYFINDER');
 console.log('PASS isolated Staging account and character created; account',accountId,'character',characterId);
 // Stat tree points are funded by COMBINED class-combat skill XP, not by
 // character XP: the level-2 floor on that curve is 1000, summed across the
 // class's skills. The fixture used to give each skill 200, so a two-skill
 // class reached 400 and the tree stayed at level 1 with zero points, while
 // the character itself read level 2. Any row already holding a node then
 // failed its budget check on every later read and answered 503.
 // Level 10, because the two budgets are funded from different pools and both
 // have to be real here: stat tree points come from COMBINED class-combat
 // skill XP, while active skill unlocks come from character level. The old
 // fixture gave each skill 200 for a nominal level 2, so a two-skill class
 // summed to 400, the tree stayed level 1 with no points at all, and no
 // class skill was unlocked yet -- nothing for the compact compiler to
 // compile. At level 10 both curves happen to meet on the same total and four
 // of the WAYFINDER actives are unlocked.
 const FIXTURE_LEVEL=10,FIXTURE_TOTAL_XP=118272; // characterTotalXpAtLevel(10) === combatTotalXpForLevelV2(10)
 const combinedClassXp=c=>(c.classSkills??[]).reduce((sum,s)=>sum+Math.max(0,s.xp??0),0);
 if(game.state.character.level<FIXTURE_LEVEL||combinedClassXp(game.state.character)<FIXTURE_TOTAL_XP){
  // This is a dedicated fixture: update both authoritative relational and
  // gameplay snapshots consistently so the tree has earned points.
  const state=structuredClone(game.state);
  const skills=state.character.classSkills??[];
  assert.ok(skills.length>=1,'QA class must have class skills to fund the tree');
  const each=Math.ceil(FIXTURE_TOTAL_XP/skills.length);
  state.character.xp=FIXTURE_TOTAL_XP;state.character.level=FIXTURE_LEVEL;
  state.character.classSkills=skills.map(skill=>({...skill,xp:each,level:FIXTURE_LEVEL}));
  expect(await request(`/rest/v1/characters?id=eq.${characterId}`,'PATCH',{xp:FIXTURE_TOTAL_XP,level:FIXTURE_LEVEL}),'Set fixture relational level');
  expect(await request(`/rest/v1/online_game_states?account_id=eq.${accountId}`,'PATCH',{state,revision:game.version+1}),'Set fixture gameplay level');
  game=expect(await request('/functions/v1/gameplay','GET',undefined,token,keys.anon),'Reload leveled fixture');
  assert.equal(game.state.character.level,FIXTURE_LEVEL);assert.equal(game.state.character.xp,FIXTURE_TOTAL_XP);
  assert.ok(combinedClassXp(game.state.character)>=FIXTURE_TOTAL_XP,'Fixture must fund the stat tree');
 }
 // Clear previous fixture activity before setting up the initial build.
 // This run verifies deferred edits only after starting a known ordinary hunt.
 if(game.state.activity){
  const idle=structuredClone(game.state);idle.activity=null;
  expect(await request(`/rest/v1/online_game_states?account_id=eq.${accountId}`,'PATCH',{state:idle,revision:game.version+1}),'Clear leftover activity');
  game=expect(await request('/functions/v1/gameplay','GET',undefined,token,keys.anon),'Reload idle fixture');
  assert.equal(game.state.activity,null,'Fixture must be idle before editing its build');
 }
 // Use the choice bundle built from the same commit, rather than a stale
 // previously deployed endpoint that cannot advertise the deferred capability.
 choiceDeploymentStarted=true;
 secrets('VELDRYN_STAGING_CHOICE_SAVE_ENABLED=false');
 deployChoice();choiceDeploymentConfirmed=true;
 secrets(`VELDRYN_STAGING_CHOICE_ACCOUNT_IDS=${accountId}`,'VELDRYN_STAGING_CHOICE_SAVE_ENABLED=true');
 const choicePath='/functions/v1/choice-loadouts-staging';
 const read={characterId,policyVersion:'stat-constellation-v2-20261209'};
 const choice=async(body,status=200)=>{
  const result=await request(choicePath,'POST',body,token,keys.anon);
  assert.equal(result.status,status,`Choice ${body.request?.action??'read'}: ${JSON.stringify(result.data).slice(0,250)}`);
  return result.data;
 };
 let view=(await choice(read)).view;
 if(!view.slots[0].tree){
  const spec=view.skillOptions.specializations.find(s=>s.unlocked)?.id??null;
  const create={...read,requestId:randomUUID(),request:{action:'create',slot:0,expectedRevision:view.revision,name:'Combat',gear:{},skills:{specializationId:spec,capstoneId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[]}}};
  const saved=await choice(create);assert.deepEqual(await choice(create),saved);
  view=(await choice(read)).view;
 }
 if(view.slots[0].tree.pointsSpent===0){
  assert.ok(view.slots[0].tree.pointsAvailable>0,'QA level must have a Stat Tree point');
  const node=view.slots[0].tree.nodes.find(n=>n.canAllocate);assert.ok(node);
  const allocate={...read,requestId:randomUUID(),request:{action:'tree_route',slot:0,expectedRevision:view.revision,nodeIds:[node.id]}};
  const saved=await choice(allocate);assert.deepEqual(await choice(allocate),saved);
  view=(await choice(read)).view;
 }
 assert.equal(view.slots[0].tree.pointsSpent,1);
 // There must be something for the compact compiler to compile, or enabling
 // the skill authority below would prove nothing. Vacant slots are only
 // filled when a build is activated, and this one was activated before it had
 // any unlocked skill, so fill them explicitly rather than re-activating.
 if(view.slots[0].skills.activeSkills.length===0){
  const opts=view.skillOptions;
  const unlocked=opts.skills.filter(x=>x.unlocked&&x.variants.some(v=>v.id===x.defaultVariantId&&v.unlocked));
  assert.ok(unlocked.length>0,`QA level ${game.state.character.level} unlocks no active skill`);
  // The build was created before the fixture raised the level, so it also
  // still carries the null specialization that level 2 required and level 10
  // forbids. Fill both or the save fails validation.
  const spec=view.slots[0].skills.specializationId??opts.specializations.find(x=>x.unlocked)?.id??null;
  const selected={...view.slots[0].skills,specializationId:spec,
   activeSkills:unlocked.slice(0,opts.activeSlots).map(x=>({skillId:x.id,variantId:x.defaultVariantId}))};
  const save={...read,requestId:randomUUID(),request:{action:'skills',slot:0,expectedRevision:view.revision,selected}};
  const saved=await choice(save);assert.deepEqual(await choice(save),saved);
  view=(await choice(read)).view;
 }
 assert.ok(view.slots[0].skills.activeSkills.length>0,'Activated build has no active skills to execute');
 if(view.activeSlot!==0){
  const activate={...read,requestId:randomUUID(),request:{action:'activate',slot:0,expectedRevision:view.revision}};
  const saved=await choice(activate);assert.deepEqual(await choice(activate),saved);
  view=(await choice(read)).view;assert.equal(view.activeSlot,0);
 }
 // Normalize just this disposable QA build to an uninvested baseline so
 // the later talent edit has one known numerical delta. Never touch other accounts.
 if(Object.keys(view.slots[0].skills.talentRanks).length||view.slots[0].skills.signaturePassiveIds.length){
  const selected={...view.slots[0].skills,talentRanks:{},signaturePassiveIds:[]};
  const reset={...read,requestId:randomUUID(),request:{action:'skills',slot:0,expectedRevision:view.revision,selected}};
  const saved=await choice(reset);assert.deepEqual(await choice(reset),saved);
  view=(await choice(read)).view;
 }
 console.log('PASS saved tree and skills activated on isolated account');
 // COMPACT_SKILL_TREE_AUTHORITY is what makes saved skills actually execute in
 // the solo hunt rather than merely be stored, and it is the activation the
 // production deploy gate asks to see verified here. The edge refuses to boot
 // with the skill authority on unless REGIONAL_STAT_TREE_ACTIVE_FROM_MS is a
 // positive timestamp, because that is the value it reads for the skill
 // cutover, so set it alongside without enabling regional stat authority.
 const activeFrom=Date.now()-1000;
 combatFlagsChanged=true;
 secrets('SOLO_STAT_TREE_AUTHORITY=true',`SOLO_STAT_TREE_ACTIVE_FROM_MS=${activeFrom}`,
  'COMPACT_SKILL_TREE_AUTHORITY=true',`REGIONAL_STAT_TREE_ACTIVE_FROM_MS=${activeFrom}`);
 deployGameplay(); // Edge reads authority flags at module startup.
 let projected;
 for(let n=0;n<4;n++){
  await new Promise(resolve=>setTimeout(resolve,2000));
  projected=expect(await request('/functions/v1/gameplay','GET',undefined,token,keys.anon),'Projected gameplay');
  if(projected.confirmedTreeV2)break;
 }
 assert.ok(projected.confirmedTreeV2,'Hosted gameplay omitted active saved tree');
 assert.equal(projected.confirmedTreeV2.buildRevision,view.revision);
 assert.ok(Object.values(projected.confirmedTreeV2.effects).some(value=>value>0),'Active tree has no derived effect');
 const started=expect(await request('/functions/v1/gameplay','POST',command('start',{kind:'combat',id:'MOSS_RAT'},projected.version),token,keys.anon),'Start saved-tree hunt');
 assert.equal(started.state.activity.kind,'combat');
 assert.equal(started.state.activity.soloHuntTreeV2?.buildRevision,view.revision,'Hunt did not freeze saved build revision');
 // Saved skills must reach combat, not just storage: the encounter freezes a
 // compiled compact profile, and an ability the compact engine cannot express
 // is reported in unresolved rather than silently dropped. An empty
 // unresolved list is the combat-effect parity the production gate wants.
 const compact=started.state.activity.soloHuntTreeV2?.compactSkills;
 assert.ok(compact,'Hunt froze no compiled skill profile while the skill authority was on');
 assert.equal(compact.classId,game.state.character.classId);
 assert.ok(Array.isArray(compact.direct)&&compact.direct.length>0,'No saved skill compiled into an executable form');
 assert.deepEqual(compact.unresolved,[],'Compact engine could not express every saved ability');
 assert.ok(compact.selectedIds.length>=view.slots[0].skills.activeSkills.length,'Compiled profile dropped saved abilities');
 const inHunt=(await choice(read)).view;
 assert.equal(inHunt.busyReason,'combat');assert.equal(inHunt.deferredSkillEdit,true);
 const initialSkills=inHunt.slots[0].skills;
 const talent=inHunt.skillOptions.talents.find(t=>t.id==='v2:passive:wayfinder:eagle_eye'&&t.unlocked&&!t.prerequisite);
 assert.ok(talent,'Fixture needs the unlocked authored Eagle Eye talent');
 assert.deepEqual(initialSkills.talentRanks,{});
 const talentRanks={[talent.id]:1};
 const edit={...read,requestId:randomUUID(),request:{action:'skills',slot:0,expectedRevision:inHunt.revision,selected:{...initialSkills,talentRanks,signaturePassiveIds:[]}}};
 const saved=await choice(edit);
 assert.deepEqual(await choice(edit),saved,'Deferred skill save replay');
 assert.equal(saved.receiptRevision,inHunt.revision+1);
 assert.equal(saved.view.activeSlot,0);
 assert.deepEqual(saved.view.slots[0].skills.talentRanks,talentRanks);
 const stillHunting=expect(await request('/functions/v1/gameplay','GET',undefined,token,keys.anon),'Read frozen hunt after skill save');
 assert.deepEqual(stillHunting.state.activity.soloHuntTreeV2?.compactSkills,compact,'Current hunt must not change its frozen skills');
 const busy=await choice({...read,requestId:randomUUID(),request:{action:'activate',slot:0,expectedRevision:saved.view.revision}},409);
 assert.equal(busy.ok,false);
 await new Promise(resolve=>setTimeout(resolve,35000));
 const claim=command('claim',undefined,stillHunting.version);
 const first=expect(await request('/functions/v1/gameplay','POST',claim,token,keys.anon),'Claim saved-tree hunt');
 const replay=expect(await request('/functions/v1/gameplay','POST',claim,token,keys.anon),'Replay hunt claim');
 assert.deepEqual(replay,first,'Claim reward duplicated on retry');
 assert.ok(first.reward?.kills>0,'No combat outcome to verify');
 const stopped=expect(await request('/functions/v1/gameplay','POST',command('stop',undefined,first.version),token,keys.anon),'Stop original hunt after claim');
 const nextHunt=expect(await request('/functions/v1/gameplay','POST',command('start',{kind:'combat',id:'MOSS_RAT'},stopped.version),token,keys.anon),'Start next hunt with deferred build');
 assert.equal(nextHunt.state.activity.soloHuntTreeV2?.buildRevision,saved.view.revision,'New hunt must freeze latest saved build');
 const nextCompact=nextHunt.state.activity.soloHuntTreeV2?.compactSkills;
 assert.ok(nextCompact,'Next hunt must compile saved skills');
 assert.deepEqual(nextCompact.selectedIds,compact.selectedIds,'Only the talent was edited');
 assert.ok(Math.abs((nextCompact.statBonus?.accuracy??0)-(compact.statBonus?.accuracy??0)-28/1400)<1e-8,'Eagle Eye rank 1 must alter actual frozen combat accuracy by two percentage points');
 assert.ok(!nextHunt.state.activity.soloHuntTreeV2?.omittedEffects?.includes('passive:'+talent.id),'Eagle Eye must not be omitted');
 console.log('PASS hosted deferred talent save, frozen original hunt, blocked switching, reward replay and new hunt revision');
}finally{
 // Each restore step stands alone: a failed gameplay redeploy must not skip
 // putting the QA allowlist back, and the reason is worth keeping.
 try{
  if(combatFlagsChanged){secrets('SOLO_STAT_TREE_AUTHORITY=false','COMPACT_SKILL_TREE_AUTHORITY=false');deployGameplay();}
 }catch(error){console.error('FAILED to restore Staging combat flags or gameplay deployment:',error?.message??error);process.exitCode=1;}
 try{
  if(choiceDeploymentStarted)secrets(`VELDRYN_STAGING_CHOICE_ACCOUNT_IDS=${priorQa}`,'VELDRYN_STAGING_CHOICE_SAVE_ENABLED='+String(choiceDeploymentConfirmed));
 }catch(error){console.error('FAILED to restore the Staging choice allowlist:',error?.message??error);process.exitCode=1;}
 if(accountId)console.log('Retained dedicated Staging QA account',accountId,'for reproducible follow-up testing; password remains in the GitHub Environment secret.');
}
