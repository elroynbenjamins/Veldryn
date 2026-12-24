import {createHash} from 'node:crypto';
import {simulateCombat,simulateCombatWithServerAuthoritiesV2} from './engine';
import {issueFrozenStatTreeGrantV2,statTreeEffectGemAuthorityEnabledV2} from './v2/effect-gem-private-damage-authority';
import {combatantFromVerifiedSnapshot,type VerifiedCombatSnapshot} from './snapshot-adapter';
import type {AbilityDefinition,CombatantDefinition,CombatInput,CombatResult,DamageType} from './types';
import {SUNSCAR_BOSSES_V20,SUNSCAR_ENEMIES_V20,type SunscarBossV20,type SunscarEnemyV20,type SunscarZoneId} from '../content/sunscar-region-v20';
import {settleVerifiedRegionalGemEncounterV1,type RegionalGemEncounterKindV1,type RegionalGemSettlementResultV1,type RegionalGemSettlementRpcV1} from '../equipment/gems/regional-gem-settlement-v1';

export type RegionalCombatEncounterKindV1='standard'|'elite'|'regional_boss';

export interface RegionalCombatCatalogEntryV1{
  encounterId:string;
  zoneId:SunscarZoneId;
  kind:RegionalCombatEncounterKindV1;
  contentId:string;
  name:string;
  level:number;
}

export const SUNSCAR_REGIONAL_COMBAT_CATALOG_V1:readonly RegionalCombatCatalogEntryV1[]=[
  {encounterId:'REGCOM_SUN_006_STANDARD',zoneId:'ZONE_006',kind:'standard',contentId:'SUNMON_001',name:'Saffron Gate Patrol',level:25},
  {encounterId:'REGCOM_SUN_007_ELITE',zoneId:'ZONE_007',kind:'elite',contentId:'SUNMON_005',name:'Sunspine Elite',level:32},
  {encounterId:'REGCOM_SUN_008_ELITE',zoneId:'ZONE_008',kind:'elite',contentId:'SUNMON_010',name:'Mirage Basin Elite',level:38},
  {encounterId:'REGCOM_SUN_009_ELITE',zoneId:'ZONE_009',kind:'elite',contentId:'SUNMON_014',name:'Observatory Elite',level:43},
  {encounterId:'REGCOM_SUN_010_BOSS',zoneId:'ZONE_010',kind:'regional_boss',contentId:'BOSS_002',name:'The Sand Tyrant',level:45},
] as const;

export interface VerifiedRegionalPlayerV1{
  snapshot:VerifiedCombatSnapshot;
  abilities:readonly AbilityDefinition[];
  /** Extra verified, server-derived data frozen with the reservation's player definition. */
  extra?:Readonly<Record<string,unknown>>;
}
export interface RegionalCombatAuthorizerV1{
  loadVerifiedPlayer(input:{accountId:string;characterId:string;encounter:RegionalCombatCatalogEntryV1}):Promise<VerifiedRegionalPlayerV1>;
  assertEncounterUnlocked(input:{accountId:string;characterId:string;encounter:RegionalCombatCatalogEntryV1}):Promise<void>;
}
/** The keystone effect families a saved Stat Tree grants, frozen into the
 * reservation's player definition when it is made. Executing them has its own release gate: a
 * receipt that carries families still resolves without them while the gate is
 * unset, so a reservation is never invalidated by the gate moving. */
export const REGIONAL_KEYSTONE_GRANT_VERSION_V1='regional-keystones-v2-20261221' as const;
/** Mirrors KEYSTONE_EFFECT_GRADE_V2. Declared here rather than imported so the
 * live Edge lane gains no Stat Tree import; the grant test asserts they agree. */
export const REGIONAL_KEYSTONE_GRADE_V1=3 as const;
export interface RegionalStatTreeEffectGrantV1{
  version:typeof REGIONAL_KEYSTONE_GRANT_VERSION_V1;
  grade:typeof REGIONAL_KEYSTONE_GRADE_V1;
  buildRevision:number;
  families:readonly string[];
}
export interface RegionalCombatReservationV1{
  receiptId:string;
  requestId:string;
  requestHash:string;
  accountId:string;
  characterId:string;
  encounterId:string;
  zoneId:SunscarZoneId;
  kind:RegionalCombatEncounterKindV1;
  contentId:string;
  serverSeed:string;
  player:CombatantDefinition;
  createdAtMs:number;
}
export interface RegionalCombatReplayCueV1{
  atMs:number;
  type:'cast'|'phase'|'interrupt'|'damage'|'heal'|'shield'|'down'|'victory'|'wipe'|'timeout';
  actorName?:string;
  targetName?:string;
  abilityName?:string;
  amount?:number;
  playerHp?:number;
  bossHp?:number;
  critical?:boolean;
  absorbed?:number;
}
export interface RegionalCombatStoredResultV1{
  receiptId:string;
  victory:boolean;
  reason:CombatResult['reason'];
  durationMs:number;
  eventDigest:string;
  damageDone:number;
  healingDone:number;
  playerHp:number;
  playerMaxHp:number;
  playerName:string;
  enemyHp:number;
  enemyMaxHp:number;
  enemyName:string;
  replayCues:RegionalCombatReplayCueV1[];
}
export interface RegionalCombatStoreV1{
  reserve(input:RegionalCombatReservationV1):Promise<RegionalCombatReservationV1>;
  load(receiptId:string):Promise<RegionalCombatReservationV1>;
  readResult(receiptId:string):Promise<RegionalCombatStoredResultV1|undefined>;
  commitResult(input:RegionalCombatStoredResultV1):Promise<{duplicate:boolean;result:RegionalCombatStoredResultV1}>;
}
/** A boss fight resolved outside the shared combat engine (the 2.0 story-boss engine). */
export type RegionalBossOutcomeV1=Omit<RegionalCombatStoredResultV1,'receiptId'>;
export interface RegionalCombatRuntimeDepsV1{
  /** Resolves a regional boss from its frozen reservation. Returning undefined (for
   * example a reservation made before this resolver existed) falls back to the engine. */
  resolveBoss?(reservation:RegionalCombatReservationV1,seed:string):RegionalBossOutcomeV1|undefined;
  store:RegionalCombatStoreV1;
  authorizer:RegionalCombatAuthorizerV1;
  rewards:RegionalGemSettlementRpcV1;
  randomId():string;
  randomSeed():string;
  nowMs():number;
}
export interface RegionalCombatResolutionV1{
  result:RegionalCombatStoredResultV1;
  reward?:RegionalGemSettlementResultV1;
  duplicate:boolean;
}

const damageType=(value:string):DamageType=>value==='poison'?'nature':value as DamageType;
const neutralDefense=(armor:number,ward:number)=>Math.max(0,Math.round((armor+ward)/2));
function basicAbility(id:string,name:string,type:DamageType,coeff=1):AbilityDefinition{
  return {id,name,cooldownMs:6500,castTimeMs:600,target:'current_target',priority:70,effects:[{kind:'damage',coeff,damageType:type}]};
}
function enemyDefinition(source:SunscarEnemyV20,elite:boolean):CombatantDefinition{
  const multiplier=elite?1.8:1;
  return {
    id:source.id,name:source.name,team:'enemies',role:'enemy',level:source.level,
    stats:{
      maxHp:Math.round(source.stats.maxHp*multiplier),
      attackPower:Math.round(source.stats.power*multiplier),
      healingPower:source.stats.healingPower,
      defense:Math.round(neutralDefense(source.stats.armor,source.stats.ward)*multiplier),
      accuracy:source.stats.accuracy,
      evasion:source.stats.evasion,
      critChance:source.stats.critChance,
      critMultiplier:source.stats.critDamage,
      haste:source.stats.haste,
    },
    basicAttackMs:2600,basicAttackCoeff:.72,
    abilities:[basicAbility(source.id+':SIGNATURE',source.signatureMechanic.split(':')[0],damageType(source.damageType),elite?1.35:1.05)],
    tags:elite?['elite',source.zoneId]:[source.zoneId],
  };
}
function bossDefinition(source:SunscarBossV20):CombatantDefinition{
  const primary=damageType(source.damageTypes[0]??'physical');
  return {
    id:source.id,name:source.name,team:'enemies',role:'enemy',level:source.level,boss:true,
    stats:{
      maxHp:source.stats.maxHp,
      attackPower:source.stats.power,
      healingPower:source.stats.healingPower,
      defense:neutralDefense(source.stats.armor,source.stats.ward),
      accuracy:source.stats.accuracy,
      evasion:source.stats.evasion,
      critChance:source.stats.critChance,
      critMultiplier:source.stats.critDamage,
      haste:source.stats.haste,
    },
    basicAttackMs:2500,basicAttackCoeff:.78,
    abilities:[
      basicAbility(source.id+':STRIKE',source.telegraphedMechanics[0]??'Boss Strike',primary,1.25),
      {id:source.id+':PRESSURE',name:source.telegraphedMechanics[1]??'Regional Pressure',cooldownMs:10500,castTimeMs:1400,target:'all_enemies',priority:90,interruptible:true,effects:[{kind:'damage',coeff:.82,damageType:primary}]},
    ],
    phases:source.phases.filter(phase=>phase.startsAtHpFraction<1).map(phase=>({id:source.id+':'+phase.id,name:phase.name,hpPct:phase.startsAtHpFraction,target:'all_enemies',effects:[{kind:'damage',coeff:.42,damageType:primary}]})),
    tags:['regional_boss',source.zoneId],
  };
}
export function regionalCombatCatalogEntryV1(encounterId:string){return SUNSCAR_REGIONAL_COMBAT_CATALOG_V1.find(row=>row.encounterId===encounterId);}
export function buildRegionalCombatEnemyV1(entry:RegionalCombatCatalogEntryV1):CombatantDefinition{
  if(entry.kind==='regional_boss'){
    const boss=SUNSCAR_BOSSES_V20.find(row=>row.id===entry.contentId&&row.zoneId===entry.zoneId);
    if(!boss)throw new Error('regional_boss_content_missing');
    return bossDefinition(boss);
  }
  const enemy=SUNSCAR_ENEMIES_V20.find(row=>row.id===entry.contentId&&row.zoneId===entry.zoneId);
  if(!enemy)throw new Error('regional_enemy_content_missing');
  return enemyDefinition(enemy,entry.kind==='elite');
}
function gemKind(kind:RegionalCombatEncounterKindV1):RegionalGemEncounterKindV1{return kind==='standard'?'enemy':kind;}
function resultDigest(result:CombatResult){return createHash('sha256').update(JSON.stringify(result.events)).digest().toString('hex');}
function regionalReplayCuesV1(result:CombatResult):RegionalCombatReplayCueV1[]{
  const defs=[...result.players,...result.enemies].map(row=>row.definition),names=new Map(defs.map(row=>[row.id,row.name])),abilities=new Map<string,string>();
  for(const def of defs)for(const ability of def.abilities)abilities.set(ability.id,ability.name);
  for(const def of defs)for(const phase of def.phases??[])abilities.set(phase.id,phase.name??phase.id.replace(/_/g,' '));
  const important:RegionalCombatReplayCueV1[]=[],actions:RegionalCombatReplayCueV1[]=[];
  for(const event of result.events){
    const base={atMs:event.atMs,actorName:event.actorId?names.get(event.actorId):undefined,targetName:event.targetId?names.get(event.targetId):undefined,abilityName:event.abilityId?(abilities.get(event.abilityId)??(event.abilityId==='BASIC'?'Basic Attack':event.abilityId)):undefined};
    if(event.type==='phase')important.push({...base,type:'phase'});
    else if(event.type==='cast_start')important.push({...base,type:'cast'});
    else if(event.type==='interrupt')important.push({...base,type:'interrupt'});
    else if(event.type==='down'||event.type==='death')important.push({...base,type:'down'});
    else if(event.type==='damage'&&event.amount!==undefined&&(event.critical||event.abilityId!=='BASIC'))actions.push({...base,type:'damage',amount:Number(event.amount.toFixed(2)),...(event.critical?{critical:true}:{}),...(event.absorbed?{absorbed:Number(event.absorbed.toFixed(2))}:{})});
    else if(event.type==='heal'&&event.amount!==undefined)actions.push({...base,type:'heal',amount:Number(event.amount.toFixed(2))});
    else if(event.type==='shield'&&event.amount!==undefined)actions.push({...base,type:'shield',amount:Number(event.amount.toFixed(2))});
    else if(event.type==='combat_end')important.push({atMs:event.atMs,type:result.reason});
  }
  const sampled=actions.length<=14?actions:Array.from({length:14},(_,i)=>actions[Math.min(actions.length-1,Math.floor(i*actions.length/14))]);
  return [...important,...sampled].sort((a,b)=>a.atMs-b.atMs).slice(0,24);
}

export async function startRegionalCombatV1(deps:RegionalCombatRuntimeDepsV1,input:{accountId:string;characterId:string;encounterId:string;requestId:string;tonicId?:string}):Promise<RegionalCombatReservationV1>{
  if(!/^[a-zA-Z0-9_-]{8,128}$/.test(input.requestId))throw new Error('invalid_request');
  const encounter=regionalCombatCatalogEntryV1(input.encounterId);if(!encounter)throw new Error('unknown_regional_encounter');
  await deps.authorizer.assertEncounterUnlocked({accountId:input.accountId,characterId:input.characterId,encounter});
  const verified=await deps.authorizer.loadVerifiedPlayer({accountId:input.accountId,characterId:input.characterId,encounter});
  if(verified.snapshot.characterId!==input.characterId)throw new Error('regional_snapshot_character_mismatch');
  const player={...combatantFromVerifiedSnapshot(verified.snapshot,[...verified.abilities]),...(verified.extra??{})};
  const requestHash=createHash('sha256').update(JSON.stringify({characterId:input.characterId,encounterId:encounter.encounterId,...(input.tonicId?{tonicId:input.tonicId}:{})})).digest().toString('hex');
  const reservation:RegionalCombatReservationV1={
    receiptId:deps.randomId(),requestId:input.requestId,requestHash,accountId:input.accountId,characterId:input.characterId,
    encounterId:encounter.encounterId,zoneId:encounter.zoneId,kind:encounter.kind,contentId:encounter.contentId,
    serverSeed:deps.randomSeed(),player,createdAtMs:deps.nowMs(),
  };
  return deps.store.reserve(reservation);
}

export async function resolveRegionalCombatV1(deps:RegionalCombatRuntimeDepsV1,input:{accountId:string;receiptId:string}):Promise<RegionalCombatResolutionV1>{
  const prior=await deps.store.readResult(input.receiptId);
  if(prior){
    if((await deps.store.load(input.receiptId)).accountId!==input.accountId)throw new Error('regional_combat_owner_mismatch');
    const reservation=await deps.store.load(input.receiptId);
    const reward=prior.victory?await settleVerifiedRegionalGemEncounterV1(deps.rewards,{accountId:input.accountId,receiptKey:'regional:'+reservation.receiptId,zoneId:reservation.zoneId,kind:gemKind(reservation.kind),victory:true}):undefined;
    return {result:prior,reward,duplicate:true};
  }
  const reservation=await deps.store.load(input.receiptId);
  if(reservation.accountId!==input.accountId)throw new Error('regional_combat_owner_mismatch');
  const encounter=regionalCombatCatalogEntryV1(reservation.encounterId);
  if(!encounter||encounter.zoneId!==reservation.zoneId||encounter.contentId!==reservation.contentId||encounter.kind!==reservation.kind)throw new Error('regional_combat_receipt_content_mismatch');
  const seed='regional:'+reservation.serverSeed+':'+reservation.receiptId;
  const bossOutcome=encounter.kind==='regional_boss'?deps.resolveBoss?.(reservation,seed):undefined;
  const stored:RegionalCombatStoredResultV1=bossOutcome?{...bossOutcome,receiptId:reservation.receiptId}:engineResult(reservation,encounter,seed);
  const committed=await deps.store.commitResult(stored);
  const reward=committed.result.victory?await settleVerifiedRegionalGemEncounterV1(deps.rewards,{accountId:input.accountId,receiptKey:'regional:'+reservation.receiptId,zoneId:reservation.zoneId,kind:gemKind(reservation.kind),victory:true}):undefined;
  return {result:committed.result,reward,duplicate:committed.duplicate};
}
/** Issue the frozen build's keystone grant for this encounter.
 *
 * The reservation is the server's own record of the saved build, so the digest
 * is taken from it and never from a live re-read: a build edited after the
 * reservation cannot change what this encounter executes. The grant needs the
 * 2.0 runtime, so a legacy receipt that somehow carries families is refused
 * rather than silently resolved without them.
 *
 * Returns undefined while the grant's gate is unset, which is every deployment
 * today: the regional replay is then byte-identical to the one it ships. */
function regionalKeystoneGrantV1(input:CombatInput,reservation:RegionalCombatReservationV1,runtimeV2:boolean){
  // Frozen inside the player definition, which is the only part of the
  // reservation the receipt store persists verbatim: the same place the
  // skill-tree receipt above lives, so no new persisted column is needed.
  const grant=(reservation.player as CombatantDefinition&{statTreeEffectGrant?:RegionalStatTreeEffectGrantV1}).statTreeEffectGrant;
  if(grant===undefined)return undefined;
  if(grant.version!==REGIONAL_KEYSTONE_GRANT_VERSION_V1||grant.grade!==REGIONAL_KEYSTONE_GRADE_V1||
    !Number.isSafeInteger(grant.buildRevision)||grant.buildRevision<1||!Array.isArray(grant.families)||
    !grant.families.length||grant.families.some(id=>typeof id!=='string'||!id)||
    new Set(grant.families).size!==grant.families.length)throw Error('invalid_regional_keystone_receipt');
  if(!runtimeV2)throw Error('invalid_regional_keystone_receipt');
  if(!statTreeEffectGemAuthorityEnabledV2())return undefined;
  const digest=createHash('sha256').update(JSON.stringify([reservation.accountId,reservation.characterId,
    reservation.receiptId,grant.version,grant.buildRevision,[...grant.families].sort()])).digest('hex');
  return issueFrozenStatTreeGrantV2(input,{actorId:reservation.player.id,buildDigest:digest,
    families:grant.families},buildDigest=>buildDigest===digest);
}
function engineResult(reservation:RegionalCombatReservationV1,encounter:RegionalCombatCatalogEntryV1,seed:string):RegionalCombatStoredResultV1{
  const enemy=buildRegionalCombatEnemyV1(encounter);
  const input={seed,players:[structuredClone(reservation.player)],enemies:[enemy],maxDurationMs:180000};
  const version=(reservation.player as CombatantDefinition&{regionalSkillTreeVersion?:string}).regionalSkillTreeVersion;
  if(version!==undefined&&(version!=='regional-skills-v2-20261210'||!reservation.player.combatV2))throw Error('invalid_regional_skill_tree_receipt');
  const grant=regionalKeystoneGrantV1(input,reservation,version!==undefined);
  const combat=version?simulateCombatWithServerAuthoritiesV2(input,{aiPolicy:'tactical',...(grant?{privateDamageGem:grant}:{})}):simulateCombat(input);
  return {
    receiptId:reservation.receiptId,victory:combat.victory,reason:combat.reason,durationMs:combat.durationMs,eventDigest:resultDigest(combat),
    damageDone:Number(combat.players[0].damageDone.toFixed(2)),healingDone:Number(combat.players[0].healingDone.toFixed(2)),
    playerHp:Number(combat.players[0].hp.toFixed(2)),playerMaxHp:Number(combat.players[0].definition.stats.maxHp.toFixed(2)),playerName:combat.players[0].definition.name,
    enemyHp:Number(combat.enemies[0].hp.toFixed(2)),enemyMaxHp:Number(combat.enemies[0].definition.stats.maxHp.toFixed(2)),enemyName:combat.enemies[0].definition.name,
    replayCues:regionalReplayCuesV1(combat),
  };
}
