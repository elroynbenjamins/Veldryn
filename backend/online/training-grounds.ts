/** Server-only rewardless Training Grounds. No game command, receipt, reward,
 * activity, save commit, or database write is available to this module. */
import type {GameState} from '../../apps/mobile/src/core/types';
import {parseTrainingConfig,type TrainingResult} from '../../apps/mobile/src/core/training-grounds';
import {deriveOnlineCoopSavedLoadout,onlineCoopLoadoutHash} from './coop-loadout';
import {verifyPartyEventEquippedCopyOwnershipV4} from './party-event-loadout-v4';
import {combatantFromVerifiedSnapshot} from '../src/server/combat/snapshot-adapter';
import {deriveRole} from '../src/server/coop/role-readiness';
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
export async function runTrainingGrounds(services:TrainingServices,accountId:string,characterId:string,raw:unknown):Promise<TrainingResult>{
 const config=parseTrainingConfig(raw);if(!config)return fail('training_invalid_config');
 const loaded=await services.readSaved(accountId),now=services.now();
 if(!loaded||loaded.accountId!==accountId||loaded.characterId!==characterId||loaded.state.character?.id!==characterId||!Number.isSafeInteger(loaded.revision)||loaded.revision<1)return fail('training_saved_character_required');
 if(!Number.isSafeInteger(services.authorityFromMs)||services.authorityFromMs<=0||now<services.authorityFromMs)return fail('training_unavailable');
 const state=structuredClone(loaded.state);
 // No real companion reservation is made; this copied owned build is a test.
 state.account.companionAssignments=[];
 verifyPartyEventEquippedCopyOwnershipV4(state);
 if(config.tonicId&&!([...state.inventory.stacks,...state.bank.stacks].some(x=>x.itemId===config.tonicId&&Number.isSafeInteger(x.quantity)&&x.quantity>0)))return fail('training_tonic_not_owned');
 // Only the canonical read RPC can be reached through this adapter. It checks
 // account, selected character, saved revision and actual saved skill/tree IDs.
 const record=await deriveOnlineCoopSavedLoadout({statTreeAuthorityFromMs:services.authorityFromMs,coopSkillTreeAuthorityFromMs:services.authorityFromMs,coopKeystoneAuthorityFromMs:services.keystonesEnabled?services.authorityFromMs:undefined,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name!=='read_gameplay_tree_server_v2'||args.p_account_id!==accountId||args.p_character_id!==characterId||args.p_expected_version!==loaded.revision)return fail('training_read_scope');
   return await services.readTree(args) as T;
  }},accountId,state,loaded.revision,now,null);
 if(!record.legalEquipment)return fail('training_illegal_equipment');
 let actor=combatantFromVerifiedSnapshot({...record.stats,role:deriveRole(record.classId),classId:record.classId,characterId,level:record.characterLevel},structuredClone(record.abilities));
 if(config.ward>0&&!actor.combatV2)return fail('training_ward_requires_selected_skills');
 // The target's magical Ward uses the real engine's V2 equipment effect,
 // not guessed per-element coefficients. Specific resistances are deferred.
 actor=frozenAlchemyPotionCombatant(actor,config.tonicId??undefined);
 const enemy:CombatantDefinition={id:'training-dummy',name:'Training dummy',team:'enemies',role:'enemy',level:actor.level,boss:true,
  stats:{maxHp:config.hp,attackPower:config.mode==='survival'?config.attack:0,healingPower:0,defense:config.armor,accuracy:10000,evasion:0,critChance:0,critMultiplier:1,haste:0},
  basicAttackMs:3600000,basicAttackCoeff:0,abilities:[...(config.mode==='survival'?[{id:'TRAINING_STRIKE',name:'Training strike',cooldownMs:config.interval,castTimeMs:0,priority:100,target:'current_target' as const,effects:[{kind:'damage' as const,coeff:1,damageType:config.damageType}]}]:[]),
   // A passive dummy always takes a harmless self action instead of the
   // engine's minimum-one-damage basic strike. This is authored sandbox
   // behavior, not an engine change or a falsified result adjustment.
   {id:'TRAINING_IDLE',name:'Training idle',cooldownMs:1,castTimeMs:0,priority:-100,target:'self',effects:[]}],
  ...(config.ward>0?{combatV2:{version:2,resource:'guard',specializationId:'training_dummy',equipmentEffects:{accuracyPp:0,evasionPp:0,penetrationPp:0,wardPp:config.ward/100,shieldStrengthPct:0,hexPotencyPct:0}}}:{}),
 };
 // Fixed identical scenario seed permits repeatable comparison across saved
 // and tonic builds. User input never becomes a seed, actor or combat event.
 const input:CombatInput={seed:'training-grounds-v1:'+config.mode+':'+config.duration,players:[actor],enemies:[enemy],maxDurationMs:config.duration*1000};
 const grant=expeditionKeystoneGrantV2(input,record.statTreeEffectFamilies?.length?[{actorId:actor.id,families:record.statTreeEffectFamilies,buildDigest:onlineCoopLoadoutHash(record)}]:[]);
 if(record.statTreeEffectFamilies?.length&&!grant)return fail('training_keystones_unavailable');
 const battle=grant?simulateCombatWithServerAuthoritiesV2(input,{privateDamageGem:grant}):simulateCombat(input);
 const p=battle.players[0]!,d=battle.enemies[0]!,breakdown=new Map<string,number>();let shieldAbsorbed=0;
 for(const e of battle.events){
  if(e.targetId===actor.id&&(e.type==='damage'||e.type==='dot_tick'))shieldAbsorbed+=e.absorbed??0;
  if(e.actorId===actor.id&&e.targetId===enemy.id&&(e.type==='damage'||e.type==='dot_tick')&&e.abilityId&&typeof e.amount==='number'&&e.amount>0)breakdown.set(e.abilityId,(breakdown.get(e.abilityId)??0)+e.amount);
 }
 const damage=finite(p.damageDone);
 return {version:'training-grounds-v1',characterId,characterName:actor.name,classId:record.classId,revision:loaded.revision,skillMode:actor.combatV2?'selected':'default',
  skills:actor.abilities.filter(a=>!a.tags?.includes('combat_companion')).map(a=>a.name).slice(0,8),companionId:state.character?.equippedCombatCompanionId??null,config,durationMs:finite(battle.durationMs),reason:battle.reason,
  damage,dps:battle.durationMs>0?finite(p.damageDone*1000/battle.durationMs):null,damageTaken:finite(p.damageTaken),shieldAbsorbed:finite(shieldAbsorbed),healing:finite(p.healingDone),playerHp:finite(p.hp),playerMaxHp:finite(actor.stats.maxHp),dummyHp:finite(d.hp),dummyMaxHp:finite(enemy.stats.maxHp),
  breakdown:[...breakdown].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,30).map(([abilityId,amount])=>({abilityId,label:actor.abilities.find(row=>row.id===abilityId)?.name??abilityId,amount:finite(amount)}))};
}
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export function trainingGroundsHandler(services:TrainingServices,enabled:boolean,allowedAccounts:ReadonlySet<string>){
 const active=new Set<string>();
 return async(request:Request):Promise<Response>=>{
  const url=new URL(request.url);
  if(!enabled||!allowedAccounts.size||url.pathname!=='/functions/v1/training-grounds/v1/run'||url.search)return json({error:'training_unavailable'},404);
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
   if(!payload||typeof payload!=='object'||Array.isArray(payload)||Object.keys(payload).length!==2||typeof p.characterId!=='string'||p.characterId.length>128||!Object.hasOwn(payload,'config'))return json({error:'training_invalid_config'},400);
   return json(await runTrainingGrounds(services,account,p.characterId as string,p.config));
  }catch(error){const code=error instanceof Error&&/^training_[a-z_]+$/.test(error.message)?error.message:'training_unavailable';return json({error:code},code==='training_unavailable'?503:400);}finally{active.delete(account);}
 };
}
