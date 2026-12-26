/** Server-only rewardless Training Grounds. No game command, receipt, reward,
 * activity, save commit, or database write is available to this module. */
import type {GameState} from '../../apps/mobile/src/core/types';
import {parseTrainingConfig,SAVED_TRAINING_BUILD,TRAINING_STAT_KEYS,type TrainingResult,type TrainingBuild,type TrainingOptions,type TrainingStatProfile,type TrainingStatDeltas} from '../../apps/mobile/src/core/training-grounds';
import {deriveOnlineCoopSavedLoadout,onlineCoopLoadoutHash} from './coop-loadout';
import {verifyPartyEventEquippedCopyOwnershipV4} from './party-event-loadout-v4';
import {combatantFromVerifiedSnapshot} from '../src/server/combat/snapshot-adapter';
import {deriveRole} from '../src/server/coop/role-readiness';
import {COMBAT_LIMITS} from '../src/server/expeditions/constants';
import {SKILLS_V2,SKILL_IDENTITIES_V2,serverBuildCatalogV2} from '../src/server/combat/v2/skill-catalog';
import {completeUnlockedSkillSlotsV2} from '../src/server/combat/v2/build-contract';
import {parseLoadoutSkillsV2,type LoadoutSkillsV2} from '../src/server/combat/skill-selection-contract';
import {compileGameplaySkillSelectionV2} from './gameplay-tree-authority-v2';
import {frozenAlchemyPotionCombatant} from '../src/server/coop/potion-modifiers';
import {simulateCombat,simulateCombatWithServerAuthoritiesV2} from '../src/server/combat/engine';
import {expeditionKeystoneGrantV2} from '../src/server/combat/expedition-combat-service';
import type {CombatInput,CombatantDefinition} from '../src/server/combat/types';
export interface TrainingSaved{accountId:string;characterId:string;revision:number;state:GameState}
export interface TrainingServices{
 authenticate(token:string):Promise<string|null>;
 readSaved(accountId:string):Promise<TrainingSaved|null>;
 readTree(args:Record<string,unknown>):Promise<unknown>;
 now():number;
 authorityFromMs:number;
 keystonesEnabled:boolean;
}
const fail=(code:string):never=>{throw Error(code)};
const finite=(n:number)=>{if(!Number.isFinite(n)||n<0)throw Error('training_invalid_result');return Math.round(n*100)/100;};
async function trainingSource(services:TrainingServices,accountId:string,characterId:string){
 const loaded=await services.readSaved(accountId),now=services.now();
 if(!loaded||loaded.accountId!==accountId||loaded.characterId!==characterId||loaded.state.character?.id!==characterId||!Number.isSafeInteger(loaded.revision)||loaded.revision<1)return fail('training_saved_character_required');
 if(!Number.isSafeInteger(services.authorityFromMs)||services.authorityFromMs<=0||now<services.authorityFromMs)return fail('training_unavailable');
 const state=structuredClone(loaded.state);
 state.account.companionAssignments=[];verifyPartyEventEquippedCopyOwnershipV4(state);
 const c=state.character!,level=Math.min(c.level,60),slots:2|3=level>=10?3:2,catalog=serverBuildCatalogV2({},{});
 let treePromise:Promise<unknown>|undefined;const selectionBox:{value:LoadoutSkillsV2|null}={value:null};
 const derive=async(build:TrainingBuild)=>{
  const record=await deriveOnlineCoopSavedLoadout({statTreeAuthorityFromMs:services.authorityFromMs,coopSkillTreeAuthorityFromMs:services.authorityFromMs,coopKeystoneAuthorityFromMs:services.keystonesEnabled?services.authorityFromMs:undefined,
   rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
    if(name!=='read_gameplay_tree_server_v2'||args.p_account_id!==accountId||args.p_character_id!==characterId||args.p_expected_version!==loaded.revision)return fail('training_read_scope');
    // Read exactly once; both saved and hypothetical projections use the same
    // owned revision and immutable choice row. Never accept a raw actor.
    const raw=await(treePromise??=services.readTree(args));
    if(raw&&typeof raw==='object'&&!Array.isArray(raw)){
     const row=raw as Record<string,unknown>;
     if(row.accountId===accountId&&row.characterId===characterId&&row.gameRevision===loaded.revision&&row.classId===c.classId&&row.characterLevel===c.level&&Array.isArray(row.nodes)){
      const saved=parseLoadoutSkillsV2(row.skills);
      if(saved)selectionBox.value=compileGameplaySkillSelectionV2(c.classId,c.level,completeUnlockedSkillSlotsV2(saved,{classId:c.classId,level,ownedInstanceIds:new Set()},catalog,true));
      if(build.skills!==null){
       if(!selectionBox.value)return fail('training_custom_requires_selected_skills');
       if(build.skills.length!==slots)return fail('training_invalid_skill_selection');
       let next:LoadoutSkillsV2;
       try{next=compileGameplaySkillSelectionV2(c.classId,c.level,{...selectionBox.value,activeSkills:build.skills});}catch{return fail('training_invalid_skill_selection');}
       return {...row,skills:next} as T;
      }
     }
    }
    if(build.skills!==null)return fail('training_custom_requires_selected_skills');
    return raw as T;
   }},accountId,state,loaded.revision,now,null);
  if(!record.legalEquipment)return fail('training_illegal_equipment');return record;
 };
 const savedRecord=await derive(SAVED_TRAINING_BUILD);
 const toActor=(record:typeof savedRecord)=>combatantFromVerifiedSnapshot({...record.stats,role:deriveRole(record.classId),classId:record.classId,characterId,level:record.characterLevel},structuredClone(record.abilities));
 return {loaded,state,c,level,slots,catalog,derive,savedRecord,savedActor:toActor(savedRecord),toActor,selected:selectionBox.value as LoadoutSkillsV2|null};
}
function statProfile(actor:CombatantDefinition):TrainingStatProfile{
 const s=actor.stats;return {hp:finite(s.maxHp),attack:finite(s.attackPower),armor:finite(s.defense),healing:finite(s.healingPower),speed:Math.round(s.haste*10000)/100,crit:finite(s.critChance*100)};
}
/** Bounded, explicitly hypothetical multipliers apply only to a server-built
 * local combat actor copy. The engine's actual Speed/Crit caps are enforced,
 * not inferred from arbitrary client-provided totals. */
export function applyTrainingHypotheticalStats(actor:CombatantDefinition,delta:TrainingStatDeltas):CombatantDefinition{
 for(const k of TRAINING_STAT_KEYS){const values=k==='speed'||k==='crit'?[-10,-5,0,5,10]:[-20,-10,0,10,20];if(!values.includes(delta[k]))return fail('training_invalid_config');}
 const s=actor.stats,m=(n:number,d:number)=>Math.max(0,n*(1+d/100));
 return {...actor,stats:{...s,maxHp:Math.max(1,m(s.maxHp,delta.hp)),attackPower:m(s.attackPower,delta.attack),defense:m(s.defense,delta.armor),healingPower:m(s.healingPower,delta.healing),
  haste:Math.max(-.25,Math.min(.5,s.haste+delta.speed/100)),critChance:Math.max(0,Math.min(COMBAT_LIMITS.critChanceCap,s.critChance+delta.crit/100))}};
}
export async function readTrainingOptions(services:TrainingServices,accountId:string,characterId:string):Promise<TrainingOptions>{
 const source=await trainingSource(services,accountId,characterId),{c,level,slots,selected,savedRecord,loaded}=source;
 const skills=SKILLS_V2.filter(skill=>skill.classId===c.classId&&skill.unlockLevel<=level).map(skill=>{
  const identity=SKILL_IDENTITIES_V2.find(x=>x.id===skill.id)!;
  return {skillId:skill.id,name:identity.name,variants:identity.variants.filter(v=>level>=20||v.id===skill.defaultVariantId).map(v=>({variantId:v.id,name:v.name}))};
 });
 return {version:'training-options-v1',characterId,classId:c.classId,revision:loaded.revision,slots,canEditSkills:!!selected&&!!savedRecord.stats.combatV2,selectedSkills:selected?.activeSkills.map(x=>({...x}))??[],skills};
}
export async function runTrainingGrounds(services:TrainingServices,accountId:string,characterId:string,raw:unknown):Promise<TrainingResult>{
 const config=parseTrainingConfig(raw);if(!config)return fail('training_invalid_config');
 const source=await trainingSource(services,accountId,characterId),{loaded,state,savedActor,savedRecord,derive,toActor}=source;
 if(config.tonicId&&!([...state.inventory.stacks,...state.bank.stacks].some(x=>x.itemId===config.tonicId&&Number.isSafeInteger(x.quantity)&&x.quantity>0)))return fail('training_tonic_not_owned');
 const record=config.build.skills===null?savedRecord:await derive(config.build);
 const baselineStats=statProfile(savedActor);
 let actor=toActor(record);
 if(config.build.kind==='hypothetical')actor=applyTrainingHypotheticalStats(actor,config.build.stats);
 const effectiveStats=statProfile(actor);
 if(config.ward>0&&!actor.combatV2)return fail('training_ward_requires_selected_skills');
 // The target's magical Ward uses the real engine's V2 equipment effect,
 // not guessed per-element coefficients. Specific resistances are deferred.
 actor=frozenAlchemyPotionCombatant(actor,config.tonicId??undefined);
 const enemy:CombatantDefinition={id:'training-dummy',name:'Training dummy',team:'enemies',role:'enemy',level:actor.level,boss:true,
  stats:{maxHp:config.hp,attackPower:config.mode==='damage'?0:config.attack,healingPower:0,defense:config.armor,accuracy:10000,evasion:0,critChance:0,critMultiplier:1,haste:0},
  basicAttackMs:3600000,basicAttackCoeff:0,abilities:[...(config.mode!=='damage'?[{id:'TRAINING_STRIKE',name:'Training strike',cooldownMs:config.interval,castTimeMs:0,priority:100,target:config.mode==='support'?'all_enemies' as const:'current_target' as const,effects:[{kind:'damage' as const,coeff:1,damageType:config.damageType}]}]:[]),
   // A passive dummy always takes a harmless self action instead of the
   // engine's minimum-one-damage basic strike. This is authored sandbox
   // behavior, not an engine change or a falsified result adjustment.
   {id:'TRAINING_IDLE',name:'Training idle',cooldownMs:1,castTimeMs:0,priority:-100,target:'self',effects:[]}],
  ...(config.ward>0?{combatV2:{version:2,resource:'guard',specializationId:'training_dummy',equipmentEffects:{accuracyPp:0,evasionPp:0,penetrationPp:0,wardPp:config.ward/100,shieldStrengthPct:0,hexPotencyPct:0}}}:{}),
 };
 // Fixed identical scenario seed permits repeatable comparison across saved
 // and tonic builds. User input never becomes a seed, actor or combat event.
 // Support allies are synthetic, fixed HP by scenario, and never attack or
 // heal. Real class/companion targeting and healing events determine results.
 const allyIds=['training-ally-tank','training-ally-damage'];
 const allies:CombatantDefinition[]=config.mode==='support'?allyIds.map((id,i)=>({
  id,name:id,team:'players',role:i===0?'tank':'damage',level:actor.level,
  stats:{maxHp:config.supportHp,attackPower:0,healingPower:0,defense:i===0?500:250,accuracy:0,evasion:0,critChance:0,critMultiplier:1,haste:0},
  basicAttackMs:3600000,basicAttackCoeff:0,abilities:[{id:'TRAINING_IDLE',name:'Training idle',cooldownMs:1,castTimeMs:0,priority:-100,target:'self',effects:[]}],
 })):[];
 const input:CombatInput={seed:'training-grounds-v1:'+config.mode+':'+config.duration,players:[actor,...allies],enemies:[enemy],maxDurationMs:config.duration*1000};
 const grant=expeditionKeystoneGrantV2(input,record.statTreeEffectFamilies?.length?[{actorId:actor.id,families:record.statTreeEffectFamilies,buildDigest:onlineCoopLoadoutHash(record)}]:[]);
 if(record.statTreeEffectFamilies?.length&&!grant)return fail('training_keystones_unavailable');
 const battle=grant?simulateCombatWithServerAuthoritiesV2(input,{privateDamageGem:grant}):simulateCombat(input);
 const p=battle.players[0]!,d=battle.enemies[0]!,breakdown=new Map<string,number>();let shieldAbsorbed=0,allyHealing=0,allyShieldGranted=0,allyShieldAbsorbed=0;
 for(const e of battle.events){
  if(e.targetId===actor.id&&(e.type==='damage'||e.type==='dot_tick'))shieldAbsorbed+=e.absorbed??0;
  if(e.targetId&&allyIds.includes(e.targetId)){
   if(e.actorId===actor.id&&(e.type==='heal'||e.type==='hot_tick'))allyHealing+=e.amount??0;
   if(e.actorId===actor.id&&e.type==='shield')allyShieldGranted+=e.amount??0;
   if(e.type==='damage'||e.type==='dot_tick')allyShieldAbsorbed+=e.absorbed??0;
  }
  if(e.actorId===actor.id&&e.targetId===enemy.id&&(e.type==='damage'||e.type==='dot_tick')&&e.abilityId&&typeof e.amount==='number'&&e.amount>0)breakdown.set(e.abilityId,(breakdown.get(e.abilityId)??0)+e.amount);
 }
 const damage=finite(p.damageDone),support=config.mode==='support'?{allyHealing:finite(allyHealing),allyShieldGranted:finite(allyShieldGranted),allyShieldAbsorbed:finite(allyShieldAbsorbed),alliesSurvived:battle.players.slice(1).filter(x=>x.alive).length,alliesCount:allies.length,allyEndHp:finite(battle.players.slice(1).reduce((n,x)=>n+x.hp,0)),allyMaxHp:finite(allies.reduce((n,x)=>n+x.stats.maxHp,0))}:undefined;
 return {version:'training-grounds-v1',characterId,characterName:actor.name,classId:record.classId,revision:loaded.revision,skillMode:actor.combatV2?'selected':'default',
  skills:actor.abilities.filter(a=>!a.tags?.includes('combat_companion')).map(a=>a.name).slice(0,8),companionId:state.character?.equippedCombatCompanionId??null,config,baselineStats,effectiveStats,...(support?{support}:{}),durationMs:finite(battle.durationMs),reason:battle.reason,
  damage,dps:battle.durationMs>0?finite(p.damageDone*1000/battle.durationMs):null,damageTaken:finite(p.damageTaken),shieldAbsorbed:finite(shieldAbsorbed),healing:finite(p.healingDone),playerHp:finite(p.hp),playerMaxHp:finite(actor.stats.maxHp),dummyHp:finite(d.hp),dummyMaxHp:finite(enemy.stats.maxHp),
  breakdown:[...breakdown].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,30).map(([abilityId,amount])=>({abilityId,label:actor.abilities.find(row=>row.id===abilityId)?.name??abilityId,amount:finite(amount)}))};
}
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export function trainingGroundsHandler(services:TrainingServices,enabled:boolean,allowedAccounts:ReadonlySet<string>){
 const active=new Set<string>();
 return async(request:Request):Promise<Response>=>{
  const url=new URL(request.url);
  if(!enabled||!allowedAccounts.size||!['/functions/v1/training-grounds/v1/run','/functions/v1/training-grounds/v1/options'].includes(url.pathname)||url.search)return json({error:'training_unavailable'},404);
  if(request.method!=='POST')return json({error:'training_invalid_config'},405);
  const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];if(!token)return json({error:'training_auth_required'},401);
  let account:string|null;try{account=await services.authenticate(token);}catch{return json({error:'training_unavailable'},503);}
  if(!account||!allowedAccounts.has(account))return json({error:'training_unavailable'},403);
  if(active.has(account))return json({error:'training_busy'},429);
  active.add(account);
  try{
   const reader=request.body?.getReader();if(!reader)return json({error:'training_invalid_config'},400);
   const decoder=new TextDecoder();let size=0,body='';
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2048){await reader.cancel();return json({error:'training_invalid_config'},400);}body+=decoder.decode(value,{stream:true});}body+=decoder.decode();
   let payload:unknown;try{payload=JSON.parse(body);}catch{return json({error:'training_invalid_config'},400);}
   const p=payload as Record<string,unknown>;
   if(!payload||typeof payload!=='object'||Array.isArray(payload)||typeof p.characterId!=='string'||p.characterId.length>128)return json({error:'training_invalid_config'},400);
   if(url.pathname.endsWith('/options')){if(Object.keys(payload).length!==1)return json({error:'training_invalid_config'},400);return json(await readTrainingOptions(services,account,p.characterId));}
   if(Object.keys(payload).length!==2||!Object.hasOwn(payload,'config'))return json({error:'training_invalid_config'},400);
   return json(await runTrainingGrounds(services,account,p.characterId,p.config));
  }catch(error){const code=error instanceof Error&&/^training_[a-z_]+$/.test(error.message)?error.message:'training_unavailable';return json({error:code},code==='training_unavailable'?503:400);}finally{active.delete(account);}
 };
}
