/**
 * Hidden Enemy/Bosses 2.0 kit composer for the Classes/Skills V2 draft.
 *
 * One authoritative kit-building path per NEW solo encounter:
 * - normal/elite: seeded Enemy 2.0 traits (no second generic V2_ENEMY kit)
 * - boss: ONE regional handcrafted boss profile (no generic pressure phase)
 * Candidates MUST be persisted atomically and verified again before use.
 * Existing dungeon/Live/Q-mode and World Boss code never imports this module.
 */
import type {CombatantDefinition,AbilityDefinition,AbilityEffect,BossPhaseDefinition} from '../types';
import {
 ENEMY_V2_RULESET,ENEMY_V2_TRAITS,prepareEnemyV2,
 type EnemyV2ServerOptions,type EnemyV2Region,type EnemyV2Tier,
} from '../enemy-v2-prototype';
import {prepareAsterfallBossV2} from '../boss-v2-asterfall-prototype';
import {prepareRegionalBossV2} from '../boss-v2-regional-prototype';
import {prepareAsterfallBossCounterplayV2} from './boss-counterplay-asterfall-profile';
import {prepareRegionalBossCounterplayV2} from './boss-counterplay-regional-profile';
import {prepareWorldBossCounterplayV2} from './boss-counterplay-world-boss-profile';
import {preparePartyEventBossCounterplayV2} from './boss-counterplay-party-event-profile';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {prepareTierOneIntroEnemyV2,t1IntroArchetypeV2,introProfileV2} from './enemy-t1-intro-kit';

export const ENEMY_V2_KIT_VERSION='enemy-kit-composer-v1' as const;
const KIT_TAG='enemy-v2:kit:v1';
type EnemyKitPreviewV2=Readonly<{
 enemyId:string;
 kind:'normal'|'elite'|'boss';
 traitIds:readonly string[];
 profile:string;
 abilityNames:readonly string[];
 phaseNames:readonly string[];
}>;
interface EnemyKitCoreV2 {
 readonly kitVersion:typeof ENEMY_V2_KIT_VERSION;
 readonly ruleset:typeof ENEMY_V2_RULESET;
 readonly mode:'solo'|'party';
 /** Explicit opt-in only for isolated authored boss counterplay. Missing retains v1 receipts. */
 readonly bossProfileVersion?:2;
 readonly encounterId:string;
 /** Private, never expose through player-facing previews. */
 readonly seed:string;
 readonly region:EnemyV2Region;
 readonly equipmentTier:EnemyV2Tier;
 readonly eliteEnemyIds:readonly string[];
 readonly enemyIds:readonly string[];
 readonly bossIds:readonly string[];
 readonly baseEnemyDigest:string;
 readonly preparedEnemyDigest:string;
 readonly preparedEnemies:readonly CombatantDefinition[];
 readonly preview:readonly EnemyKitPreviewV2[];
 readonly worldBossId?:'hollowroot'|'sunscar'|'frostmarch';
 readonly partyEventFamily?:'broken_caravan'|'nightfall_hunt'|'broken_wards'|'lost_reliquary';
}
export interface EnemyKitCandidateV2 extends EnemyKitCoreV2 {
 readonly source:'unpersisted-candidate-v2';
}
export interface PersistedEnemyKitV2 extends EnemyKitCoreV2 {
 readonly source:'server-persisted-v2';
 readonly revision:number;
}
const permittedBossIds:Readonly<Record<EnemyV2Region,readonly string[]>>={
 asterfall:['BOSS_EXP_ROOT','BOSS_EXP_BELL','BOSS_WB_HOLLOWROOT','PARTY_EVENT_BOSS'],
 sunscar:['BOSS_EXP_SOLAR','BOSS_EXP_SPHINX','BOSS_WB_SUNSCAR','PARTY_EVENT_BOSS'],
 frostmarch:['BOSS_EXP_BELLBEAST','BOSS_EXP_CANTOR','BOSS_WB_FROSTMARCH','PARTY_EVENT_BOSS'],
};
function assert(condition:unknown,code:string):asserts condition{
 if(!condition)throw Error('combat_v2_enemy_kit_'+code);
}
const validId=(x:unknown):x is string=>
 typeof x==='string'&&x.length>0&&x.length<=128&&/^[A-Za-z0-9:_-]+$/.test(x);
const distinct=(ids:readonly string[])=>new Set(ids).size===ids.length;
const duplicateAbility=(entry:CombatantDefinition)=>{
 const ids=entry.abilities.map(x=>x.id);
 const phases=(entry.phases??[]).map(x=>x.id);
 return !distinct(ids)||!distinct(phases);
};
const originalArchetypes:Readonly<Record<string,string>>={
 guardian:'bulwark',bruiser:'berserker',executioner:'berserker',
 assassin:'predator',swarm:'predator',caster:'spellcaster',
 hexer:'hexer',support:'mender',
};
const baseIsUncompiled=(enemy:CombatantDefinition)=>(
 enemy.team==='enemies'&&enemy.role==='enemy'&&validId(enemy.id)&&
 Array.isArray(enemy.abilities)&&Array.isArray(enemy.tags??[])&&
 !(enemy.tags??[]).some(tag=>
  tag==='combat-v2-enemy'||tag.startsWith('enemy-v2:'))&&
 !enemy.abilities.some(ability=>/^ENEMY_V2_|^V2_ENEMY_|^ENEMY_T1_/.test(ability.id))&&
 !duplicateAbility(enemy)
);
const clone=(entry:CombatantDefinition):CombatantDefinition=>({
 ...entry,stats:{...entry.stats},tags:[...(entry.tags??[])],
 abilities:entry.abilities.map(a=>({...a,effects:a.effects.map(e=>({...e})),tags:a.tags?[...a.tags]:undefined})),
 phases:entry.phases?.map((p:BossPhaseDefinition)=>({...p,effects:p.effects.map((e:AbilityEffect)=>({...e}))})),
});
const sortedUnique=(ids:readonly string[])=>[...ids].sort();
const clonePreview=(x:EnemyKitPreviewV2):EnemyKitPreviewV2=>({
 enemyId:x.enemyId,kind:x.kind,profile:x.profile,
 traitIds:[...x.traitIds],abilityNames:[...x.abilityNames],
 phaseNames:[...x.phaseNames],
});

/** This produces a CANDIDATE only. A trusted transaction must persist it
 * exactly once, then return an authenticated PersistedEnemyKitV2 receipt.
 * It must not be called on retry/replay: load the frozen kit from storage. */
function prepareEnemyKitsForModeV2(
 enemies:readonly CombatantDefinition[],
 options:EnemyV2ServerOptions,
 mode:'solo'|'party',
 bossProfileVersion?:2,
):EnemyKitCandidateV2{
 assert(options&&options.ruleset===ENEMY_V2_RULESET,'missing_server_ruleset');
 assert(validId(options.encounterId)&&typeof options.serverSeed==='string'&&
  options.serverSeed.length>=8&&options.serverSeed.length<=256,
  'invalid_encounter_identity');
 assert((['asterfall','sunscar','frostmarch'] as string[]).includes(options.region)&&
   Number.isSafeInteger(options.equipmentTier)&&
   options.equipmentTier>=(mode==='solo'?1:2)&&options.equipmentTier<=5,'unsupported_region_or_tier');
 assert(Array.isArray(enemies)&&enemies.length>=1&&enemies.length<=4&&
  enemies.every(baseIsUncompiled)&&distinct(enemies.map(e=>e.id)),
  'unverified_or_already_compiled_enemy');
 const eliteIds=[...(options.eliteEnemyIds??[])];
 assert(eliteIds.every(validId)&&distinct(eliteIds)&&
  eliteIds.every(id=>enemies.some(e=>e.id===id&&!e.boss)),
  'invalid_elite_enemy_ids');
 const bossIds=enemies.filter(e=>e.boss===true).map(e=>e.id);
 assert(bossIds.length<=1&&bossIds.every(id=>permittedBossIds[options.region].includes(id)),
   'boss_requires_regional_profile');
 assert(bossProfileVersion===undefined||(bossProfileVersion===2&&mode==='solo'&&bossIds.length===1&&enemies.length===1),'invalid_boss_profile_version');
 const names=new Set<string>();
 const preview:EnemyKitPreviewV2[]=[];
 const prepared=enemies.map((base:CombatantDefinition)=>{
  let transformed:CombatantDefinition;
  let traitIds:string[]=[];
  let kind:EnemyKitPreviewV2['kind'];
  let profile:string;
  if(base.boss){
   kind='boss';
   transformed=prepareVersionedBoss(base,options.region,bossProfileVersion,options);
   profile=options.worldBossId?options.region+'-world-boss-v'+(bossProfileVersion??1):
     options.partyEventFamily?options.region+'-party-event-v'+(bossProfileVersion??1):
     options.region+'-boss-v'+(bossProfileVersion??1);
   assert(transformed!==base&&
     (transformed.tags??[]).some((t:string)=>t.startsWith('enemy-v2:boss-profile:')),
     'unrecognized_authored_boss');
   // Both boss prototypes replace phases; preserve pre-existing legacy phases
   // as part of a new-run-only compiled snapshot, never erase authored tells.
   transformed={...transformed,phases:[
      ...(base.phases??[]).map((p:BossPhaseDefinition)=>({...p,effects:p.effects.map((e:AbilityEffect)=>({...e}))})),
      ...(transformed.phases??[]).map((p:BossPhaseDefinition)=>({...p,effects:p.effects.map((e:AbilityEffect)=>({...e}))})),
   ]};
  }else{
   kind=eliteIds.includes(base.id)?'elite':'normal';
   if(options.equipmentTier===1){
    const archetype=t1IntroArchetypeV2(base);
    assert(archetype,'unsupported_t1_archetype');
    transformed=prepareTierOneIntroEnemyV2(base);
    profile=introProfileV2(archetype);
   }else{
    const result=prepareEnemyV2([base],options);
    transformed=result.enemies[0];
    traitIds=[...(result.preview[0]?.traitIds??[])];
    profile=result.preview[0]?.archetype??'unrolled';
   }
  }
  const next=clone(transformed);
  next.tags=[...(next.tags??[]),KIT_TAG];
  assert(next.team==='enemies'&&next.id===base.id&&
     next.name===base.name&&next.role===base.role&&
     next.level===base.level&&next.boss===base.boss&&
     !duplicateAbility(next),'duplicate_or_mutated_enemy_kit');
  // Require every new ability and phase ID to differ from the original;
  // never allow two independent kit compilers to touch a single enemy.
  const baselineIds=new Set(base.abilities.map((a:AbilityDefinition)=>a.id));
  const baselinePhases=new Set((base.phases??[]).map((p:BossPhaseDefinition)=>p.id));
  assert(next.abilities.filter((a:AbilityDefinition)=>!baselineIds.has(a.id)).every((a:AbilityDefinition)=>!names.has(base.id+':'+a.id))&&
    (next.phases??[]).filter((p:BossPhaseDefinition)=>!baselinePhases.has(p.id)).every((p:BossPhaseDefinition)=>!names.has(base.id+':phase:'+p.id)),
    'duplicate_authored_id');
  for(const a of next.abilities)names.add(base.id+':'+a.id);
  for(const p of next.phases??[])names.add(base.id+':phase:'+p.id);
  preview.push({
    enemyId:base.id,kind,traitIds,profile,
    abilityNames:next.abilities.filter((a:AbilityDefinition)=>!baselineIds.has(a.id)).map((a:AbilityDefinition)=>a.name),
    phaseNames:(next.phases??[]).filter((p:BossPhaseDefinition)=>!baselinePhases.has(p.id)).map((p:BossPhaseDefinition)=>p.name??p.id),
  });
  return next;
 });
 const enemyIds=enemies.map(e=>e.id);
 return {
  source:'unpersisted-candidate-v2',
  kitVersion:ENEMY_V2_KIT_VERSION,ruleset:ENEMY_V2_RULESET,mode,
  ...(bossProfileVersion===2?{bossProfileVersion}:{}),
  ...(options.worldBossId?{worldBossId:options.worldBossId}:{}),
  ...(options.partyEventFamily?{partyEventFamily:options.partyEventFamily}:{}),
  encounterId:options.encounterId,seed:options.serverSeed,
  region:options.region,equipmentTier:options.equipmentTier,
  eliteEnemyIds:sortedUnique(eliteIds),enemyIds,bossIds,
  baseEnemyDigest:enemyV2SnapshotDigest(enemies),
  preparedEnemyDigest:enemyV2SnapshotDigest(prepared),
  preparedEnemies:prepared.map(clone),preview:preview.map(clonePreview),
 };
}

function prepareVersionedBoss(base:CombatantDefinition,region:EnemyV2Region,version?:2,options?:EnemyV2ServerOptions){
 if(version===2){
  if(options?.worldBossId)return prepareWorldBossCounterplayV2(base,options.worldBossId,ENEMY_V2_RULESET);
  if(options?.partyEventFamily)return preparePartyEventBossCounterplayV2(base,options.partyEventFamily,ENEMY_V2_RULESET);
  return region==='asterfall'?prepareAsterfallBossCounterplayV2(base,ENEMY_V2_RULESET):prepareRegionalBossCounterplayV2(base,ENEMY_V2_RULESET);
 }
 return region==='asterfall'?prepareAsterfallBossV2(base,ENEMY_V2_RULESET):prepareRegionalBossV2(base,ENEMY_V2_RULESET);
}
/** Hidden, separate solo-only candidate entry. Ordinary callers still select v1. */
export function prepareSoloBossCounterplayKitsV2(enemies:readonly CombatantDefinition[],options:EnemyV2ServerOptions):EnemyKitCandidateV2{
 return prepareEnemyKitsForModeV2(enemies,options,'solo',2);
}
export function prepareWorldBossCounterplayKitsV2(enemies:readonly CombatantDefinition[],options:EnemyV2ServerOptions):EnemyKitCandidateV2{
 assert(options.worldBossId,'world_boss_id_required');
 return prepareEnemyKitsForModeV2(enemies,options,'solo',2);
}
export function preparePartyEventBossCounterplayKitsV2(enemies:readonly CombatantDefinition[],options:EnemyV2ServerOptions):EnemyKitCandidateV2{
 assert(options.partyEventFamily,'party_event_family_required');
 return prepareEnemyKitsForModeV2(enemies,options,'solo',2);
}
export function prepareSoloEnemyKitsV2(
 enemies:readonly CombatantDefinition[],options:EnemyV2ServerOptions,
):EnemyKitCandidateV2{return prepareEnemyKitsForModeV2(enemies,options,'solo');}
export function preparePartyEnemyKitsV2(
 enemies:readonly CombatantDefinition[],options:EnemyV2ServerOptions,
):EnemyKitCandidateV2{return prepareEnemyKitsForModeV2(enemies,options,'party');}

/** Structural proof only; the caller MUST additionally check authoritative
 * persisted ownership, kit digest, receipt revision and combat digest through
 * its authenticated persistence callback before executing combat. */
function verifyPersistedEnemyKitsForModeV2(
 baseEnemies:readonly CombatantDefinition[],
 snapshot:PersistedEnemyKitV2,
 mode:'solo'|'party',
):{readonly enemies:readonly CombatantDefinition[];readonly preview:readonly EnemyKitPreviewV2[]}{
 assert(snapshot&&snapshot.source==='server-persisted-v2'&&
   snapshot.kitVersion===ENEMY_V2_KIT_VERSION&&snapshot.ruleset===ENEMY_V2_RULESET&&
   snapshot.mode===mode&&validId(snapshot.encounterId)&&
   typeof snapshot.seed==='string'&&snapshot.seed.length>=8&&snapshot.seed.length<=256&&
   Number.isSafeInteger(snapshot.revision)&&snapshot.revision>=1,'invalid_stored_kit');
 assert((['asterfall','sunscar','frostmarch'] as string[]).includes(snapshot.region)&&
   Number.isSafeInteger(snapshot.equipmentTier)&&snapshot.equipmentTier>=(mode==='solo'?1:2)&&
   snapshot.equipmentTier<=5,'invalid_stored_region_or_tier');
 assert(Array.isArray(baseEnemies)&&Array.isArray(snapshot.enemyIds)&&
   Array.isArray(snapshot.preparedEnemies)&&Array.isArray(snapshot.bossIds)&&
   Array.isArray(snapshot.eliteEnemyIds)&&Array.isArray(snapshot.preview)&&
   baseEnemies.length>=1&&baseEnemies.length<=4&&
   snapshot.enemyIds.length===baseEnemies.length&&
   snapshot.preparedEnemies.length===baseEnemies.length&&
   snapshot.preview.length===baseEnemies.length,'invalid_stored_kit_size');
 assert(baseEnemies.every(baseIsUncompiled)&&distinct(snapshot.enemyIds)&&
    distinct(snapshot.bossIds)&&snapshot.bossIds.length<=1&&
    distinct(snapshot.eliteEnemyIds)&&
    snapshot.eliteEnemyIds.every((id:string)=>snapshot.enemyIds.includes(id)&&!snapshot.bossIds.includes(id)),
   'invalid_stored_enemy_membership');
 assert(snapshot.baseEnemyDigest===enemyV2SnapshotDigest(baseEnemies)&&
   snapshot.preparedEnemyDigest===enemyV2SnapshotDigest(snapshot.preparedEnemies),
   'stored_kit_digest_mismatch');
 assert(snapshot.preview.every((p:EnemyKitPreviewV2)=>p&&typeof p==='object'&&validId(p.enemyId)&&
   ['normal','elite','boss'].includes(p.kind)&&
   typeof p.profile==='string'&&p.profile.length<=80&&
   Array.isArray(p.traitIds)&&p.traitIds.length<=2&&
   p.traitIds.every((id:string)=>typeof id==='string'&&id.length<=40)&&
   Array.isArray(p.abilityNames)&&p.abilityNames.length<=32&&
   Array.isArray(p.phaseNames)&&p.phaseNames.length<=16&&
   [...p.abilityNames,...p.phaseNames].every((name:string)=>
     typeof name==='string'&&name.length>0&&name.length<=120)),
   'invalid_stored_preview');
 assert(snapshot.enemyIds.every((id,i)=>id===baseEnemies[i].id&&
   id===snapshot.preparedEnemies[i].id&&id===snapshot.preview[i].enemyId),
   'stored_kit_order_mismatch');
 const actualBossIds=snapshot.preparedEnemies.filter((e:CombatantDefinition)=>e.boss===true).map((e:CombatantDefinition)=>e.id);
 assert(JSON.stringify(actualBossIds)===JSON.stringify(snapshot.bossIds)&&
   snapshot.bossIds.every((id:string)=>permittedBossIds[snapshot.region].includes(id)),
   'invalid_stored_boss_profile');
 assert(snapshot.bossProfileVersion===undefined||(snapshot.bossProfileVersion===2&&mode==='solo'&&actualBossIds.length===1&&baseEnemies.length===1),'invalid_stored_boss_profile_version');
 assert(snapshot.worldBossId===undefined||(['hollowroot','sunscar','frostmarch'] as string[]).includes(snapshot.worldBossId),'invalid_stored_world_boss_id');
 assert(snapshot.partyEventFamily===undefined||(['broken_caravan','nightfall_hunt','broken_wards','lost_reliquary'] as string[]).includes(snapshot.partyEventFamily),'invalid_stored_party_event_family');
 assert(!(snapshot.worldBossId&&snapshot.partyEventFamily),'stored_kit_has_both_world_boss_and_party_event');
 for(let i=0;i<baseEnemies.length;i++){
  const base=baseEnemies[i],next=snapshot.preparedEnemies[i],p=snapshot.preview[i];
  assert(next.team==='enemies'&&next.role===base.role&&next.name===base.name&&
   next.level===base.level&&next.boss===base.boss&&
   (next.tags??[]).filter((t:string)=>t===KIT_TAG).length===1&&
   !duplicateAbility(next),'invalid_stored_enemy_identity');
  const baseAbilityIds=new Set(base.abilities.map((a:AbilityDefinition)=>a.id));
  const preservedAbilities=next.abilities.filter((a:AbilityDefinition)=>baseAbilityIds.has(a.id));
  const basePhaseIds=new Set((base.phases??[]).map((p:BossPhaseDefinition)=>p.id));
  const preservedPhases=(next.phases??[]).filter((p:BossPhaseDefinition)=>basePhaseIds.has(p.id));
  assert(enemyV2SnapshotDigest(preservedAbilities)===enemyV2SnapshotDigest(base.abilities)&&
    enemyV2SnapshotDigest(preservedPhases)===enemyV2SnapshotDigest(base.phases??[])&&
    (base.tags??[]).every((tag:string)=>(next.tags??[]).includes(tag)),
    'original_enemy_kit_mutated');
  // Preview names are part of the authoritative encounter contract. A
  // persisted row must not invent an ability/phase that the frozen kit lacks.
  const addedAbilities=next.abilities.filter((a:AbilityDefinition)=>
    !baseAbilityIds.has(a.id)).map((a:AbilityDefinition)=>a.name);
  const addedPhases=(next.phases??[]).filter((p:BossPhaseDefinition)=>
    !basePhaseIds.has(p.id)).map((p:BossPhaseDefinition)=>p.name??p.id);
  assert(JSON.stringify(p.abilityNames)===JSON.stringify(addedAbilities)&&
    JSON.stringify(p.phaseNames)===JSON.stringify(addedPhases),
    'stored_preview_mechanics_mismatch');
  if(base.boss)
   assert(enemyV2SnapshotDigest(next.stats)===enemyV2SnapshotDigest(base.stats),
     'boss_base_stats_mutated');
  assert((base.boss===true)===(p.kind==='boss')&&
   (!base.boss||next.tags?.some((t:string)=>t.startsWith('enemy-v2:boss-profile:'))),
   'invalid_stored_enemy_profile');
  if(!base.boss){
   assert((p.kind==='normal'||p.kind==='elite')&&
     p.kind===(snapshot.eliteEnemyIds.includes(base.id)?'elite':'normal'),
     'invalid_stored_elite_kind');
  }
  assert(p.traitIds.length<=(p.kind==='elite'&&snapshot.equipmentTier>=3?2:1)&&
    distinct(p.traitIds),'invalid_stored_trait_count');
  if(!base.boss&&snapshot.equipmentTier===1){
   const archetype=t1IntroArchetypeV2(base);
   assert(archetype&&p.profile===introProfileV2(archetype)&&p.traitIds.length===0,'invalid_stored_t1_intro_profile');
   const regenerated=prepareTierOneIntroEnemyV2(base);
   const expected=clone({...regenerated,tags:[...(regenerated.tags??[]),KIT_TAG]});
   assert(enemyV2SnapshotDigest(next)===enemyV2SnapshotDigest(expected),'stored_t1_intro_kit_mismatch');
  }else if(!base.boss){
   const actual=(next.tags??[]).filter((t:string)=>t.startsWith('enemy-v2:trait:'))
     .map((t:string)=>t.slice('enemy-v2:trait:'.length));
   const archetypes=(next.tags??[]).filter((t:string)=>t.startsWith('enemy-v2:archetype:'))
     .map((t:string)=>t.slice('enemy-v2:archetype:'.length));
   const old=(base.tags??[]).find((t:string)=>t.startsWith('pve:archetype:'))?.slice('pve:archetype:'.length);
   const group=new Set<string>();
   for(const trait of actual){
    const spec=ENEMY_V2_TRAITS[trait as keyof typeof ENEMY_V2_TRAITS];
    assert(spec?.implemented===true,'stored_unimplemented_trait');
    if(spec.group!=='control'){
     assert(!group.has(spec.group),'stored_incompatible_trait_groups');
     group.add(spec.group);
    }
   }
   assert(JSON.stringify(actual)===JSON.stringify(p.traitIds)&&
     p.profile===(archetypes[0]??'unrolled')&&archetypes.length<2&&
     (archetypes.length===0||originalArchetypes[old??'']===archetypes[0]),
     'stored_trait_evidence_mismatch');
   // Recompose every seeded kit, including unrolled normals. A self-consistent
   // digest is not evidence that the trusted source selected these mechanics.
   const replay=prepareEnemyV2([base],{ruleset:ENEMY_V2_RULESET,serverSeed:snapshot.seed,
    encounterId:snapshot.encounterId,region:snapshot.region,equipmentTier:snapshot.equipmentTier,
    eliteEnemyIds:snapshot.eliteEnemyIds});
   const expected=clone({...replay.enemies[0],tags:[...(replay.enemies[0].tags??[]),KIT_TAG]});
   assert(enemyV2SnapshotDigest(next)===enemyV2SnapshotDigest(expected),'stored_seeded_enemy_kit_mismatch');
   assert(JSON.stringify(p.traitIds)===JSON.stringify(replay.preview[0]?.traitIds??[])&&
    p.profile===(replay.preview[0]?.archetype??'unrolled'),'stored_seeded_enemy_preview_mismatch');
  }else{
   const expectedProfile=snapshot.worldBossId?snapshot.region+'-world-boss-v'+(snapshot.bossProfileVersion??1):
     snapshot.partyEventFamily?snapshot.region+'-party-event-v'+(snapshot.bossProfileVersion??1):
     snapshot.region+'-boss-v'+(snapshot.bossProfileVersion??1);
   assert(p.profile===expectedProfile&&
    p.traitIds.length===0&&
    (next.tags??[]).filter((t:string)=>t.startsWith('enemy-v2:boss-profile:')).length===1,
    'stored_boss_profile_mismatch');
   // Re-derive the exact stored version, never upgrade an in-flight kit.
   const snapshotOptions:EnemyV2ServerOptions|undefined=snapshot.worldBossId||snapshot.partyEventFamily?
     {ruleset:ENEMY_V2_RULESET,serverSeed:snapshot.seed,encounterId:snapshot.encounterId,
      region:snapshot.region,equipmentTier:snapshot.equipmentTier,
      ...(snapshot.worldBossId?{worldBossId:snapshot.worldBossId}:{}),
      ...(snapshot.partyEventFamily?{partyEventFamily:snapshot.partyEventFamily}:{})}:undefined;
   const authored=prepareVersionedBoss(base,snapshot.region,snapshot.bossProfileVersion,snapshotOptions);
   assert(authored!==base,'stored_boss_authored_source_unavailable');
   const expected=clone({...authored,phases:[...(base.phases??[]),...(authored.phases??[])],tags:[...(authored.tags??[]),KIT_TAG]});
   assert(enemyV2SnapshotDigest(next)===enemyV2SnapshotDigest(expected),'stored_boss_authored_kit_mismatch');
  }
 }
 return {
  enemies:snapshot.preparedEnemies.map(clone),
  preview:snapshot.preview.map(clonePreview),
 };
}


export function verifyPersistedEnemyKitsV2(
 baseEnemies:readonly CombatantDefinition[],snapshot:PersistedEnemyKitV2,
){return verifyPersistedEnemyKitsForModeV2(baseEnemies,snapshot,'solo');}
export function verifyPersistedPartyEnemyKitsV2(
 baseEnemies:readonly CombatantDefinition[],snapshot:PersistedEnemyKitV2,
){return verifyPersistedEnemyKitsForModeV2(baseEnemies,snapshot,'party');}
