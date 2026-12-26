/** Trusted projection of the persisted single combat-slot Stat Tree.
 * Shares the authored tree with the mobile display. No client command can
 * provide nodes, effects, or an account/character identity for this path.
 * Legacy gameplay keeps its existing simulator and reward transaction. */
import {CLASSES} from '../../apps/mobile/src/content/classes';
import {combinedClassCombatSkillProgress} from '../../apps/mobile/src/core/class-skills';
import {CONSTELLATION_POLICY_VERSION_V2,STAT_TREE_CAPS_V2,statTreeV2,statTreePointsV2,statTreeSanitizeV2,statTreeTotalsV2} from '../../apps/mobile/src/core/stat-tree-concept-v2';
import {projectConfirmedTreeEffectsV2,type ConfirmedTreeEffectsV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import type {GameState,ClassId} from '../../apps/mobile/src/core/types';
import {parseLoadoutSkillsV2,type LoadoutSkillsV2} from '../src/server/combat/skill-selection-contract';
import {characterLevelFromXp} from '../../apps/mobile/src/core/progression';
import {COMBAT_LEVEL_CAP_V2} from '../../apps/mobile/src/core/combat-xp-curve-v2';
import {completeUnlockedSkillSlotsV2,validateBuildV2} from '../src/server/combat/v2/build-contract';
import {CLASS_NAMES_V2,serverBuildCatalogV2} from '../src/server/combat/v2/skill-catalog';
import {launchPlayer} from '../src/server/combat/content/launch-combat';
import {compileServerSkillBuildV2,compactStaticTalentV2} from '../src/server/combat/v2/skill-build-compiler';
import {COMPACT_SKILL_VERSION_V2,assertCompactSkillsV2,type CompactSkillProfileV2,type CompactSkillV2,type CompactDotV2,type CompactModifierV2,type CompactSpendV2,type CompactSupportSkillV2,type CompactSupportEffectV2} from '../../apps/mobile/src/core/compact-skill-runtime-v2';
import type {TreeDamageChannelV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';

/** The tree's own cap table, the same one the constellation authority saves
 * against through the generated mirror: one source, so a selection that saves
 * is a selection combat caps identically. A stat missing from it fails
 * validation as invalid_stat. */
export const GAMEPLAY_TREE_CAPS_V2=STAT_TREE_CAPS_V2;
const fail=(reason:string):never=>{throw Error('choice_stats_'+reason);};
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function compileGameplayTreeV2(classId:ClassId,level:number,nodes:readonly string[]):ConfirmedTreeEffectsV2{
 if(!CLASSES.some(c=>c.id===classId)||!Number.isSafeInteger(level)||level<1||level>60||!Array.isArray(nodes)||nodes.length>statTreePointsV2(level))return fail('budget_or_class');
 const tree=statTreeV2(classId);
 if(new Set(nodes).size!==nodes.length||nodes.some(id=>typeof id!=='string'||!tree.byId.has(id)))return fail('node_identity');
 if(statTreeSanitizeV2(tree,nodes,level).length!==nodes.length)return fail('disconnected_nodes');
 const result:Record<string,number>=Object.create(null);
 for(const {stat,amount} of statTreeTotalsV2(tree,nodes)){
  if(!Object.hasOwn(GAMEPLAY_TREE_CAPS_V2,stat)||!Number.isSafeInteger(amount))return fail('invalid_stat');
  result[stat]=Math.min(GAMEPLAY_TREE_CAPS_V2[stat],amount);
 }
 projectConfirmedTreeEffectsV2(result);
 return Object.freeze(result);
}
/** Same authority and combat-skill budget as numeric effects. The SQL
 * read provides selected IDs, not client-supplied family names. */
export function compileGameplayTreeFamiliesV2(classId:ClassId,level:number,nodes:readonly string[]):readonly string[]{
 compileGameplayTreeV2(classId,level,nodes);
 const selected=new Set(nodes);
 return Object.freeze(statTreeV2(classId).nodes.filter(n=>n.kind==='keystone'&&n.effect&&selected.has(n.id)).map(n=>n.effect!).sort());
}
/** Skill choices use character level (not combined class-skill XP). Validate
 * the ID-only selection separately from equipment, whose live custody and
 * stat projection remain owned by the existing gameplay equipment adapter. */
// Legacy character XP can still derive levels up to 100. Only the skill
// unlock/compact compiler level is capped; never rewrite earned XP or the
// authoritative character level used for identity and revision validation.
function skillUnlockLevelV2(level:number):number{
 if(!Number.isSafeInteger(level)||level<1||level>100)return fail('skill_selection');
 return Math.min(level,COMBAT_LEVEL_CAP_V2);
}
export function compileGameplaySkillSelectionV2(classId:ClassId,level:number,raw:unknown):LoadoutSkillsV2{
 level=skillUnlockLevelV2(level);
 const selected=parseLoadoutSkillsV2(raw);
 if(!selected||!CLASSES.some(c=>c.id===classId))return fail('skill_selection');
 const validation=validateBuildV2({classId,level,ownedInstanceIds:new Set()},{...selected,equipment:{}},serverBuildCatalogV2({},{}));
 if(!validation.valid)return fail('skill_selection_'+validation.issues.map(x=>x.code).join(','));
 return selected;
}
/** Compile from the canonical server catalog, not client-provided coefficients.
 * The server compiler remains the source of truth; the compact profile carries
 * only validated authored data into the deterministic local hunt loop.
 * `dawnMendHunt:false` withholds the timed Dawn Mend from ordinary hunts. Apps before 2.0.7
 * cannot read its saved cooldown and replace the whole game with their recovery screen. */
export function compileGameplayCompactSkillsV2(classId:ClassId,level:number,raw:unknown,options:{dawnMendHunt?:boolean}={}):CompactSkillProfileV2{
 level=skillUnlockLevelV2(level);
 const selected=compileGameplaySkillSelectionV2(classId,level,raw);
 const baseline=launchPlayer(CLASS_NAMES_V2[classId],level);
 const actor=compileServerSkillBuildV2(true,{actor:baseline,verified:{classId,level,ownedInstanceIds:new Set()},selected:{...selected,equipment:{}},ownedItemsById:{},setsById:{}},true);
 const direct:CompactSkillV2[]=[],support:CompactSupportSkillV2[]=[],unresolved:string[]=[];
 const channels=new Set(['physical','fire','ice','shadow','arcane','nature']);
 for(const a of actor.abilities){
  const enemyTargets=['current_target','all_enemies','random_enemy','interruptible_casting_enemy'];
  const allyTargets=['self','lowest_hp_ally','lowest_hp_ally_with_dot','two_lowest_hp_allies','all_allies','threatened_ally'];
  const resourceSpend:CompactSpendV2|undefined=a.combatV2?.spend?{spend:a.combatV2.spend,bonusPerStack:a.combatV2.bonusPerStack??.05}:undefined;
  const taunt=a.effects.some(e=>e.kind==='taunt'&&enemyTargets.includes(e.target??a.target));
  const interrupt=a.effects.some(e=>e.kind==='interrupt'&&enemyTargets.includes(e.target??a.target));
  const interruptOnly=interrupt&&(a.aiCondition==='target_casting'||a.target==='interruptible_casting_enemy');
  const eligible=(a.aiCondition===undefined||a.aiCondition==='always'||interruptOnly)&&enemyTargets.includes(a.target);
  const singleDamage=a.effects.filter(e=>e.kind==='damage').length===1;
  const markedDamage=(e:typeof a.effects[number])=>classId==='WAYFINDER'&&singleDamage&&e.kind==='damage'&&[e.criticalDamageBonusVsMarked,e.criticalHitBonusVsMarked].every((v,i)=>v===undefined||Number.isFinite(v)&&v>=0&&v<=(i===0?.20:.15));
  const debuffedDamage=(e:typeof a.effects[number])=>classId==='HEXWEAVER'&&singleDamage&&e.kind==='damage'&&typeof e.bonusVsDebuffed==='number'&&Number.isFinite(e.bonusVsDebuffed)&&e.bonusVsDebuffed>=0&&e.bonusVsDebuffed<=.20;
  const damage=a.effects.flatMap(e=>e.kind==='damage'&&(!e.target||enemyTargets.includes(e.target))&&typeof e.coeff==='number'&&e.coeff>0&&channels.has(e.damageType??'physical')?[{coeff:e.coeff,channel:(e.damageType??'physical') as TreeDamageChannelV2,...(e.executeBelowHpPct!==undefined?{executeBelowHpPct:e.executeBelowHpPct}:{}) ,...(e.executeBonus!==undefined?{executeBonus:e.executeBonus}:{}),...(e.critMultiplierBonus!==undefined?{critMultiplierBonus:e.critMultiplierBonus}:{}),...(markedDamage(e)&&e.criticalDamageBonusVsMarked!==undefined?{criticalDamageBonusVsMarked:e.criticalDamageBonusVsMarked}:{}),...(markedDamage(e)&&e.criticalHitBonusVsMarked!==undefined?{criticalHitBonusVsMarked:e.criticalHitBonusVsMarked}:{}),...(debuffedDamage(e)?{bonusVsDebuffed:e.bonusVsDebuffed}:{}),...(e.additionalExecuteBelowHpPct!==undefined&&e.additionalExecuteBonus!==undefined?{additionalExecuteBelowHpPct:e.additionalExecuteBelowHpPct,additionalExecuteBonus:e.additionalExecuteBonus}:{})}]:[]);
  const dots:CompactDotV2[]=a.effects.flatMap(e=>e.kind==='dot'&&(!e.target||enemyTargets.includes(e.target))&&typeof e.coeff==='number'&&e.coeff>0&&channels.has(e.damageType??'physical')?[{coeff:e.coeff,channel:(e.damageType??'physical') as TreeDamageChannelV2,durationMs:e.durationMs??3000,tickMs:e.tickMs??1000}]:[]);
  const condition=a.aiCondition===undefined||a.aiCondition==='always'?'always':a.aiCondition==='self_below_50'||a.aiCondition==='ally_below_50'||a.aiCondition==='ally_below_50_or_dot'?'below50':a.aiCondition==='ally_below_80'?'below80':a.aiCondition==='ally_below_80_or_targeted'?'threatened':undefined;
  const modifiers:CompactModifierV2[]=a.effects.flatMap(e=>{
   const target=e.target??a.target,subject=allyTargets.includes(target)?'self':enemyTargets.includes(target)?'enemy':undefined;
   if((e.kind!=='buff'&&e.kind!=='debuff')||!subject||e.tag!=='damage_done'&&e.tag!=='damage_taken'&&e.tag!=='crit'&&e.tag!=='crit_taken'&&e.tag!=='haste'&&!(subject==='self'&&(e.tag==='evasion'||e.tag==='healing_received'||e.tag==='defense_pct'))||typeof e.value!=='number'||typeof e.durationMs!=='number')return [];
   return [{subject,tag:e.tag,value:e.tag==='evasion'?e.value/1400:e.value,durationMs:e.durationMs,...(subject==='enemy'&&e.kind==='debuff'?{authoredDebuff:true as const}:{})}];
  });
  const effects:CompactSupportEffectV2[]=a.effects.flatMap(e=>{
   if((e.kind!=='heal'&&e.kind!=='shield'&&e.kind!=='hot')||!allyTargets.includes(e.target??a.target)||typeof e.coeff!=='number'||e.coeff<=0)return [];
   const belowHpPct=e.kind==='heal'?e.healBelowHpPct:e.shieldBelowHpPct,bonus=e.kind==='heal'?e.healBonus:e.shieldBonus;
   return [{kind:e.kind,coeff:e.coeff,...(classId==='IRONWARDEN'&&e.kind==='shield'&&e.shieldReflectPct?{reflectPct:e.shieldReflectPct}:{}),...(classId==='BASTION'&&e.kind==='shield'&&(e.target==='all_allies'||a.target==='all_allies')?{partyShield:true as const}:{}),...(e.kind==='hot'?{durationMs:e.durationMs??3000,tickMs:e.tickMs??1000}:{}),...(belowHpPct===undefined?{}:{belowHpPct}),...(bonus===undefined?{}:{bonus})}];
  });
  const directShield=(e:typeof a.effects[number])=>classId==='IRONWARDEN'&&a.name==='Shieldline'&&condition==='always'&&e.kind==='shield'&&allyTargets.includes(e.target??a.target)&&typeof e.coeff==='number'&&e.coeff>0&&!e.flat&&!e.shieldBelowHpPct&&!e.shieldBonus&&!e.shieldReflectPct;
  const selfShieldCoeff=a.effects.filter(directShield).reduce((sum,e)=>sum+e.coeff!,0);
  const directEligible=eligible&&(damage.length>0||dots.length>0||interrupt||modifiers.length>0)||condition==='always'&&modifiers.length>0&&(!effects.length||selfShieldCoeff>0&&a.effects.filter(e=>e.kind==='shield'||e.kind==='heal'||e.kind==='hot').every(directShield));
  const supportEligible=!directEligible&&condition!==undefined&&effects.length>0&&!a.effects.some(e=>e.kind==='damage'||e.kind==='dot');
  // Only enable this reviewed lane for unconditional self heals on Knife Dancer
  // and Ironwarden damage casts. Mixed support, thresholds, lifesteal and other effects stay gated.
  const directHeal=(e:typeof a.effects[number])=>damage.length>0&&e.kind==='heal'&&(e.target??a.target)==='self'&&typeof e.coeff==='number'&&e.coeff>0&&!e.healBelowHpPct&&!e.healBonus&&!e.flat;
  const selfHealCoeff=directEligible?a.effects.filter(directHeal).reduce((sum,e)=>sum+e.coeff!,0):0;
  const lifestealEffect=directEligible&&['DREADGUARD','HEXWEAVER'].includes(classId)&&damage.length===1&&a.effects.filter(e=>e.kind==='damage').length===1?a.effects.find(e=>e.kind==='damage'&&typeof e.lifestealPct==='number'&&e.lifestealPct>0&&e.lifestealPct<=.20):undefined;
  const ruptureEffect=directEligible&&classId==='HEXWEAVER'&&damage.length===1&&a.effects.filter(e=>e.kind==='damage').length===1?a.effects.find(e=>e.kind==='damage'&&typeof e.consumeOwnedDotFraction==='number'&&e.consumeOwnedDotFraction>0&&e.consumeOwnedDotFraction<=.5):undefined;
  if(directEligible)direct.push({id:a.id,name:a.name,cooldownMs:a.cooldownMs,priority:a.priority,...(a.castTimeMs?{castTimeMs:a.castTimeMs}:{}),damage,...(selfShieldCoeff?{selfShieldCoeff}:{}),...(selfHealCoeff?{selfHealCoeff}:{}),...(lifestealEffect?{lifestealPct:lifestealEffect.lifestealPct}:{}),...(ruptureEffect?{consumeOwnedDotFraction:ruptureEffect.consumeOwnedDotFraction}:{}),...(dots.length?{dots}:{}),...(modifiers.length?{modifiers}:{}),...(interrupt?{interrupt:true as const}:{}),...(interruptOnly?{interruptOnly:true as const}:{}),...(classId==='STONECALLER'&&a.name==='Thunder Totem'&&/^SC_THUNDER:v2:[0-2]$/.test(a.id)?{totem:true as const}:{}),...(taunt&&['IRONWARDEN','DREADGUARD','BASTION'].includes(classId)?{taunt:true as const}:{}),...(resourceSpend?{resourceSpend}:{})});
  if(supportEligible)support.push({id:a.id,name:a.name,cooldownMs:a.cooldownMs,priority:a.priority,...(a.castTimeMs?{castTimeMs:a.castTimeMs}:{}),condition:condition!,effects,...(modifiers.some(m=>m.subject==='self')?{modifiers:modifiers.filter(m=>m.subject==='self')}:{}) ,...(resourceSpend?{resourceSpend}:{})});
  if((!directEligible&&!supportEligible)||a.effects.some(e=>(directEligible?e.kind!=='damage'&&e.kind!=='dot'&&!directHeal(e)&&!directShield(e)&&!(e.kind==='interrupt'&&interrupt)&&!(e.kind==='taunt'&&taunt&&['IRONWARDEN','DREADGUARD','BASTION'].includes(classId))&&!((e.kind==='buff'||e.kind==='debuff')&&(e.tag==='damage_done'||e.tag==='damage_taken'||e.tag==='crit'||e.tag==='crit_taken'||e.tag==='evasion'||e.tag==='haste'||e.tag==='healing_received'||e.tag==='defense_pct')&&modifiers.some(m=>m.tag===e.tag&&m.value===(e.tag==='evasion'?e.value!/1400:e.value)&&m.durationMs===e.durationMs)):e.kind!=='heal'&&e.kind!=='shield'&&e.kind!=='hot'&&!((e.kind==='buff'||e.kind==='debuff')&&modifiers.some(m=>m.subject==='self'&&m.tag===e.tag&&m.value===(e.tag==='evasion'?e.value!/1400:e.value)&&m.durationMs===e.durationMs)))||e.flat||e.lifestealPct&&e!==lifestealEffect||e.penetrationPct||e.bonusVsDebuffed&&!(directEligible&&damage.length===1&&debuffedDamage(e))||e.consumeOwnedDotFraction&&e!==ruptureEffect||(e.additionalExecuteBonus!==undefined&&!(directEligible&&e.kind==='damage'&&classId==='RAVAGER'&&e.additionalExecuteBelowHpPct===.30))||e.shieldReflectPct&&!(classId==='IRONWARDEN'&&supportEligible&&e.kind==='shield'&&effects.filter(x=>x.kind==='shield').every(x=>x.reflectPct===e.shieldReflectPct))||(e.criticalDamageBonusVsMarked||e.criticalHitBonusVsMarked)&&!(directEligible&&damage.length===1&&markedDamage(e))))unresolved.push(a.id);
 }
 // Permanent specialization and rank modifiers are derived once from the
 // canonical compiler; the compact stat model has probability-based ratings.
 const b=baseline.stats,s=actor.stats;
 const statBonus={hp:s.maxHp/b.maxHp-1,attack:s.attackPower/b.attackPower-1,defense:s.defense/b.defense-1,healing:s.healingPower/b.healingPower-1,accuracy:(s.accuracy-b.accuracy)/1400,speed:s.haste-b.haste+(s.evasion-b.evasion)/1400,critChance:s.critChance-b.critChance,critMultiplier:s.critMultiplier-b.critMultiplier};
 // Explicitly record the remaining split-lane hunt limitation rather than
 // pretending mixed incoming/outgoing class resources already have parity.
 const resource=actor.combatV2!.resource;
 return assertCompactSkillsV2({version:COMPACT_SKILL_VERSION_V2,classId,direct,...(support.length?{support}:{}),...(support.length||direct.some(s=>s.selfShieldCoeff)?{timedSupport:true as const}:{}),...(options.dawnMendHunt!==false&&classId==='DAWNKEEPER'&&support.some(s=>s.name==='Dawn Mend')?{dawnMendHuntTimeline:true as const}:{}),statBonus,resource:actor.combatV2!.resource,timedSupportModifiers:true,...(['WAYFINDER','HEXWEAVER','RAVAGER'].includes(classId)?{offenseCapstoneTimeline:true as const}:{}),...(classId==='IRONWARDEN'?{guardTauntTimeline:true as const}:{}),...(classId==='DREADGUARD'?{dreadStoryTimeline:true as const}:{}),...(classId==='BASTION'?{bastionStoryTimeline:true as const}:{}),...(['DAWNKEEPER','STONECALLER'].includes(classId)?{supportStoryTimeline:true as const}:{}),...(classId==='KNIFE_DANCER'?{rhythmEvadeTimeline:true as const,knifeTalentTimeline:true as const}:{}),passiveRanks:Object.fromEntries(Object.entries(actor.combatV2!.passiveRanks??{}).filter(([id])=>!compactStaticTalentV2(classId,id))),...(actor.combatV2!.capstoneId?{capstoneId:actor.combatV2!.capstoneId}:{}),selectedIds:actor.abilities.map(a=>a.id),unresolved},classId);
}
/** The legacy Edge isolation plugin intentionally exports an empty class
 * catalogue. Never call a throwing compiler shim merely because an old
 * environment flag remains enabled. This check is independent of player data. */
export function gameplayCompactSkillCompilerAvailableV2():boolean{
 return CLASSES.every(c=>Object.hasOwn(CLASS_NAMES_V2,c.id))&&CLASSES.length===9;
}
type Rpc=<T>(name:string,args:Record<string,unknown>)=>Promise<T>;
/** Internal read-only diagnostic callback; selected IDs never enter the
 * public response. It runs only after normal allocation validation. */
export type GameplayTalentAllocationReadV2=Readonly<{classId:ClassId;level:number;revision:number;selectedNodeIds:readonly string[]}>;
export async function readGameplayTreeV2(rpc:Rpc,accountId:string,state:GameState,version:number,includeSkills=false,reviewAllocation?:(allocation:GameplayTalentAllocationReadV2)=>void){
 const c=state.character;
 if(!c)return undefined;
 if(!Number.isSafeInteger(version)||version<1||state.account.longTermAccountScopeId!==accountId)return fail('scope');
 const row=await rpc<unknown>('read_gameplay_tree_server_v2',{p_account_id:accountId,p_character_id:c.id,p_expected_version:version});
 if(!record(row)||row.accountId!==accountId||row.characterId!==c.id||row.gameRevision!==version)return fail('read_scope');
 if(row.buildRevision===null&&row.nodes===null&&row.policyVersion===null)return undefined;
 if(!Number.isSafeInteger(row.buildRevision)||Number(row.buildRevision)<1||row.classId!==c.classId||row.policyVersion!==CONSTELLATION_POLICY_VERSION_V2)return fail('read_build');
 // A legitimately empty combat slot has no effects. The SQL reader returns
 // `false` for a non-combat/alternate slot; that is an explicit no-tree
 // result, not a malformed client payload. Treat it as legacy combat so an
 // alternate loadout cannot strand the durable gameplay command in a 503 loop.
 if(row.nodes===null&&row.slotEmpty===true)return undefined;
 if(row.nodes===false)return undefined;
 if(!Array.isArray(row.nodes)||row.slotEmpty===true)return fail('read_build');
 let skills:LoadoutSkillsV2|undefined;
 if(includeSkills){
  // Skill unlock authority is the relational character level, and the
  // combat snapshot uses the XP-derived level. Require them to agree.
  // Do not silently rebase one side of the validated selection.
  if(!Object.hasOwn(row,'skills')||!Number.isSafeInteger(row.characterLevel)||row.characterLevel!==c.level)return fail('skill_read_scope');
  if(!Number.isSafeInteger(c.xp)||c.xp<0||characterLevelFromXp(c.xp)!==c.level)return fail('skill_character_level_mismatch');
  if(row.skills!==null){
   const saved=parseLoadoutSkillsV2(row.skills);
   if(!saved)return fail('skill_selection');
   const completed=completeUnlockedSkillSlotsV2(saved,{classId:c.classId,level:skillUnlockLevelV2(c.level),ownedInstanceIds:new Set()},serverBuildCatalogV2({},{}),true);
   skills=compileGameplaySkillSelectionV2(c.classId,c.level,completed);
  }
 }
 const treeLevel=combinedClassCombatSkillProgress(c).level;
 const effects=compileGameplayTreeV2(c.classId,treeLevel,row.nodes),effectFamilies=compileGameplayTreeFamiliesV2(c.classId,treeLevel,row.nodes);
 reviewAllocation?.(Object.freeze({classId:c.classId,level:treeLevel,revision:Number(row.buildRevision),selectedNodeIds:Object.freeze([...row.nodes])}));
 // The exact allocation this build authorizes, carried so a hunt freezes
 // what it started with. Recording it is independent of the 2.0.6 talent
 // release gate, which decides only whether a settlement executes it.
 const talentAllocation={classId:c.classId,level:treeLevel,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:Object.freeze([...row.nodes].sort())};
 return {accountId,characterId:c.id,gameRevision:version,buildRevision:Number(row.buildRevision),effects,effectFamilies,talentAllocation,...(skills?{skills}: {})};
}

/** New encounter reservations freeze current stats. Unlike offline claims,
 * no elapsed legacy activity interval is reinterpreted here. */
export function encounterTreeAuthorityActiveV2(services:{statTreeAuthorityFromMs?:number},serverNow=Date.now()){
 const from=services.statTreeAuthorityFromMs;
 return Number.isSafeInteger(from)&&from!>0&&Number.isFinite(serverNow)&&serverNow>=from!;
}
export async function readEncounterTreeV2(services:{rpc:Rpc;statTreeAuthorityFromMs?:number},accountId:string,state:GameState,version:number,serverNow=Date.now(),includeSkills=false){
 if(!encounterTreeAuthorityActiveV2(services,serverNow))return undefined;
 // Only server-loaded state is accepted by callers. Older saves can lack
 // the redundant account marker; the SQL checks the actual relational owner.
 if(state.account.longTermAccountScopeId&&state.account.longTermAccountScopeId!==accountId)return fail('scope');
 const scoped={...state,account:{...state.account,longTermAccountScopeId:accountId}};
 return readGameplayTreeV2(services.rpc,accountId,scoped,version,includeSkills);
}
