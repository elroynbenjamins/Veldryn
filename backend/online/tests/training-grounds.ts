import assert from 'node:assert/strict';
import {trainingGroundsHandler,runTrainingGrounds,readTrainingOptions,applyTrainingHypotheticalStats,type TrainingServices} from '../training-grounds';
import {DEFAULT_TRAINING_CONFIG,parseTrainingConfig,trainingComparable,ZERO_TRAINING_STATS} from '../../../apps/mobile/src/core/training-grounds';
import {TRAINING_COPY,TRAINING_COPY_KEYS,trainingText} from '../../../apps/mobile/src/i18n/training-grounds';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {noviceItemId,noviceSetFor} from '../../../apps/mobile/src/content/novice-sets';
import {SKILLS_V2} from '../../src/server/combat/v2/skill-catalog';
import {launchPlayer} from '../../src/server/combat/content/launch-combat';
import {CONSTELLATION_POLICY_VERSION_V2} from '../../src/server/combat/v2/stat-tree-constellation-authority';
const account='00000001-1111-4111-8111-111111111111',characterId='00000002-1111-4111-8111-111111111111';
const state=createCharacter(newGame(0),'HEXWEAVER','Synthetic');state.character!.id=characterId;state.character!.level=25;state.character!.xp=characterTotalXpAtLevel(25);
state.character!.equipment=Object.fromEntries(noviceSetFor('HEXWEAVER').slots.map(slot=>[slot,noviceItemId('HEXWEAVER',slot)]));
state.account.longTermAccountScopeId=account;state.bank.stacks.push({itemId:'VIGOR_TONIC',quantity:1});
let reads=0,trees=0;const services:TrainingServices={authenticate:async token=>token==='valid'?account:null,readSaved:async id=>{reads++;assert.equal(id,account);return {accountId:account,characterId,revision:7,state};},readTree:async args=>{trees++;assert.deepEqual(args,{p_account_id:account,p_character_id:characterId,p_expected_version:7});return {accountId:account,characterId,gameRevision:7,buildRevision:1,classId:'HEXWEAVER',characterLevel:25,policyVersion:CONSTELLATION_POLICY_VERSION_V2,nodes:[],slotEmpty:false,skills:{specializationId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null}};},now:()=>1800000000000,authorityFromMs:1,keystonesEnabled:false};
const snapshot=JSON.stringify(state);
const call=(handler:ReturnType<typeof trainingGroundsHandler>,body:unknown,token='valid',path='/functions/v1/training-grounds/v1/run',method='POST')=>handler(new Request('https://isolated.supabase.co'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})}));
const enabled=trainingGroundsHandler(services,true,new Set([account]));
(async()=>{
 assert.equal(parseTrainingConfig({...DEFAULT_TRAINING_CONFIG,duration:121}),null);
 assert.equal(parseTrainingConfig({...DEFAULT_TRAINING_CONFIG,actor:{hp:99999}}),null);
 assert.ok(parseTrainingConfig({...DEFAULT_TRAINING_CONFIG,mode:'support'}));
 assert.equal(parseTrainingConfig({...DEFAULT_TRAINING_CONFIG,build:{kind:'hypothetical',skills:null,stats:{...ZERO_TRAINING_STATS,attack:999}}}),null);
 assert.equal(parseTrainingConfig({...DEFAULT_TRAINING_CONFIG,build:{kind:'saved',skills:null,stats:{...ZERO_TRAINING_STATS,attack:20}}}),null);
 assert.equal((await call(trainingGroundsHandler(services,false,new Set([account])),{})).status,404);
 assert.equal((await call(trainingGroundsHandler(services,true,new Set(['other'])),{})).status,403);
 assert.equal((await call(enabled,{},'forged')).status,403);assert.equal(reads,0);
 assert.equal((await call(enabled,{characterId,config:DEFAULT_TRAINING_CONFIG},'valid','/functions/v1/training-grounds/v1/claim')).status,404);
 assert.equal((await call(enabled,{characterId,config:{...DEFAULT_TRAINING_CONFIG,stats:{attack:999999}}})).status,400);assert.equal(reads,0);
 const config={...DEFAULT_TRAINING_CONFIG,duration:30 as const,hp:1000000 as const,armor:0 as const};
 let res=await call(enabled,{characterId,config});assert.equal(res.status,200,JSON.stringify(await res.clone().json()));const a=await res.json();
 assert.equal(a.version,'training-grounds-v1');assert.equal(a.skillMode,'selected');assert.ok(a.skills.length>0&&a.skills.length<=3);assert.ok(a.damage>0);assert.ok(a.dps>0);assert.equal(a.durationMs,30000);assert.equal(a.damageTaken,0,'passive dummy does not injure hero');
 const repeat=await runTrainingGrounds(services,account,characterId,config);assert.deepEqual(a,repeat);
 const tonic=await runTrainingGrounds(services,account,characterId,{...config,tonicId:'VIGOR_TONIC'});assert.ok(tonic.damage>=a.damage);assert.equal(trainingComparable(a,tonic),true);
 await assert.rejects(runTrainingGrounds(services,account,characterId,{...config,tonicId:'OATH_VIGOR_TONIC'}),/not_owned/);
 const ward=await runTrainingGrounds(services,account,characterId,{...config,ward:50});assert.ok(ward.damage<a.damage,'actual magical Ward changes damage');
 const survival=await runTrainingGrounds(services,account,characterId,{...config,mode:'survival',attack:1000,interval:1000,damageType:'fire'});assert.ok(survival.damageTaken>0);assert.ok(survival.durationMs<=30000);assert.equal(trainingComparable(a,survival),false);
 assert.equal((await call(enabled,{characterId:'other',config})).status,400);
 // Actual editable choices are derived from canonical current class/level and
 // the saved selection row, not an arbitrary engine actor payload.
 const optsResponse=await call(enabled,{characterId},'valid','/functions/v1/training-grounds/v1/options');assert.equal(optsResponse.status,200);const opts=await optsResponse.json();assert.equal(opts.slots,3);assert.equal(opts.canEditSkills,true);assert.equal(opts.skills.length,4);assert.equal(opts.selectedSkills.length,3);
 const chosen=opts.skills.slice(1,4).map((s:any)=>({skillId:s.skillId,variantId:s.variants.at(-1).variantId}));
 const build={kind:'hypothetical' as const,skills:chosen,stats:{...ZERO_TRAINING_STATS,attack:20 as const,speed:10 as const,crit:10 as const}};
 const custom=await runTrainingGrounds(services,account,characterId,{...config,build});assert.equal(custom.config.build.kind,'hypothetical');assert.deepEqual(custom.baselineStats,a.baselineStats);assert.ok(custom.skills.length===3&&custom.effectiveStats.attack>custom.baselineStats.attack);assert.ok(custom.effectiveStats.speed<=50&&custom.effectiveStats.crit<=50);assert.equal(trainingComparable(a,custom),true);
 assert.notDeepEqual(custom.skills,a.skills);
 const foreign=SKILLS_V2.find(s=>s.classId==='IRONWARDEN')!,locked=SKILLS_V2.find(s=>s.classId==='HEXWEAVER'&&s.unlockLevel===40)!;
 for(const invalid of [[chosen[0],chosen[0],chosen[1]],[chosen[0],chosen[1]], [{skillId:foreign.id,variantId:foreign.defaultVariantId},...chosen.slice(1)], [{skillId:locked.id,variantId:locked.defaultVariantId},...chosen.slice(1)]])
  await assert.rejects(runTrainingGrounds(services,account,characterId,{...config,build:{...build,skills:invalid}}),/training_invalid_(config|skill_selection)/);
 const raw=launchPlayer('Hexweaver',25);raw.stats.haste=.48;raw.stats.critChance=.48;
 const adjusted=applyTrainingHypotheticalStats(raw,{...ZERO_TRAINING_STATS,hp:20,speed:10,crit:10});assert.equal(adjusted.stats.haste,.50);assert.equal(adjusted.stats.critChance,.50);assert.equal(adjusted.stats.maxHp,raw.stats.maxHp*1.2);assert.equal(raw.stats.haste,.48);
 const low=structuredClone(state);low.character!.level=5;low.character!.xp=characterTotalXpAtLevel(5);
 const lowServices={...services,readSaved:async()=>({accountId:account,characterId,revision:7,state:low}),readTree:async()=>({accountId:account,characterId,gameRevision:7,buildRevision:1,classId:'HEXWEAVER',characterLevel:5,policyVersion:CONSTELLATION_POLICY_VERSION_V2,nodes:[],slotEmpty:false,skills:{specializationId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null}})};
 const lowOpts=await readTrainingOptions(lowServices,account,characterId);assert.equal(lowOpts.slots,2);assert.ok(lowOpts.skills.every(s=>s.variants.length===1));
 const lowLocked=SKILLS_V2.find(s=>s.id===lowOpts.skills[0].skillId)!;
 await assert.rejects(runTrainingGrounds(lowServices,account,characterId,{...config,build:{...build,skills:[{skillId:lowLocked.id,variantId:lowLocked.variantIds[1]},{skillId:lowOpts.skills[1].skillId,variantId:lowOpts.skills[1].variants[0].variantId}]}}),/training_invalid_skill_selection/);
 // Actual support engine, real HP loss and effective healing/shields on two
 // fixed synthetic allies. Overhealing is intentionally not fabricated.
 for(const classId of ['DAWNKEEPER','STONECALLER'] as const){
  const supportState=createCharacter(newGame(0),classId,classId==='DAWNKEEPER'?'Aurelia':'Bramwell');supportState.character!.id=characterId;supportState.character!.level=25;supportState.character!.xp=characterTotalXpAtLevel(25);
  supportState.character!.equipment=Object.fromEntries(noviceSetFor(classId).slots.map(slot=>[slot,noviceItemId(classId,slot)]));supportState.account.longTermAccountScopeId=account;
  const before=JSON.stringify(supportState),supportServices={...services,readSaved:async()=>({accountId:account,characterId,revision:7,state:supportState}),readTree:async()=>({accountId:account,characterId,gameRevision:7,buildRevision:1,classId,characterLevel:25,policyVersion:CONSTELLATION_POLICY_VERSION_V2,nodes:[],slotEmpty:false,skills:{specializationId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null}})};
  const result=await runTrainingGrounds(supportServices,account,characterId,{...config,mode:'support',supportHp:3000,attack:400,interval:2000,damageType:'physical'});
  assert.equal(result.support?.alliesCount,2);assert.equal(result.support?.allyMaxHp,6000);assert.ok(result.support!.allyEndHp<=6000);
  assert.ok(result.support!.allyHealing>0||result.support!.allyShieldGranted>0,JSON.stringify(result.support));
  if(classId==='STONECALLER')assert.ok(result.support!.allyShieldGranted>0&&result.support!.allyShieldAbsorbed>0,JSON.stringify(result.support));
  assert.equal(JSON.stringify(supportState),before);
 }
 assert.equal(JSON.stringify(state),snapshot);assert.ok(reads>0&&trees>0);
 for(const [language,values] of Object.entries(TRAINING_COPY)){assert.equal(values.length,TRAINING_COPY_KEYS.length,language);for(const key of TRAINING_COPY_KEYS)assert.ok(trainingText(language as keyof typeof TRAINING_COPY,key).trim());}
 console.log('PASS actual authenticated damage/ward/survival/support, selectable canonical skills, bounded hypothesis and caps, repeat, owned tonic and same scenario comparison; no mutations, all 11 locale keys');
})().catch(error=>{console.error(error);process.exitCode=1;});
