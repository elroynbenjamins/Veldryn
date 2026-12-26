import type {WorldBossGuardPortReviewV2} from './v2/world-boss-preparation-review';
import type {ProtectionTraceV2} from './v2/world-boss-protection-review';
import {SIMPLIFIED_STAT_TAG_V2,temporarySpeedProjectionQA} from './v2/simplified-speed-policy';
import {secondaryOffenseAttackPowerV2,SECONDARY_OFFENSE_TAG_V2} from './v2/secondary-offense';
import {captureVisualStateFrameV2,type VisualStateFrameReviewV2} from './v2/visual-state-frames-review';
import { clamp, defenseMitigation, damageAfterMitigation, hitChance, roleAdjustedAttackPower } from './calculations';
import { CombatRng,ActionStreamRngReview,ACTION_STREAM_RNG_QA_V1,ACTION_STREAM_RNG_QA_V2,type ActionStreamRngReviewPolicy } from './deterministic-rng';
import {applyEnemyV2Periodic,applyEnemyV2Modifier,enemyV2AllowedShieldAmount} from './enemy-v2-status-rules';
import {authorizeEnemyV2EngineExecution,type EnemyV2EngineAuthority} from './v2/enemy-engine-authority';
import {authorizeEquipmentV2TraitEngine,type EquipmentV2TraitEngineAuthority} from './v2/equipment-trait-engine-authority';
import {authorizePartySyncV2,type PartySyncAuthorityV2,type PartySyncRuntimeStatV2} from './v2/party-sync-authority';
import {CRITICAL_SUPPORT_HP_V2,supportV2,tankV2,damageV2,emergencySupportRankV2,supportTargetsV2,incomingBossPressureV2,predictiveShieldTargetsV2,ordinaryHealSufficientV2,tankProtectionDecisionV2,damageTacticsV2,pureSingleHealV2,coordinatedHealV2,redundantPureShieldV2,sequenceDamageActionV2} from './v2/tactical-ai';
import {EquipmentTraitRuntimeV2} from './v2/equipment-trait-engine-runtime';
import {soloPotionReviewPlanV2,type SoloPotionReviewV2} from './v2/solo-potion-review';
import {authorizeChoiceEngineV2,choiceDamageMultiplierV2,type ChoiceEngineAuthority} from './v2/choice-progression-engine-authority';
import {authorizeEq2PrivateHitQaV22,type Eq2PrivateHitAuthorityV22} from './v2/equipment-private-hit-qa-v22';
import {authorizePrivateDamageGemReviewV2,assertNativeTalentGemScopeV2,isStatTreeEffectGemAuthorityV2,statTreeGrantActorIdsV2,type PrivateDamageGemAuthorityV2} from './v2/effect-gem-private-damage-authority';
import {authorizeTalentMitigationReview,authorizeTalentNativeGemPair,verifyTalentNativeGemEquipment,type TalentMitigationReviewAuthority} from './v2/stat-tree-talent-mitigation-review';
import {reconcileGemTalentDamageDraft,reconcileGemTalentPositiveDraft,reconcileGemTalentReductionDraft,resolvedGemAdditiveDraft,resolvedGemReductionDraft,resolvedGemSupportDraft} from './v2/stat-tree-gem-synergy-draft';
import {authorizeDungeonRewardEngineV2,type DungeonRewardEngineAuthorityV2,
 type DungeonRewardProcActionV2} from './v2/dungeon-reward-engine-v2';
import {initCombatResourceV2,awardCombatResourceV2,spendCombatResourceV2,consumeQueuedCombatBonusV2} from './v2/resource-runtime';
import {triggerCapstoneV2,type CapstoneContextV2,type CapstoneTriggerV2} from './v2/capstone-runtime';
import {
 triggerReactivePassiveV2,defensiveReactiveTriggerV2,outgoingReactiveMultiplierV2,
 incomingReactiveMultiplierV2,reactiveDamageFlatReductionV2,reactiveHasteV2,
 reactiveHealingMultiplierV2,reactiveShieldMultiplierV2,
 type ReactiveContextV2,type ReactiveTriggerV2,
} from './v2/reactive-passive-runtime';
import type { AbilityDefinition, AbilityEffect, CombatEvent, CombatGemStateSnapshot, CombatInput, CombatResult, CombatantDefinition, CombatantState, PersistentActorState, DamageType } from './types';
import {living,hpPct,modifier,chooseEnemy,targetsFor,conditionOk,memoizeCombatQuery} from './combat-state-query';
import {authorizePartyEventTargetOrderV1,readPartyEventMitigationV1,partyEventOrderedEnemyV1,capturePartyEventHealthFrameV1,type PartyEventTargetAuthorityV1} from './v2/party-event-target-authority-v1';
import {WARDLING_ID_V1,WARDLIGHT_TAG_V1,WARDLIGHT_COOLDOWN_MS_V1,WARDLIGHT_DURATION_MS_V1,WARDLIGHT_THRESHOLD_V1,WARDLIGHT_CAP_V1} from '../../shared/wardling-kit-v1';
import {alchemyAbilityMultiplier,gearAbilityDamageMultiplier} from './alchemy-ability';
import {gemConsumeSupportChargeV1,gemEffectiveDefenseV1,gemEffectiveHasteV1,gemHealingMultiplierV1,gemIncomingDamageMultiplierV1,gemOnAbilityUsedV1,gemOnBossPhaseV1,gemOnBuffAppliedV1,gemOnDamageTakenV1,gemOnDebuffAppliedV1,gemOnDirectHealV1,gemOnDirectHitV1,gemOnKillV1,gemOnShieldAppliedV1,gemOutgoingDamageMultiplierV1,gemShieldMultiplierV1} from './gem-effects-v1';

function init(def: CombatantDefinition, carried?:PersistentActorState): CombatantState {
  const hp=Math.max(0,Math.min(def.stats.maxHp,carried?.hp??def.stats.maxHp));
  const downed=carried?.downed??false;
  return { definition:def, combatV2:initCombatResourceV2(def), hp, shield:0, alive:!downed&&hp>0, downed, threat:{}, cooldownReadyAt:{...(carried?.cooldownRemainingMs??{})}, nextBasicAt:carried?.basicAttackRemainingMs??0, periodic:[], modifiers:[], damageDone:0, healingDone:0, damageTaken:0, interrupts:0, triggeredPhases:[] };
}

const VISIBLE_GEM_STATE_TAGS=new Set([
  'gem:momentum','gem:critical_surge','gem:flow','gem:unyielding','gem:predator_boost','gem:opening_phase',
  'gem:retaliation_ready','gem:battle_offense_ready','gem:battle_support_ready','gem:damage_reduction',
  'gem:shared_resolve','gem:benediction_charge','gem:haste_bonus','gem:opportunist_ready',
]);

/** Named, server-only handoff for new V2 assembly callers. The old
 * positional API stays intact until all existing call sites are reconciled.
 * Synchronization has its own named field; no positional ambiguity. */
export interface ServerCombatAuthoritiesV2 {
 readonly enemy?:EnemyV2EngineAuthority;
 readonly equipmentTrait?:EquipmentV2TraitEngineAuthority;
 readonly dungeonReward?:DungeonRewardEngineAuthorityV2;
 readonly privateHit?:Eq2PrivateHitAuthorityV22;
 readonly partySync?:PartySyncAuthorityV2;
 /** Explicit private review policy; omission retains Forge's authored-priority execution. */
 readonly aiPolicy?:'tactical'|'authored-priority';
 /** Private matched experiment only, never a client or persisted live policy. */
 readonly rngReviewPolicy?:ActionStreamRngReviewPolicy;
 /** Hidden QA only: opaque source-verified three-family damage gem review. */
 readonly privateDamageGem?:PrivateDamageGemAuthorityV2;
 /** Private ordinary-hunt mitigation review only. */
 readonly talentMitigationReview?:TalentMitigationReviewAuthority;
 /** Hidden choice review only; never supplied by public gameplay. */
 readonly choice?:ChoiceEngineAuthority;
 /** Private solo balance only; never part of CombatInput or a public route. */
 readonly soloPotionReview?:SoloPotionReviewV2;
 /** Isolated World Boss QA only: no payout or public input authority. */
 readonly protectionTrace?:ProtectionTraceV2[];
 readonly worldBossGuardReview?:WorldBossGuardPortReviewV2;
 /** Private frozen Party Event B enemy order; never read from CombatInput. */
 readonly partyEventTargetOrder?:PartyEventTargetAuthorityV1;
}
export function simulateCombatWithServerAuthoritiesV2(
 input:CombatInput,authorities:ServerCombatAuthoritiesV2,
):CombatResult{
 if(!authorities||typeof authorities!=='object'||Array.isArray(authorities)||
   Object.keys(authorities).some(key=>!['enemy','equipmentTrait','dungeonReward','privateHit','partySync','aiPolicy','rngReviewPolicy','privateDamageGem','choice','soloPotionReview','protectionTrace','worldBossGuardReview','talentMitigationReview','partyEventTargetOrder'].includes(key)))
  throw Error('combat_v2_unknown_authority_channel');
 if(authorities.aiPolicy!==undefined&&authorities.aiPolicy!=='tactical'&&authorities.aiPolicy!=='authored-priority')
  throw Error('combat_v2_unknown_ai_policy');
 return simulateCombat(input,authorities.enemy,authorities.equipmentTrait,
  authorities.dungeonReward,authorities.privateHit,authorities.partySync,authorities.aiPolicy,authorities.rngReviewPolicy,authorities.privateDamageGem,authorities.choice,authorities.soloPotionReview,undefined,undefined,authorities.protectionTrace,authorities.worldBossGuardReview,authorities.talentMitigationReview,authorities.partyEventTargetOrder);
}

/** Optional server-issued second parameter is never parsed from CombatInput JSON. */
export function simulateCombat(input: CombatInput, enemyV2Authority?:EnemyV2EngineAuthority, equipmentTraitAuthority?:EquipmentV2TraitEngineAuthority, dungeonRewardAuthority?:DungeonRewardEngineAuthorityV2, eq2PrivateHitAuthority?:Eq2PrivateHitAuthorityV22, partySyncAuthority?:PartySyncAuthorityV2, reviewAiPolicy?:'tactical'|'authored-priority', rngReviewPolicy?:ActionStreamRngReviewPolicy,privateDamageGemAuthority?:PrivateDamageGemAuthorityV2, choiceAuthority?:ChoiceEngineAuthority,soloPotionReview?:SoloPotionReviewV2,visualDamageTypes?:Map<number,DamageType>,visualStateFrames?:VisualStateFrameReviewV2[],protectionTrace?:ProtectionTraceV2[],worldBossGuardReview?:WorldBossGuardPortReviewV2,talentMitigationAuthority?:TalentMitigationReviewAuthority,partyEventTargetAuthority?:PartyEventTargetAuthorityV1): CombatResult {
  if(partyEventTargetAuthority!==undefined&&(enemyV2Authority||equipmentTraitAuthority||dungeonRewardAuthority||eq2PrivateHitAuthority||partySyncAuthority||reviewAiPolicy==='tactical'||rngReviewPolicy||choiceAuthority||soloPotionReview||visualDamageTypes||visualStateFrames||protectionTrace||worldBossGuardReview||talentMitigationAuthority||privateDamageGemAuthority&&!isStatTreeEffectGemAuthorityV2(privateDamageGemAuthority)))
    throw Error('party_event_formation_mixed_authority');
  const partyEventTargetOrder=authorizePartyEventTargetOrderV1(input,partyEventTargetAuthority);
  const partyMitigation=readPartyEventMitigationV1(partyEventTargetAuthority);
  // Only current-target offense and basic attacks use the frozen formation
  // priority. All legacy callers, authored random/area effects, enemy threat,
  // support selection and interrupts retain their existing query behavior.
  const chooseFormationEnemy=(actor:CombatantState,foes:CombatantState[],rng:Parameters<typeof chooseEnemy>[2],label:string)=>
    partyEventOrderedEnemyV1(actor,foes,partyEventTargetOrder)??chooseEnemy(actor,foes,rng,label);
  const formationTargets=(rule:Parameters<typeof targetsFor>[0],actor:CombatantState,allies:CombatantState[],foes:CombatantState[],rng:Parameters<typeof targetsFor>[4],label:string)=>{
    const selected=rule==='current_target'?partyEventOrderedEnemyV1(actor,foes,partyEventTargetOrder):undefined;
    return selected?[selected]:targetsFor(rule,actor,allies,foes,rng,label);
  };
  const mixedTalentGem=authorizeTalentNativeGemPair(input,talentMitigationAuthority,privateDamageGemAuthority,enemyV2Authority,equipmentTraitAuthority);
  if(talentMitigationAuthority!==undefined&&((!mixedTalentGem&&(enemyV2Authority||equipmentTraitAuthority||rngReviewPolicy||privateDamageGemAuthority))||dungeonRewardAuthority||eq2PrivateHitAuthority||partySyncAuthority||choiceAuthority||soloPotionReview||visualDamageTypes||visualStateFrames||protectionTrace||worldBossGuardReview))throw Error('talent_mitigation_review_mixed_authority');
  if(mixedTalentGem&&(rngReviewPolicy!==ACTION_STREAM_RNG_QA_V2||reviewAiPolicy!=='tactical'||!privateDamageGemAuthority))throw Error('talent_mitigation_review_mixed_gem_scope');
  const talentMitigation=authorizeTalentMitigationReview(input,talentMitigationAuthority);
  // Optional private presentation sidecar; no canonical event fields or RNG changes.
  if(visualDamageTypes!==undefined){if(!enemyV2Authority||!(visualDamageTypes instanceof Map)||visualDamageTypes.size!==0)throw Error('combat_v2_visual_sidecar_invalid');}
  if (!input.players.length || !input.enemies.length) throw new Error('combat_requires_both_teams');
  if(protectionTrace!==undefined&&(!Array.isArray(protectionTrace)||protectionTrace.length!==0||
    (!equipmentTraitAuthority&&worldBossGuardReview?.live!==true)||input.initialPlayerState!==undefined||input.enemyDamageProfile!==undefined||
    dungeonRewardAuthority||eq2PrivateHitAuthority||partySyncAuthority||rngReviewPolicy!==undefined||privateDamageGemAuthority!==undefined||choiceAuthority!==undefined||soloPotionReview!==undefined))throw Error('combat_v2_invalid_protection_review_scope');
  // `live` is the released World Boss lane: saved characters compiled by the co-op loadout
  // deriver (gear, sets, gems, companion assist) with one shared tonic, and no 2.0 trait authority.
  if(worldBossGuardReview!==undefined&&(worldBossGuardReview.live!==undefined&&worldBossGuardReview.live!==true||
    (worldBossGuardReview.live?Boolean(equipmentTraitAuthority):!equipmentTraitAuthority)||enemyV2Authority||dungeonRewardAuthority||
    eq2PrivateHitAuthority||partySyncAuthority||rngReviewPolicy!==undefined||privateDamageGemAuthority!==undefined||choiceAuthority!==undefined||soloPotionReview!==undefined||input.initialPlayerState!==undefined||input.enemyDamageProfile!==undefined||
    input.enemies.length!==1||input.enemies[0].id!==worldBossGuardReview.bossId||!input.enemies[0].boss||
    (!worldBossGuardReview.live&&input.players.some(p=>!p.combatV2||p.effectGems?.length||p.alchemyModifiers))||
    typeof worldBossGuardReview.resolveHit!=='function'||typeof worldBossGuardReview.restore!=='function'||
    !Number.isFinite(worldBossGuardReview.bossIncomingMultiplier)||worldBossGuardReview.bossIncomingMultiplier<.8||worldBossGuardReview.bossIncomingMultiplier>1||
    !Number.isFinite(worldBossGuardReview.healingMultiplier)||worldBossGuardReview.healingMultiplier<1||worldBossGuardReview.healingMultiplier>1.05))
    throw Error('combat_v2_invalid_world_boss_review_scope');
  // A saved Stat Tree composes with party synchronization, dungeon rewards and
  // the hit/gem review lanes: each applies its own multiplier at its own point,
  // so a mode can carry a tree without its other authorities being refused.
  // Whether a given mode supplies `choice` at all stays that mode's own gate.
  // The action-stream review RNG still re-seeds every roll, so it cannot share
  // a run with a tree without changing the tree's own replay.
  if(choiceAuthority!==undefined&&rngReviewPolicy!==undefined)
    throw Error('combat_v2_mixed_choice_review_authority');
  const choiceProfiles=authorizeChoiceEngineV2(input,choiceAuthority);
  // Choice profiles include enemies as well as players; a solo boss has two.
  const potionReview=soloPotionReviewPlanV2(input,soloPotionReview,choiceAuthority!==undefined&&input.players.length===1&&input.enemies.length===1&&choiceProfiles.size===2&&choiceProfiles.has(input.players[0].id)&&choiceProfiles.has(input.enemies[0].id));
  const enemyV2Effects=authorizeEnemyV2EngineExecution(input,enemyV2Authority);
  // No token -> no equipment trait runtime actions, preserving every legacy
  // and previously compiled V2 run. Exact-token validation is server-owned.
  const equipmentSources=authorizeEquipmentV2TraitEngine(input,equipmentTraitAuthority);
  const passiveRetaliation=new Map([...choiceProfiles].filter(([,p])=>p.retaliationBps>0).map(([id,p])=>[id,p.retaliationBps]));
  const equipmentTraitRuntime=equipmentTraitAuthority||passiveRetaliation.size>0
    ?new EquipmentTraitRuntimeV2(equipmentSources,passiveRetaliation):undefined;
  const dungeonRewards=authorizeDungeonRewardEngineV2(input,dungeonRewardAuthority);
  if(eq2PrivateHitAuthority!==undefined&&(equipmentTraitAuthority!==undefined||dungeonRewardAuthority!==undefined||partySyncAuthority!==undefined||reviewAiPolicy==='tactical'))throw Error('eq2_private_hit_v22_mixed_authority');
  const eq2PrivateHit=authorizeEq2PrivateHitQaV22(input,eq2PrivateHitAuthority);
  if(dungeonRewardAuthority!==undefined&&partySyncAuthority!==undefined)throw Error('combat_v2_dungeon_reward_party_sync_unreconciled');
  const syncSources=authorizePartySyncV2(input,partySyncAuthority);
  if(rngReviewPolicy!==undefined){
    if(rngReviewPolicy!==ACTION_STREAM_RNG_QA_V1&&rngReviewPolicy!==ACTION_STREAM_RNG_QA_V2)throw Error('combat_v2_unknown_rng_review_policy');
    if(!enemyV2Authority||!equipmentTraitAuthority||input.players.length!==4||
       input.players.some(p=>p.team!=='players'||p.combatV2?.version!==2)||
       input.enemyDamageProfile!==undefined||dungeonRewardAuthority!==undefined||
       eq2PrivateHitAuthority!==undefined||reviewAiPolicy!=='tactical')
      throw Error('combat_v2_rng_review_scope');
  }
  // A Stat Tree grant reaches the same effect-family runtime without a socket,
  // enemy kit or action-stream review behind it, so the equipment-gem review
  // scope below cannot apply to it. Legacy effectGems stay excluded for both:
  // the two generations never share one actor's channels.
  const statTreeGemGrant=isStatTreeEffectGemAuthorityV2(privateDamageGemAuthority);
  // The two gem generations never share one actor's channels, so a member that
  // takes a keystone grant must carry no legacy effectGems. This is per actor,
  // not per encounter: another party member's equipped gems are that member's
  // own channels and have nothing to do with this one's tree.
  if(privateDamageGemAuthority!==undefined&&statTreeGemGrant&&
    statTreeGrantActorIdsV2(privateDamageGemAuthority).some(id=>
      input.players.some(p=>p.id===id&&p.effectGems?.length)))
    throw Error('private_damage_gem_review_engine_scope');
  if(privateDamageGemAuthority!==undefined&&!statTreeGemGrant&&(!enemyV2Effects||!equipmentTraitAuthority||
    rngReviewPolicy!==ACTION_STREAM_RNG_QA_V2||reviewAiPolicy!=='tactical'||partySyncAuthority!==undefined||
    dungeonRewardAuthority!==undefined||eq2PrivateHitAuthority!==undefined||input.initialPlayerState!==undefined||
    input.players.some(p=>p.effectGems?.length||p.alchemyModifiers)))
    throw Error('private_damage_gem_review_engine_scope');
  const mixedTalentEffects=mixedTalentGem&&talentMitigation?.hasTalentEffects===true;
  const privateDamageGem=authorizePrivateDamageGemReviewV2(input,privateDamageGemAuthority,equipmentSources,mixedTalentEffects);
  if(mixedTalentGem){
    if(!privateDamageGemAuthority||!privateDamageGem||!talentMitigationAuthority)throw Error('talent_mitigation_review_mixed_gem_scope');
    assertNativeTalentGemScopeV2(input,privateDamageGemAuthority);
    verifyTalentNativeGemEquipment(talentMitigationAuthority,equipmentSources);
    if(mixedTalentEffects)talentMitigation?.bindGemProtection((now,target)=>privateDamageGem.masterySecondaryShieldHp(now,target));
  }
  const mixedSpeed=(talent:number,gem:number)=>mixedTalentGem&&talent>0?reconcileGemTalentPositiveDraft('stacking_speed',[{sourceId:'resolved_talent',amount:talent}],gem).talentFraction:talent;
  const actionRng=rngReviewPolicy!==undefined?new ActionStreamRngReview(input.seed,rngReviewPolicy):undefined;
  const sync=(a:CombatantState,k:PartySyncRuntimeStatV2)=>(syncSources.get(a.definition.id)?.[k]??0)/10000;
  const maxMs=input.maxDurationMs ?? 180_000; const tick=input.tickMs ?? 100; const mitigationConstant=input.mitigationConstant ?? 1200; const accuracyScale=input.accuracyScale ?? 1400;
  const players=input.players.map(def=>init(def,input.initialPlayerState?.[def.id])), enemies=input.enemies.map(def=>init(def)), all=[...players,...enemies];
  // Wardlight is an independent short companion barrier. Never add it to
  // native shield/reflect, talent, gem or class-resource ledgers.
  const wardlight=new Map<string,{remaining:number;until:number;sourceId:string;abilityId:string}>();
  const wardlightAbility=(actor:CombatantState)=>actor.definition.abilities.find(a=>a.id===actor.definition.id+':'+WARDLING_ID_V1+':assist'&&a.tags?.includes(WARDLIGHT_TAG_V1));
  const wardlightTarget=(allies:CombatantState[])=>allies.filter(a=>a.alive&&a.hp>0&&hpPct(a)<WARDLIGHT_THRESHOLD_V1)
   .sort((a,b)=>hpPct(a)-hpPct(b)||a.definition.id.localeCompare(b.definition.id))[0];
  const expireWardlight=(now:number)=>{
   for(const [targetId,row] of wardlight)if(row.until<=now){
    wardlight.delete(targetId);
    if(row.remaining>0)events.push({atMs:now,type:'status_remove',actorId:row.sourceId,targetId,abilityId:row.abilityId,amount:row.remaining,detail:'wardlight_expired'});
   }
  };

  talentMitigation?.bindActors(all);
  if(visualStateFrames!==undefined&&(!equipmentTraitAuthority||process.env.NODE_ENV==='production'||!Array.isArray(visualStateFrames)||visualStateFrames.length!==0||all.length>5||!Number.isSafeInteger(maxMs)||maxMs<1||maxMs>180000||!Number.isSafeInteger(tick)||tick<1))throw Error('combat_v2_visual_frame_scope');
  const captureVisual=(now:number,terminal=false)=>{if(visualStateFrames)captureVisualStateFrameV2(visualStateFrames,now,all,terminal);if(partyEventTargetAuthority)capturePartyEventHealthFrameV1(partyEventTargetAuthority,now,events.length,players,enemies,terminal);};
  const guardHit=(now:number,source:CombatantState,target:CombatantState,abilityId:string,amount:number)=>
    worldBossGuardReview&&source.definition.team==='players'&&target.definition.id===worldBossGuardReview.bossId
      ?worldBossGuardReview.resolveHit(now,source.definition.id,abilityId,amount):amount;
  const v2Encounter=players.some(player=>Boolean(player.definition.combatV2));
  const tacticalAi=v2Encounter&&reviewAiPolicy==='tactical';
  const sequenceHoldsV2=new Map<string,number>();
  const rng=new CombatRng(input.seed,rngReviewPolicy===ACTION_STREAM_RNG_QA_V2); const events:CombatEvent[]=[{atMs:0,type:'combat_start',...(actionRng?{detail:rngReviewPolicy}:{})}];
  let runCapstone:(actor:CombatantState,kind:CapstoneTriggerV2,now:number,target?:CombatantState,ctx?:CapstoneContextV2)=>void=()=>{};
  let runReactive:(actor:CombatantState,kind:ReactiveTriggerV2,now:number,target?:CombatantState,ctx?:ReactiveContextV2)=>void=()=>{};
  const resource=(actor:CombatantState,kind:Parameters<typeof awardCombatResourceV2>[1],now:number,id:string)=>{
    const event=awardCombatResourceV2(actor,kind,now,id);
    if(event){
      events.push(event);runCapstone(actor,'gain',now);runReactive(actor,'gain',now);
      // Class resources are discrete stacks, not a mana bar. Synchronization
      // therefore accumulates deterministic fractional gain credit and grants
      // an extra stack only when the credit reaches a full 100%.
      const bonusBps=Math.round(sync(actor,'resource_generation_pct')*10000);
      if(bonusBps>0&&actor.combatV2){
        const key='party_sync_resource_credit_bps';
        const credit=(actor.combatV2.procCounters[key]??0)+bonusBps;
        // A whole bonus that cannot fit is lost, not banked for a later spend.
        // Preserve only the fractional remainder. No capstone/reactive recursion.
        actor.combatV2.procCounters[key]=credit%10000;
        if(credit>=10000&&actor.combatV2.stacks<actor.combatV2.maxStacks){
          const before=actor.combatV2.stacks;
          actor.combatV2.stacks++;
          events.push({atMs:now,type:'resource_gain',actorId:actor.definition.id,abilityId:id,
            resource:actor.combatV2.resource,resourceBefore:before,resourceAfter:actor.combatV2.stacks,
            detail:'party_sync_bonus'});
        }
      }
    }
  };
  const emitPrivateStack=(now:number,actor:CombatantState,abilityId:string,rows:readonly {familyId:string;fraction:number;sequence:number;stacks:number}[])=>{
    for(const row of rows)events.push({atMs:now,type:'gem_state',actorId:actor.definition.id,abilityId,
      amount:row.fraction,detail:'private_qa_stack_gem:'+row.familyId+':'+row.sequence+':'+row.stacks});
  };
  const beginPrivateGemAction=(now:number,actor:CombatantState,abilityId:string)=>{
    if(privateDamageGem){
      emitPrivateStack(now,actor,abilityId,privateDamageGem.beginAction(now,actor,abilityId));
      const earned=privateDamageGem.onDefensiveAction(now,actor,abilityId);
      if(earned)events.push({atMs:now,type:'gem_state',actorId:actor.definition.id,abilityId,amount:earned.fraction,
        expiresAtMs:earned.expiresAt,detail:'private_qa_defense_earned:'+earned.familyId});
    }
  };
  const finishPrivateGemAction=(now:number,actor:CombatantState,abilityId:string)=>{
    talentMitigation?.finish(actor,abilityId);
    const completed=privateDamageGem?.finishAction(now,actor,abilityId),row=completed?.charge;
    if(row)events.push({atMs:now,type:'gem_state',actorId:actor.definition.id,abilityId,amount:row.bonus,
      detail:'private_qa_support_charge:'+row.familyId+':'+row.sequence+':'+Number(row.consumed)+':'+row.charges});
    if(completed?.rhythmTrace)events.push({atMs:now,type:'gem_state',actorId:actor.definition.id,abilityId,amount:completed.rhythmTrace.fraction,
      detail:'private_qa_rhythm:'+completed.rhythmTrace.sequence+':'+completed.rhythmTrace.category});
  };
  const emitPrivateAllySupport=(now:number,source:CombatantState,target:CombatantState,abilityId:string,kind:'shield'|'buff',amount:number)=>{
    const row=privateDamageGem?.onAllySupport(now,source,target,abilityId,kind,amount);
    if(row)events.push({atMs:now,type:'gem_state',actorId:source.definition.id,targetId:target.definition.id,abilityId,
      amount:row.fraction,detail:'private_qa_support_stack:'+row.familyId+':'+row.sequence+':'+row.stacks});
  };
  const privateGemHaste=(now:number,actor:CombatantState,abilityId:string)=>{
    if(!privateDamageGem)return 0;
    const rows=privateDamageGem.haste(now,actor);
    for(const row of rows)events.push({atMs:now,type:'gem_state',actorId:actor.definition.id,abilityId,
      amount:row.fraction,detail:'private_qa_haste_gem:'+row.familyId});
    return rows.reduce((n,r)=>n+r.fraction,0);
  };
  // Permanent Speed was already projected by the exact-copy compiler.
  // Read active sources without triggering or logging effects on hit queries.
  const nominalSpeed=(actor:CombatantState)=>actor.definition.team==='players'&&actor.definition.tags?.includes(SIMPLIFIED_STAT_TAG_V2)
    ?actor.definition.combatV2?.simplifiedStatTotalsQA?.speed:undefined;
  const statusHaste=(actor:CombatantState,now:number)=>v2Encounter?Math.max(-.2,Math.min(.2,modifier(actor,'haste',now)+reactiveHasteV2(actor))):0;
  const temporaryEvasion=(actor:CombatantState,now:number)=>{
    const raw=nominalSpeed(actor);
    if(raw===undefined)return 0;
    const set=(eq2PrivateHit?.timedStat(actor.definition.id,now,'haste').pct??0)/100;
    const gem=privateDamageGem?.haste(now,actor).reduce((n,r)=>n+r.fraction,0)??0;
    const temporary=gemEffectiveHasteV1(actor,now)-actor.definition.stats.haste+set+gem+statusHaste(actor,now)+sync(actor,'speed_pct')+mixedSpeed(talentMitigation?.speed(actor,now)??0,gem);
    return temporarySpeedProjectionQA(raw,temporary).evasionPpDelta;
  };
  const spend=(actor:CombatantState,ability:AbilityDefinition,now:number)=>{
    talentMitigation?.begin(now,actor,ability.id,events);
    const queued=consumeQueuedCombatBonusV2(actor,ability);
    const resolved=spendCombatResourceV2(actor,queued,now);
    if(resolved.event){events.push(resolved.event);
      const spent=Math.max(0,(resolved.event.resourceBefore??0)-(resolved.event.resourceAfter??0));
      talentMitigation?.spend(now,actor,ability,spent,resolved.event.resourceBefore??0,events);
      runCapstone(actor,'spend',now,undefined,{spent});runReactive(actor,'spend',now,undefined,{spent});}
    // A physical totem persists for three deterministic 2-second pulses.
    // A new cast refreshes (never stacks) the one owned totem. Only a verified
    // Stonecaller V2 ability can schedule it; neither it nor its pulses can
    // write class resources or trigger secondary skill/capstone proc chains.
    if(actor.combatV2&&actor.definition.combatV2?.resource==='resonance'&&
       ability.name==='Thunder Totem'&&ability.id.includes(':v2:')){
      actor.combatV2.activeTotem={
        abilityId:ability.id,nextPulseAtMs:now+2000,pulsesRemaining:3,pulseCoeff:.18,
      };
      actor.combatV2.scheduledTotemAt=actor.definition.combatV2.capstoneId?.endsWith(':ritual_surge')
        ?[now+6000]:[];
    }
    beginPrivateGemAction(now,actor,ability.id);
    return resolved.ability;
  };
  // Stable priority and phase ordering are immutable within one fight.
  // Build them once rather than sorting at every 100ms simulation tick.
  const abilitiesByActor=new Map(all.map(actor=>[actor,[...actor.definition.abilities].sort((a,b)=>b.priority-a.priority)] as const));
  const bosses=enemies.filter(actor=>actor.definition.boss);
  const phasesByBoss=new Map(bosses.map(boss=>[boss,[...(boss.definition.phases??[])].sort((a,b)=>b.hpPct-a.hpPct)] as const));

  let lastGemStateKey='[]';
  const visibleGemStates=(now:number):CombatGemStateSnapshot[]=>{
    const rows:CombatGemStateSnapshot[]=[];
    for(const state of all){
      const grouped=new Map<string,number[]>();
      for(const modifier of state.modifiers){
        if(modifier.kind!=='gem'||modifier.expiresAt<=now||!VISIBLE_GEM_STATE_TAGS.has(modifier.tag))continue;
        const expiries=grouped.get(modifier.tag)??[];expiries.push(modifier.expiresAt);grouped.set(modifier.tag,expiries);
      }
      for(const [tag,expiries] of grouped)rows.push({targetId:state.definition.id,tag,expiriesAtMs:expiries.sort((a,b)=>a-b)});
    }
    return rows.sort((a,b)=>a.targetId.localeCompare(b.targetId)||a.tag.localeCompare(b.tag));
  };
  const emitGemState=(now:number)=>{
    const gemStates=visibleGemStates(now),key=JSON.stringify(gemStates);
    if(key===lastGemStateKey)return;
    lastGemStateKey=key;events.push({atMs:now,type:'gem_state',gemStates});
  };

  const addThreat=(target:CombatantState, source:CombatantState, amount:number)=>{ if(target.definition.team==='enemies') target.threat[source.definition.id]=(target.threat[source.definition.id]||0)+amount; };
  // Hidden reward actions never re-enter direct damage, gem, passive or
  // equipment pipelines; they cannot generate another reward trigger.
  const applyDungeonRewardAction=(now:number,source:CombatantState,
    enemy:CombatantState,action:DungeonRewardProcActionV2)=>{
    const target=action.target==='self'?source:enemy;
    if(!target.alive)return;
    const id='V2_DUNGEON_REWARD:'+action.rewardId;
    if(action.kind==='secondary_damage'){
      if(target.definition.team!=='enemies'||source.definition.team!=='players')return;
      const bonus=Math.min(target.hp,Math.max(0,action.amount));
      if(bonus<=0)return;
      target.hp-=bonus;target.damageTaken+=bonus;source.damageDone+=bonus;
      events.push({atMs:now,type:'dungeon_reward_trigger',actorId:source.definition.id,
        targetId:target.definition.id,abilityId:id,amount:Number(bonus.toFixed(2)),
        detail:'secondary_damage_no_recursive_trigger'});
      return;
    }
    if(action.kind==='bleed'){
      if(target.definition.team!=='enemies'||source.definition.team!=='players'||action.amount<=0)return;
      target.periodic=target.periodic.filter(p=>!(
        p.effectId===id&&p.sourceId===source.definition.id));
      target.periodic.push({sourceId:source.definition.id,effectId:id,kind:'dot',
        coeff:0,flat:action.amount,damageType:'physical',tag:'bleed',
        nextTickAt:now+(action.tickMs??1000),expiresAt:now+(action.durationMs??3000),
        tickMs:action.tickMs??1000});
      events.push({atMs:now,type:'status_apply',actorId:source.definition.id,
        targetId:target.definition.id,abilityId:id,statusKind:'dot',statusTag:'bleed',
        expiresAtMs:now+(action.durationMs??3000)});
    }else{
      if(!action.tag||!action.durationMs)return;
      target.modifiers=target.modifiers.filter(m=>m.v2CapstoneId!==id||m.tag!==action.tag);
      target.modifiers.push({sourceId:source.definition.id,tag:action.tag,
        value:action.amount,kind:action.kind==='buff'?'buff':'debuff',
        createdAt:now,expiresAt:now+action.durationMs,v2CapstoneId:id});
      events.push({atMs:now,type:'status_apply',actorId:source.definition.id,
        targetId:target.definition.id,abilityId:id,
        statusKind:action.kind==='buff'?'buff':'debuff',statusTag:action.tag,
        expiresAtMs:now+action.durationMs});
    }
    events.push({atMs:now,type:'dungeon_reward_trigger',actorId:source.definition.id,
      targetId:target.definition.id,abilityId:id,detail:'original_event_only'});
  };
  const applyDamage=(now:number, source:CombatantState, target:CombatantState, effect:AbilityEffect, abilityId:string, eventType:'damage'|'dot_tick'='damage',talentPeriodic?:CombatantState['periodic'][number])=>{
    if(!target.alive)return;
    const actionRoll=actionRng?.begin(source.definition.id,target.definition.id,abilityId,eventType);
    // Tactical mark is a percentage-point accuracy window, not a raw accuracy-rating increase.
    const v2Evasion=target.definition.tags?.includes('combat-v2')?modifier(target,'evasion',now):0;
    const sourceGear=v2Encounter?source.definition.combatV2?.equipmentEffects:undefined;
    const targetGear=v2Encounter?target.definition.combatV2?.equipmentEffects:undefined;
    // Only the exact saved B authority can supply these two canonical stats.
    // A selected compiled actor or the legacy default kit uses them once;
    // never add a second copy from the otherwise independent equipment compiler.
    const sourcePartyStats=partyMitigation?.[source.definition.id],targetPartyStats=partyMitigation?.[target.definition.id];
    const hc=clamp(hitChance(source.definition.stats.accuracy*(1+sync(source,'accuracy_pct')),
      target.definition.stats.evasion*(1+sync(target,'evasion_rating_pct'))+v2Evasion,accuracyScale)+
      (sourceGear?.accuracyPp??0)-(targetGear?.evasionPp??0)-temporaryEvasion(target,now),0,1);
    if((actionRoll?actionRoll('hit'):rng.next(`${now}:${source.definition.id}:${abilityId}:hit`))>hc){if(talentPeriodic)talentMitigation?.periodicHit(now,source,target,talentPeriodic,false,events);if(eventType==='damage'){if(source.definition.team==='players'){if(!abilityId.startsWith('V2_COUNTER:')){equipmentTraitRuntime?.miss(source.definition.id,abilityId);eq2PrivateHit?.miss(source.definition.id,abilityId);}}events.push({atMs:now,type:'miss',actorId:source.definition.id,targetId:target.definition.id,abilityId});if(source.definition.team==='enemies'){resource(target,'evade',now,abilityId);
      if(!abilityId.startsWith('V2_')){
        runCapstone(target,'evade',now,source);runReactive(target,'evade',now,source);
      }}}return;}
    // Authored Enemy/Boss 2.0 kits need not advertise the player-only
    // combat-v2 tag. A signed dungeon reward may still weaken their defense.
    const v2Defense=v2Encounter&&(
      target.definition.tags?.includes('combat-v2')||
      (Boolean(dungeonRewards)&&target.definition.team==='enemies'))
      ?Math.max(.7,Math.min(1.30,1+modifier(target,'defense_pct',now))):1;
    const talentPenetration=eventType==='damage'&&effect.damageType!=='true'?(talentMitigation?.penetration(source,target,abilityId)??0):0;
    const authoredPenetration=v2Encounter&&source.definition.combatV2?
      clamp((effect.penetrationPct??0)+(sourcePartyStats?.penetration??sourceGear?.penetrationPp??0)+sync(source,'penetration_pct')+talentPenetration+
        (effect.damageType==='physical'?sync(source,'armor_penetration_pct'):0),0,1):sourcePartyStats?.penetration??0;
    const eq2TimedDefense=eq2PrivateHit&&effect.damageType!==undefined&&effect.damageType!=='true'
      ?eq2PrivateHit.timedStat(target.definition.id,now,'defense'):undefined;
    const privateDefense=privateDamageGem&&source.definition.team==='enemies'&&effect.damageType!=='true'
      ?privateDamageGem.defenseFraction(now,target):0;
    const effectiveDefense=effect.damageType==='true'?0:gemEffectiveDefenseV1(target,now)*v2Defense*(1-authoredPenetration)*(1+(effect.damageType==='physical'?sync(target,'armor_pct'):0))*(1+privateDefense);
    const mit=effect.damageType==='true'?0:defenseMitigation(effectiveDefense*(1+(eq2TimedDefense?.pct??0)/100),mitigationConstant);
    if(eq2TimedDefense?.pct&&mit>defenseMitigation(effectiveDefense,mitigationConstant))
      events.push({atMs:now,type:'equipment_trait_trigger',actorId:target.definition.id,targetId:source.definition.id,
        abilityId:'V2_QA_TIMED:'+eq2TimedDefense.ids.join('+'),amount:eq2TimedDefense.pct,detail:'private_qa_timed_defense_used'});
    const crit=(actionRoll?actionRoll('crit'):rng.next(`${now}:${source.definition.id}:${abilityId}:crit`))<clamp(source.definition.stats.critChance+sync(source,'crit_chance_pp')+modifier(source,'crit',now)+modifier(target,'crit_taken',now),0,.75);
    const qmodeStrike=input.enemyDamageProfile==='qmode-v1'&&source.definition.team==='enemies'&&target.definition.team==='players'&&eventType==='damage';
    // Preserve all legacy RNG draws for Live, ordinary hunts and in-flight runs.
    // New Q-Mode has a wider hit spread around the legacy average and a rare heavy blow
    // noncritical hits becomes a heavier blow. DoTs never roll the burst.
    // The legacy CombatRng returns [0, .5) with its existing portable
    // denominator. Scale Q-Mode-only draws by two to reach the intended
    // probabilities; changing that RNG globally would invalidate old replays.
    const varianceRoll=actionRoll?actionRoll('var'):rng.next(`${now}:${abilityId}:var`);
    const variance=qmodeStrike?.925+varianceRoll*.20:.95+varianceRoll*.10;
    const heavyHit=qmodeStrike&&!crit&&rng.next(`${now}:${source.definition.id}:${target.definition.id}:${abilityId}:heavy`)*2<.04;
    // Tagged 2.0 tanks/supports add Defense, HP and healing power to offense; untagged actors keep the legacy role rule.
    // The tag is read here so the legacy formula stays the only copy for untagged actors and the live Edge lane.
    const roleAttack=source.definition.tags?.includes(SECONDARY_OFFENSE_TAG_V2)
      ?secondaryOffenseAttackPowerV2(source.definition)
      :roleAdjustedAttackPower({team:source.definition.team,role:source.definition.role,attackPower:source.definition.stats.attackPower,defense:source.definition.stats.defense,maxHp:source.definition.stats.maxHp,healingPower:source.definition.stats.healingPower});
    const isMarked=v2Encounter&&Boolean(source.definition.combatV2)&&target.modifiers.some(m=>
      m.kind==='debuff'&&m.sourceId===source.definition.id&&m.tag==='damage_taken'&&m.expiresAt>now);
    const critBoost=v2Encounter&&Boolean(source.definition.combatV2)?clamp(effect.critMultiplierBonus??0,0,.50)+
      (crit&&isMarked?clamp(effect.criticalDamageBonusVsMarked??0,0,.20):0):0;
    const talentHit=eventType==='damage'&&effect.damageType!=='true'?talentMitigation?.hit(now,source,target,abilityId,crit,effect.damageType,events):undefined;
    const talentRamp=talentPeriodic?(talentMitigation?.periodicHit(now,source,target,talentPeriodic,true,events)??0):0;
    let raw=damageAfterMitigation(roleAttack,effect.coeff??0,mit,variance,crit,source.definition.stats.critMultiplier*(1+sync(source,'crit_damage_pct'))+critBoost+(talentHit?.crit??0))+(effect.flat??0);
    if(!mixedTalentGem&&talentHit?.damage)raw*=1+talentHit.damage;
    if(!mixedTalentGem&&talentRamp)raw*=1+talentRamp;
    if(heavyHit)raw*=1.10;
    // Synchronization applies once at resolution, not to stored item stats or
    // on both DoT application and tick. Conditional bonuses inspect current HP/status.
    raw*=1+(effect.damageType==='physical'?sync(source,'physical_damage_pct'):0);
    raw*=1+(eventType==='dot_tick'?sync(source,'dot_strength_pct'):0);
    raw*=1+(hpPct(target)<.25?sync(source,'execute_damage_pct'):0);
    raw*=1+(hpPct(source)<.50?sync(source,'low_hp_damage_pct'):0);
    raw*=1+(target.shield>0?sync(source,'damage_vs_shielded_pct'):0);
    raw*=1+(target.modifiers.some(m=>m.kind==='debuff'&&m.expiresAt>now)?sync(source,'damage_vs_debuffed_pct'):0);
    raw*=source.definition.alchemyModifiers?.outgoing??1; raw*=target.definition.alchemyModifiers?.incoming??1; raw*=1-clamp(target.definition.permanentDamageReduction??0,0,.25); raw*=alchemyAbilityMultiplier(source.definition,abilityId); raw*=gearAbilityDamageMultiplier(source.definition,abilityId);
    raw*=gemOutgoingDamageMultiplierV1(source,target,now,abilityId,eventType==='dot_tick'); raw*=Math.max(.1,1+modifier(source,'damage_done',now)); raw*=Math.max(.1,1+modifier(target,'damage_taken',now)); raw*=gemIncomingDamageMultiplierV1(target,now);
    if(hpPct(target)<clamp(effect.executeBelowHpPct??0,0,1))raw*=1+clamp(effect.executeBonus??0,0,1);
    if(effect.bonusVsDebuffed&&target.modifiers.some(m=>m.kind==='debuff'&&m.expiresAt>now))raw*=1+clamp(effect.bonusVsDebuffed,0,.20);
    if(isMarked&&crit)raw*=1+clamp(effect.criticalHitBonusVsMarked??0,0,.15);
    if(v2Encounter&&source.definition.combatV2&&hpPct(target)<clamp(effect.additionalExecuteBelowHpPct??0,0,.5))
      raw*=1+clamp(effect.additionalExecuteBonus??0,0,target.definition.boss?.08:.15);
    if(v2Encounter&&eventType==='damage'&&!abilityId.startsWith('V2_CAPSTONE')&&
       source.definition.combatV2?.capstoneId?.endsWith(':final_verdict')&&hpPct(target)<.30)
      raw*=target.definition.boss?1.08:1.18;
    // Exact Forge Ability Damage applies only to direct original player class abilities.
    // BASIC attacks, trait/gem echoes and capstones cannot borrow this roll.
    // Core class DoTs receive their multiplier once at periodic creation.
    if(v2Encounter&&eventType==='damage'&&source.definition.combatV2&&
       source.definition.team==='players'&&abilityId!=='BASIC'&&
       !abilityId.startsWith('V2_')&&
       source.definition.abilities.some(a=>a.id===abilityId))
      raw*=1+clamp(sourceGear?.abilityDamagePct??0,0,1);
    // Private QA conditional damage lane, additive across equipped
    // families. Applied to original output before derived rupture.
    if(privateDamageGem){
      const bonuses=privateDamageGem.onSuccessfulHit(now,source,target,effect,abilityId,eventType,crit);
      const gemFraction=mixedTalentGem?resolvedGemAdditiveDraft(bonuses):bonuses.reduce((n,x)=>n+x.fraction,0);
      if(mixedTalentGem){
        const desired=eventType==='dot_tick'?talentRamp:(talentHit?.damage??0);
        const budget=reconcileGemTalentDamageDraft([{sourceId:'resolved_talent',amount:desired}],gemFraction,eventType==='dot_tick');
        raw*=1+budget.combinedFraction;
      }else raw*=1+gemFraction;
      const extension=privateDamageGem.takeStatusExtension();
      if(extension)events.push({atMs:now,type:'gem_state',actorId:source.definition.id,targetId:target.definition.id,
        abilityId,statusKind:'debuff',statusTag:extension.tag,expiresAtMs:extension.expiry,
        amount:extension.expiry-extension.priorExpiry,detail:'private_qa_opportunist_extension:'+extension.id});
      for(const row of bonuses)events.push({atMs:now,type:'gem_state',actorId:source.definition.id,
        targetId:target.definition.id,abilityId,amount:row.fraction,detail:'private_qa_damage_gem:'+row.familyId});
    }
    const privateRecovery=privateDamageGem?.takeRecovery()??0;
    let reviewPreReactive:number|undefined;
    const hpBeforeReactive=hpPct(target);
    const privateHpBefore=privateDamageGem?target.hp:0;
    if(v2Encounter&&eventType==='damage'&&!abilityId.startsWith('V2_')){
      if(source.combatV2)raw*=outgoingReactiveMultiplierV2(source,target,now);
      if(target.combatV2){
        if(protectionTrace&&source.definition.team==='enemies'&&target.definition.team==='players')reviewPreReactive=raw;
        raw*=incomingReactiveMultiplierV2(target,source,now);
        raw=Math.max(0,raw-reactiveDamageFlatReductionV2(target,raw));
      }
    }
    // V2 Rupture consumes one own applied DoT and converts a bounded portion of
    // its remaining strength to this direct hit. The consumed effect cannot
    // tick again, and a boss has an additional cap.
    if(eventType==='damage'&&source.combatV2&&
       !abilityId.startsWith('V2_')&&(effect.consumeOwnedDotFraction??0)>0){
      const i=target.periodic.findIndex(p=>p.kind==='dot'&&p.sourceId===source.definition.id&&
        p.expiresAt>now&&p.nextTickAt<=p.expiresAt);
      if(i>=0){
        const [dot]=target.periodic.splice(i,1);
        const ticks=Math.max(0,Math.floor((dot.expiresAt-dot.nextTickAt)/Math.max(1,dot.tickMs))+1);
        const fraction=clamp(effect.consumeOwnedDotFraction??0,0,.5);
        const rupture=Math.min(source.definition.stats.attackPower*(target.definition.boss?.35:.65),
          source.definition.stats.attackPower*Math.max(0,dot.coeff)*ticks*fraction);
        raw+=rupture;
        events.push({atMs:now,type:'status_remove',actorId:source.definition.id,
          targetId:target.definition.id,abilityId,statusKind:'dot',
          statusTag:dot.tag??'dot',detail:'combat_v2_rupture'});
      }
    }
    // A server-authored magical Ward applies to all non-physical,
    // non-true damage, including DoT ticks. Physical and true bypass it.
    if((targetPartyStats||v2Encounter&&targetGear)&&effect.damageType&&
       effect.damageType!=='physical'&&effect.damageType!=='true'){
      // In the simplified core policy generic Penetration also ignores a
      // fraction of Ward. Physical-only sync and legacy ability penetration
      // stay on Defense; historical replays retain the old Ward semantics.
      const wardPenetration=sourcePartyStats?clamp(sourcePartyStats.penetration+sync(source,'penetration_pct')+talentPenetration,0,1):
        source.definition.tags?.includes('combat-v2-core-simplified-stats-v2')&&source.definition.team==='players'&&source.definition.combatV2
        ?clamp((sourceGear?.penetrationPp??0)+sync(source,'penetration_pct')+talentPenetration,0,1):0;
      const effectiveWard=clamp((targetPartyStats?.ward??targetGear?.wardPp??0)*(1+sync(target,'ward_strength_pct'))*(1+privateDefense),0,1);
      raw*=1-effectiveWard*(1-wardPenetration);
      if(reviewPreReactive!==undefined)reviewPreReactive*=1-effectiveWard*(1-wardPenetration);
    }
    if(choiceAuthority!==undefined)raw*=choiceDamageMultiplierV2(choiceProfiles,source.definition.id,target.definition.id,effect.damageType,abilityId);
    raw*=1-sync(target,'damage_reduction_pct');
    if(reviewPreReactive!==undefined)reviewPreReactive*=1-sync(target,'damage_reduction_pct');
    let resolvedGemReduction=0;
    if(privateDamageGem&&source.definition.team==='enemies'&&effect.damageType!=='true'){
      const gemReductions=privateDamageGem.incomingReductions(now,target);
      if(mixedTalentGem)resolvedGemReduction=resolvedGemReductionDraft(gemReductions);
      for(const row of gemReductions){
        raw*=1-clamp(row.fraction,0,1);
        events.push({atMs:now,type:'gem_state',actorId:target.definition.id,targetId:source.definition.id,
          abilityId,amount:row.fraction,detail:'private_qa_defense_used:'+row.familyId});
      }
      if(privateDefense>0)events.push({atMs:now,type:'gem_state',actorId:target.definition.id,targetId:source.definition.id,
        abilityId,amount:privateDefense,detail:'private_qa_defense_used:effect_unyielding'});
    }
    // Server-verified Equipment 2.0 action bonuses apply only to original
    // direct player hits. No periodic, gem, capstone, companion or trait
    // secondary damage can enter these hooks.
    if(eventType==='damage'&&source.definition.team==='players'&&
       source.combatV2&&equipmentTraitRuntime&&!abilityId.startsWith('V2_COUNTER:')){
      const adjusted=equipmentTraitRuntime.directHit(now,source.definition.id,
        target.definition.id,abilityId,raw);
      raw=adjusted.damage;
      if(adjusted.trigger)events.push({atMs:now,type:'equipment_trait_trigger',
        actorId:source.definition.id,targetId:target.definition.id,
        abilityId:'V2_EQUIPMENT_TRAIT:'+adjusted.trigger.traitId,
        amount:Math.round(adjusted.trigger.amount*100)/100,detail:'original_direct_hit_only'});
    }
    // Private QA only. Receipt object is shared across pre-hit and post-HP
    // phases, never exposed in CombatInput or reused by secondary effects.
    const eq2Event=eq2PrivateHit&&!abilityId.startsWith('V2_COUNTER:')&&source.definition.team==='players'&&target.definition.team==='enemies'?{
      now,actorId:source.definition.id,targetId:target.definition.id,abilityId,
      originalClassAbility:source.definition.abilities.some(a=>a.id===abilityId&&a.effects.some(e=>e.kind==='damage')),
      direct:eventType==='damage',physical:effect.damageType==='physical',nontrue:effect.damageType!==undefined&&effect.damageType!=='true',
      sourceAlive:source.alive,targetAlive:target.alive,targetHp:target.hp,targetMaxHp:target.definition.stats.maxHp,shield:target.shield,raw
    }:undefined;
    if(eq2PrivateHit&&eq2Event){
      const adjusted=eq2PrivateHit.beforeDirectHit(eq2Event);
      if(adjusted.activated.length){
        const extra=Math.max(0,Math.min(target.hp,adjusted.raw-target.shield)-Math.min(target.hp,raw-target.shield));
        raw=adjusted.raw;
        events.push({atMs:now,type:'equipment_trait_trigger',actorId:source.definition.id,targetId:target.definition.id,
          abilityId:'V2_QA_HIT:'+adjusted.activated.join('+'),amount:Number(extra.toFixed(2)),detail:'private_qa_current_hit_only'});
      }
    }
    const eq2Incoming=eq2PrivateHit&&source.definition.team==='enemies'&&target.definition.team==='players'?{
      now,actorId:source.definition.id,targetId:target.definition.id,abilityId,
      mitigated:mit>0,
      originalEnemyAbility:abilityId==='BASIC'||(source.definition.abilities.some(a=>a.id===abilityId)&&
        !(source.definition.phases??[]).some(p=>p.id===abilityId)),
      direct:eventType==='damage',physical:effect.damageType==='physical',nontrue:effect.damageType!==undefined&&effect.damageType!=='true',
      sourceAlive:source.alive,targetAlive:target.alive,targetHp:target.hp,targetMaxHp:target.definition.stats.maxHp,shield:target.shield+eq2PrivateHit.shieldAvailable(target.definition.id,now),raw
    }:undefined;
    if(eq2PrivateHit&&eq2Incoming){
      const adjusted=eq2PrivateHit.beforeIncomingHit(eq2Incoming);
      if(adjusted.activated.length){
        const prevented=Math.max(0,Math.min(target.hp,Math.max(0,raw-eq2Incoming.shield))-Math.min(target.hp,Math.max(0,adjusted.raw-eq2Incoming.shield)));
        raw=adjusted.raw;
        events.push({atMs:now,type:'equipment_trait_trigger',actorId:target.definition.id,targetId:source.definition.id,
          abilityId:'V2_QA_DEFENSE:'+adjusted.activated.join('+'),amount:Number(prevented.toFixed(2)),detail:'private_qa_incoming_reduction'});
      }
    }
    // Poison applied as a true-damage DoT attacks HP directly, regardless of shields.
    // Direct true damage retains its legacy shield interaction.
    const bypassShield=eventType==='dot_tick'&&effect.damageType==='true';
    if(worldBossGuardReview&&source.definition.id===worldBossGuardReview.bossId&&target.definition.team==='players'){
      raw*=worldBossGuardReview.bossIncomingMultiplier;
      if(reviewPreReactive!==undefined)reviewPreReactive*=worldBossGuardReview.bossIncomingMultiplier;
    }
    if(protectionTrace&&reviewPreReactive!==undefined){
      // Ordered marginal after Ward, before shields; not a general tank
      // mitigation claim. Keep the two protection lanes non-overlapping.
      const saved=Math.max(0,Math.min(target.hp,reviewPreReactive)-Math.min(target.hp,raw));
      if(saved>0)protectionTrace.push({kind:'reactive_reduction',atMs:now,targetId:target.definition.id,amount:saved});
    }
    if(talentMitigation&&eventType==='damage'&&effect.damageType!=='true'){
      const desired=talentMitigation.before(now,source,target,abilityId);
      raw*=mixedTalentGem?reconcileGemTalentReductionDraft([{sourceId:'resolved_talent',amount:desired}],resolvedGemReduction).remainingMultiplier:1-desired;
    }
    raw=guardHit(now,source,target,abilityId,raw);
    const absorbed=bypassShield?0:Math.min(target.shield,raw);
    const ownedBefore=mixedTalentEffects?(privateDamageGem?.masteryOwnedShieldHp(now,target)??0):0;
    const privateAbsorbed=privateDamageGem?.absorbOwned(now,target,absorbed)??0;
    const ownedNative=mixedTalentEffects?privateDamageGem?.takeMasteryOwnedNativeAbsorption():undefined;
    const shieldBefore=target.shield;
    target.shield-=absorbed;
    if(protectionTrace&&absorbed>0)protectionTrace.push({kind:'absorb',atMs:now,sourceId:source.definition.id,
      targetId:target.definition.id,amount:absorbed,before:shieldBefore,after:target.shield,hpBefore:target.hp,raw});
    // The ordinary shield pool/reflect ledger is untouched by equipment
    // shield consumption. Only residual nontrue original enemy damage qualifies.
    const eq2Absorption=eq2PrivateHit&&eq2Incoming?eq2PrivateHit.absorbShield(eq2Incoming,Math.max(0,raw-absorbed)):undefined;
    if(eq2Absorption){
      events.push({atMs:now,type:'equipment_trait_trigger',actorId:target.definition.id,targetId:source.definition.id,
        abilityId:'V2_QA_SHIELD:'+eq2Absorption.id,amount:eq2Absorption.amount,detail:'private_qa_shield_absorbed'});
      if(eq2Absorption.broken)events.push({atMs:now,type:'equipment_trait_trigger',actorId:target.definition.id,targetId:source.definition.id,
        abilityId:'V2_QA_SHIELD:'+eq2Absorption.id,detail:'private_qa_shield_depleted'});
    }
    // Native shields keep priority. Talent protection is a separate ledger;
    // never add its absorption to the native reflect or class resource lanes.
    const remainingBeforeWardlight=raw-absorbed-(eq2Absorption?.amount??0);
    const ward=target.definition.team==='players'&&source.definition.team==='enemies'&&!bypassShield&&effect.damageType!=='true'?wardlight.get(target.definition.id):undefined;
    const wardlightAbsorbed=ward&&ward.until>now?Math.min(ward.remaining,Math.max(0,remainingBeforeWardlight)):0;
    if(ward&&wardlightAbsorbed>0){
     if(protectionTrace)protectionTrace.push({kind:'wardlight_absorb',atMs:now,ownerId:ward.sourceId,targetId:target.definition.id,amount:wardlightAbsorbed,hpBefore:target.hp,raw:remainingBeforeWardlight});
     ward.remaining-=wardlightAbsorbed;
     if(ward.remaining<=1e-8)wardlight.delete(target.definition.id);
    }
    const residualBeforeTalent=remainingBeforeWardlight-wardlightAbsorbed;
    const talentAbsorbed=!bypassShield&&effect.damageType!=='true'&&source.definition.team==='enemies'
      ?(talentMitigation?.absorbTalent(now,target,Math.max(0,residualBeforeTalent),events)??0):0;
    const residual=residualBeforeTalent-talentAbsorbed;
    const dealt=Math.max(0,(source.combatV2&&eventType==='damage'||worldBossGuardReview)
      ?Math.min(target.hp,residual):residual);
    const talentHpBefore=talentMitigation?target.hp:0;
    target.hp=Math.max(0,target.hp-dealt); source.damageDone+=dealt; target.damageTaken+=dealt;
    const nativeTalentHit=eventType==='damage'&&effect.damageType!=='true';
    const originalTalentLoss=Math.max(0,talentHpBefore-target.hp);
    const settleIncomingTalents=()=>{
      if(talentMitigation&&nativeTalentHit)talentMitigation.after(now,source,target,abilityId,originalTalentLoss,events);
      if(absorbed>0)talentMitigation?.nativeAbsorbed(now,source,target,abilityId,
        mixedTalentEffects?Math.max(0,absorbed-privateAbsorbed-(ownedNative?.untimed??0)):absorbed,
        mixedTalentEffects?Math.max(0,shieldBefore-ownedBefore):shieldBefore,nativeTalentHit,events,ownedNative);
    };
    if(!mixedTalentGem)settleIncomingTalents();
    const privateActualHpDamage=privateDamageGem?Math.max(0,privateHpBefore-target.hp):0;
    const privateOriginalLethal=!!privateDamageGem&&eventType==='damage'&&privateHpBefore>0&&target.hp===0;
    if(eventType==='damage')privateDamageGem?.markRhythmShieldHit(now,source,target,abilityId,absorbed);
    if(privateDamageGem&&eventType==='damage')
      for(const row of privateDamageGem.afterIncomingDefense(now,source,target,abilityId,privateHpBefore))
        events.push({atMs:now,type:'gem_state',actorId:target.definition.id,targetId:source.definition.id,
          abilityId,amount:row.fraction,expiresAtMs:row.expiresAt,detail:'private_qa_defense_earned:'+row.familyId});
    // Gem defensive thresholds must inspect original post-hit HP, before talent recovery.
    if(mixedTalentGem)settleIncomingTalents();
    if(eq2PrivateHit&&eq2Incoming){
      for(const id of eq2PrivateHit.afterIncomingHit(eq2Incoming,Math.max(0,eq2Incoming.targetHp-target.hp)))
        events.push({atMs:now,type:'equipment_trait_trigger',actorId:target.definition.id,targetId:source.definition.id,
          abilityId:'V2_QA_DEFENSE_EARN:'+id,detail:'private_qa_defense_earned'});
      const grant=eq2PrivateHit.afterShieldHit(eq2Incoming,Math.max(0,eq2Incoming.targetHp-target.hp));
      if(grant){
        if(grant.replaced)events.push({atMs:now,type:'equipment_trait_trigger',actorId:target.definition.id,
          abilityId:'V2_QA_SHIELD:'+grant.replaced.id,amount:grant.replaced.remaining,detail:'private_qa_shield_replaced'});
        events.push({atMs:now,type:'equipment_trait_trigger',actorId:target.definition.id,targetId:target.definition.id,
          abilityId:'V2_QA_SHIELD:'+grant.id,amount:grant.amount,expiresAtMs:grant.expiresAt,detail:'private_qa_shield_granted'});
      }
    }
    if(eq2PrivateHit&&eq2Event){
      for(const id of eq2PrivateHit.afterDirectHit(eq2Event,dealt))
        events.push({atMs:now,type:'equipment_trait_trigger',actorId:source.definition.id,targetId:target.definition.id,
          abilityId:'V2_QA_CHARGE:'+id,detail:'private_qa_charge_earned'});
    }
    // Echoing Strike is the only extra direct-skill damage hook in this pass.
    // It is applied ONCE as tagged secondary HP loss, not via applyDamage,
    // so no crit, lifesteal, Ward or gem/trait reentry is possible.
    if(equipmentTraitRuntime&&eventType==='damage'&&source.definition.team==='players'&&
      target.definition.team==='enemies'&&dealt>0&&target.alive&&target.hp>0){
      const echo=equipmentTraitRuntime.afterDirectSkillHit(now,source.definition.id,
        target.definition.id,abilityId,dealt,source.definition.stats.attackPower);
      if(echo){
        const bonus=Math.min(target.hp,guardHit(now,source,target,'V2_EQUIPMENT_TRAIT:echoing_strike',echo.amount));
        if(bonus>0){target.hp-=bonus;source.damageDone+=bonus;target.damageTaken+=bonus;
          events.push({atMs:now,type:'equipment_trait_trigger',actorId:source.definition.id,
            targetId:target.definition.id,abilityId:'V2_EQUIPMENT_TRAIT:echoing_strike',
            amount:Math.round(bonus*100)/100,detail:'secondary_damage_no_recursive_trigger'});
        }
      }
    }
    // Lifesteal is based on real HP damage only: shielding, overkill and
    // reflected/self-generated procs can never inflate the heal.
    if(eventType==='damage'&&source.combatV2&&!abilityId.startsWith('V2_')&&
      (effect.lifestealPct??0)>0&&dealt>0&&source.alive){
      const healed=Math.min(source.definition.stats.maxHp-source.hp,
        dealt*clamp((effect.lifestealPct??0)*(1+sync(source,'lifesteal_strength_pct')),0,.20)*(1+sync(source,'healing_received_pct'))*Math.max(0,1+modifier(source,'healing_received',now))*Math.max(0,1+modifier(source,'lifesteal',now)));
      if(healed>0){source.hp+=healed;source.healingDone+=healed;
        events.push({atMs:now,type:'heal',actorId:source.definition.id,targetId:source.definition.id,
          abilityId:'V2_LIFESTEAL:'+abilityId,amount:Number(healed.toFixed(2))});}
    }
    if(privateDamageGem&&eventType==='damage'){
      emitPrivateStack(now,source,abilityId,privateDamageGem.afterDirectHit(now,source,target,abilityId,crit,dealt));
      if(privateDamageGem.onIncoming(now,source,target,abilityId,privateActualHpDamage))
        events.push({atMs:now,type:'gem_state',actorId:target.definition.id,targetId:source.definition.id,
          abilityId,detail:'private_qa_retaliation_armed'});
      // Terminal recovery: not applyHeal, no charge/trait/secondary triggers.
      if(privateRecovery>0&&source.alive&&source.hp>0){
        const heal=Math.min(privateRecovery,source.definition.stats.maxHp-source.hp);
        if(heal>0){source.hp+=heal;source.healingDone+=heal;
          events.push({atMs:now,type:'heal',actorId:source.definition.id,targetId:source.definition.id,
            abilityId:'V2_QA_GEM_RETALIATION',amount:Number(heal.toFixed(2)),detail:'private_qa_terminal_recovery'});}
      }
    }
    gemOnDamageTakenV1(now,target,dealt);emitGemState(now);
    if(eventType==='damage'&&!abilityId.startsWith('V2_COUNTER:')){const proc=gemOnDirectHitV1(now,source,target,abilityId,crit);emitGemState(now);if(proc.selfHeal>0&&source.alive){const amount=Math.min(source.definition.stats.maxHp-source.hp,source.definition.stats.maxHp*proc.selfHeal);source.hp+=amount;if(amount>0)events.push({atMs:now,type:'heal',actorId:source.definition.id,targetId:source.definition.id,abilityId:'GEM_RETALIATION',amount:Number(amount.toFixed(2))});}}
    addThreat(target,source,dealt*(effect.threatMultiplier??1)); events.push({atMs:now,type:eventType,actorId:source.definition.id,targetId:target.definition.id,abilityId,amount:Number(dealt.toFixed(2)),...(eventType==='damage'?{critical:crit}:{}),...(heavyHit?{detail:'heavy_hit'}:{}),...(absorbed+wardlightAbsorbed>0?{absorbed:Number((absorbed+wardlightAbsorbed).toFixed(2))}:{})});
    if(visualDamageTypes&&dealt>0&&effect.damageType!==undefined)visualDamageTypes.set(events.length-1,effect.damageType);
    // Hidden runtime is gated by an exact signed reward token and original
    // ability provenance. Secondary effects never call this path recursively.
    if(dungeonRewards&&eventType==='damage'&&dealt>0&&source.alive&&target.alive&&
      source.definition.team==='players'&&target.definition.team==='enemies'&&
      target.hp>0&&(abilityId==='BASIC'||source.definition.abilities.some(a=>a.id===abilityId))&&
      !abilityId.startsWith('V2_')){
      for(const action of dungeonRewards.afterOriginalDirectHit({now,
        sourceId:source.definition.id,targetId:target.definition.id,abilityId,
        critical:crit,actualHpDamage:dealt,attackPower:source.definition.stats.attackPower,
        targetMaxHp:target.definition.stats.maxHp,boss:Boolean(target.definition.boss)}))
        applyDungeonRewardAction(now,source,target,action);
    }
    if(dungeonRewards&&eventType==='damage'&&dealt>0&&target.alive&&target.hp>0&&
      source.definition.team==='enemies'&&target.definition.team==='players'&&
      (abilityId==='BASIC'||source.definition.abilities.some(a=>a.id===abilityId))&&
      !(source.definition.phases??[]).some(p=>p.id===abilityId)&&
      !abilityId.startsWith('V2_')){
      for(const action of dungeonRewards.afterOriginalEnemyHit({now,
        sourceId:source.definition.id,targetId:target.definition.id,abilityId,
        hpBeforePct:hpBeforeReactive,hpAfterPct:hpPct(target),actualHpDamage:dealt,
        boss:Boolean(source.definition.boss)}))
        applyDungeonRewardAction(now,target,source,action);
    }
    if(dealt>0){
      if(source.definition.team==='players'){
        resource(source,eventType==='dot_tick'?'periodic_hit':'direct_hit',now,abilityId);
        if(eventType==='damage'&&!abilityId.startsWith('V2_')){
          runCapstone(source,'hit',now,target);
          runReactive(source,'hit',now,target,{critical:crit,
            abilityName:source.definition.abilities.find(a=>a.id===abilityId)?.name??'BASIC'});
          const v2=source.combatV2;
          if(source.definition.combatV2?.capstoneId?.endsWith(':endless_weave')&&v2&&abilityId!=='BASIC'){
            v2.procCounters.spell_hits=(v2.procCounters.spell_hits??0)+1;
            if(v2.procCounters.spell_hits%4===0){
              const dot=target.periodic.find(p=>p.kind==='dot'&&p.sourceId===source.definition.id&&!p.extendedV2);
              if(dot){dot.expiresAt+=2000;dot.extendedV2=true;
                events.push({atMs:now,type:'capstone_trigger',actorId:source.definition.id,targetId:target.definition.id,
                  abilityId:source.definition.combatV2.capstoneId,detail:'extend_dot_2000ms'});}
            }
          }
        }
      }
      if(target.definition.team==='players'){
        resource(target,'damage_taken',now,abilityId);
        if(eventType==='damage'&&!abilityId.startsWith('V2_'))
          runReactive(target,'damage_taken',now,source,{amount:dealt,previousHpPct:hpBeforeReactive});
      }
    }
    if(absorbed>0&&target.definition.team==='players')resource(target,'shield_absorb',now,abilityId);
    // Equipment 2.0 Reflect Damage is separate from legacy reflective shields:
    // one original enemy direct hit, HP actually lost, surviving defender,
    // no unavoidable boss phase/telegraph, no proc chain or reflected hit.
    if(equipmentTraitRuntime&&eventType==='damage'&&
      source.definition.team==='enemies'&&target.definition.team==='players'&&
      source.alive&&target.alive&&target.hp>0&&dealt>0&&
      !(source.definition.phases??[]).some(phase=>phase.id===abilityId)&&
      // Until every boss cast carries a signed avoidable-hit tag, only boss
      // basic attacks may generate equipment reflection. Never cheese telegraphs.
      (!source.definition.boss||abilityId==='BASIC')&&
      !abilityId.startsWith('V2_')&&!abilityId.startsWith('COMPANION_REFLECT')){
      const outcome=equipmentTraitRuntime.retaliation(now,target.definition.id,
        source.definition.id,dealt,target.definition.stats.maxHp,
        source.definition.stats.maxHp,Boolean(source.definition.boss));
      if(outcome){
        const bonus=Math.min(source.hp,guardHit(now,target,source,'V2_EQUIPMENT_TRAIT:'+outcome.traitId,outcome.amount));
        if(bonus>0){source.hp-=bonus;source.damageTaken+=bonus;target.damageDone+=bonus;
          events.push({atMs:now,type:outcome.traitId==='passive_retaliation'?'passive_trigger':'equipment_trait_trigger',actorId:target.definition.id,
            targetId:source.definition.id,abilityId:outcome.traitId==='passive_retaliation'?'V2_PASSIVE:RETALIATION':'V2_EQUIPMENT_TRAIT:'+outcome.traitId,
            amount:Math.round(bonus*100)/100,detail:'retaliation_no_recursive_trigger'});
          if(source.hp<=0&&source.alive){source.alive=false;
            events.push({atMs:now,type:'death',targetId:source.definition.id,
              actorId:target.definition.id,abilityId:'V2_EQUIPMENT_REFLECT'});}
        }
      }
    }
    // Reflect only damage absorbed by the shield that granted this effect. Direct
    // reflection cannot trigger another shield reflection or recurse indefinitely.
    let reflectable=absorbed-privateAbsorbed;
    for(const shield of target.reflectiveShields??[]){
      const used=Math.min(reflectable,shield.remaining);shield.remaining-=used;reflectable-=used;
      const owner=all.find(a=>a.definition.id===shield.sourceId);if(!used||!owner||!source.alive||source===target)continue;
      const reflected=Math.min(source.hp,guardHit(now,owner,source,'COMPANION_REFLECT',used*shield.rate));source.hp-=reflected;source.damageTaken+=reflected;owner.damageDone+=reflected;
      events.push({atMs:now,type:'damage',actorId:owner.definition.id,targetId:source.definition.id,abilityId:'COMPANION_REFLECT',amount:Number(reflected.toFixed(2))});
      if(source.hp<=0){source.alive=false;source.downed=source.definition.team==='players';events.push({atMs:now,type:source.downed?'down':'death',targetId:source.definition.id,actorId:owner.definition.id,abilityId:'COMPANION_REFLECT'});}
    }
    if(target.reflectiveShields)target.reflectiveShields=target.reflectiveShields.filter(s=>s.remaining>0);
    // Private QA only. Heal after a nonlethal incoming HP hit, without class/gem/trait procs.
    potionReview?.afterIncomingHit(now,source,target,dealt,events);
    if(target.hp<=0&&target.alive){
      const kill=privateDamageGem?.onOriginalKill(now,source,target,abilityId,privateOriginalLethal);
      if(kill){
        const heal=Math.min(kill.heal,Math.max(0,source.definition.stats.maxHp-source.hp));
        if(heal>0){source.hp+=heal;source.healingDone+=heal;events.push({atMs:now,type:'heal',actorId:source.definition.id,targetId:source.definition.id,
          abilityId:'V2_QA_GEM_SUSTENANCE',amount:heal,detail:'private_qa_sustenance_heal'});}
        if(kill.barrier>0){source.shield+=kill.barrier;events.push({atMs:now,type:'shield',actorId:source.definition.id,targetId:source.definition.id,
          abilityId:'V2_QA_GEM_SUSTENANCE',amount:kill.barrier,detail:'private_qa_sustenance_barrier'});
          if(mixedTalentGem){privateDamageGem?.recordMasterySustenanceBarrier(source,kill.barrier);talentMitigation?.reconcileBarrierCapacity(now,source,events);}}
        events.push({atMs:now,type:'gem_state',actorId:source.definition.id,targetId:target.definition.id,abilityId,
          detail:'private_qa_sustenance_kill:'+Number(kill.elite)});
      }
      gemOnKillV1(now,source,target);emitGemState(now);target.alive=false;target.downed=target.definition.team==='players';events.push({atMs:now,type:target.downed?'down':'death',targetId:target.definition.id,actorId:source.definition.id,abilityId});
      if(source.combatV2&&target.definition.team==='enemies'&&!abilityId.startsWith('V2_'))
        runReactive(source,'kill',now,target);
    }
    // Iron Riposte is an actual reactive counter window, not only an on-cast
    // attack: a surviving Ironwarden retaliates once per 8s after an enemy
    // hit while its own server-authored Riposte ward is active. No counter
    // may mint Guard, proc direct-hit gems, or chain into another counter.
    if(eventType==='damage'&&source.definition.team==='enemies'&&
      target.definition.team==='players'&&target.alive&&target.hp>0&&
      source.alive&&target.combatV2&&target.combatV2.resource==='guard'&&
      target.modifiers.some(m=>m.sourceId===target.definition.id&&
        m.v2SourceAbilityId?.startsWith('SK2_IRON_RIPOSTE:v2:')&&
        m.kind==='buff'&&m.tag==='damage_taken'&&m.expiresAt>now)){
      const key='skill:iron_riposte_counter';
      const v2=target.combatV2;
      if(now-(v2.procCooldownAt[key]??-Infinity)>=8000){
        v2.procCooldownAt[key]=now;
        applyDamage(now,target,source,{kind:'damage',coeff:.32,damageType:'physical'},
          'V2_COUNTER:IRON_RIPOSTE');
      }
    }
  };
  // Evaluate the recipient's current HP at effect resolution, never at cast
  // selection or as a party-wide snapshot. Only original V2 player class
  // techniques may use authored threshold fields; periodic/proc/legacy paths
  // cannot inherit a bonus merely because a V2 ally is in the encounter.
  const thresholdSupportMultiplier=(source:CombatantState,target:CombatantState,
    abilityId:string,threshold:number|undefined,bonus:number|undefined)=>{
    if(!source.alive||!target.alive||!source.combatV2||
      source.definition.team!=='players'||target.definition.team!=='players'||
      !abilityId.includes(':v2:')||!source.definition.abilities.some(a=>a.id===abilityId)||
      threshold===undefined||bonus===undefined||!Number.isFinite(threshold)||
      !Number.isFinite(bonus)||threshold<=0||threshold>.75||hpPct(target)>=threshold)return 1;
    return 1+clamp(bonus,0,.40);
  };
  const applyHeal=(now:number, source:CombatantState,target:CombatantState,effect:AbilityEffect,abilityId:string,eventType:'heal'|'hot_tick'='heal')=>{ if(!target.alive)return; const direct=eventType==='heal',sourceMult=direct?gemHealingMultiplierV1(source,now):1,receivedMult=Math.max(0,1+modifier(target,'healing_received',now)); const v2HealBonus=direct?thresholdSupportMultiplier(source,target,abilityId,effect.healBelowHpPct,effect.healBonus):1;
    // Original Forge Healing Power boosts authored class heals and class HoTs
    // only, not shields, potion/leech/trait or GEM secondary effects.
    const authoredClassHeal=v2Encounter&&source.definition.team==='players'&&
      Boolean(source.definition.combatV2)&&
      source.definition.abilities.some(a=>a.id===abilityId);
    const forgeHealMultiplier=authoredClassHeal?
      1+clamp(source.definition.combatV2?.equipmentEffects?.forgeHealingPowerPct??0,0,1):1;
    const hpBeforeHeal=target.hp;
    const talentHealing=direct?(talentMitigation?.healReceived(now,source,target,abilityId,events)??0):0;
    const gemHeal=direct?(privateDamageGem?.supportMultiplier(now,source,target,abilityId,'heal')??1):1;
    const talentHealMultiplier=mixedTalentGem&&talentHealing>0?reconcileGemTalentPositiveDraft('missing_hp_heal_multiplier',[{sourceId:'resolved_talent',amount:talentHealing}],resolvedGemSupportDraft(gemHeal)).incrementalMultiplier:1+talentHealing;
    const campHeal=worldBossGuardReview&&source.definition.team==='players'&&target.definition.team==='players'&&
      abilityId!=='V2_EQUIPMENT_TRAIT:restorative_bloom'&&abilityId!=='GEM_RENEWAL'?worldBossGuardReview.healingMultiplier:1;
    const amount=Math.max(0,talentHealMultiplier*campHeal*(source.definition.stats.healingPower*(effect.coeff??0)+(effect.flat??0))*sourceMult*receivedMult*(source.definition.alchemyModifiers?.healing??1)*alchemyAbilityMultiplier(source.definition,abilityId)*v2HealBonus*
      (direct&&source.combatV2?reactiveHealingMultiplierV2(source,target,now):1)*
      forgeHealMultiplier*gemHeal*
      // Derived Renewal and Restorative Bloom already include original heal multipliers.
      (eventType==='hot_tick'&&(abilityId==='GEM_RENEWAL'||abilityId==='V2_EQUIPMENT_TRAIT:restorative_bloom')
        ?1:(1+sync(source,'healing_done_pct'))*(1+sync(target,'healing_received_pct')))); const actual=Math.min(amount,target.definition.stats.maxHp-target.hp); target.hp+=actual; source.healingDone+=actual;
    if(eq2PrivateHit&&direct&&actual>0&&source.definition.team==='players'&&target.definition.team==='players'){
      const earned=eq2PrivateHit.afterEffectiveHeal({now,actorId:source.definition.id,targetId:target.definition.id,abilityId,
        originalClassHeal:authoredClassHeal&&source.definition.abilities.some(a=>a.id===abilityId&&a.effects.some(e=>e.kind==='heal')),actualHeal:actual});
      for(const id of earned)events.push({atMs:now,type:'equipment_trait_trigger',actorId:source.definition.id,targetId:target.definition.id,
        abilityId:'V2_QA_TIMED_EARN:'+id,detail:'private_qa_timed_heal_earned'});
      const supportGrants=eq2PrivateHit.afterSupportHeal({now,actorId:source.definition.id,targetId:target.definition.id,abilityId,
        originalClassHeal:authoredClassHeal&&source.definition.abilities.some(a=>a.id===abilityId&&a.effects.some(e=>e.kind==='heal')),
        direct,sourceAlive:source.alive,targetAlive:target.alive,targetHpBefore:hpBeforeHeal,targetMaxHp:target.definition.stats.maxHp,actualHeal:actual});
      for(const grant of supportGrants){
        if(grant.channel==='shield'){
          if(grant.replaced)events.push({atMs:now,type:'equipment_trait_trigger',actorId:source.definition.id,targetId:target.definition.id,
            abilityId:'V2_QA_SHIELD:'+grant.replaced.id,amount:grant.replaced.remaining,detail:'private_qa_shield_replaced'});
          events.push({atMs:now,type:'equipment_trait_trigger',actorId:source.definition.id,targetId:target.definition.id,
            abilityId:'V2_QA_SHIELD:'+grant.id,amount:grant.amount,expiresAtMs:grant.expiresAt,detail:'private_qa_shield_granted'});
        }else events.push({atMs:now,type:'equipment_trait_trigger',actorId:source.definition.id,targetId:target.definition.id,
          abilityId:'V2_QA_TIMED_EARN:'+grant.id,amount:grant.pct,expiresAtMs:grant.expiresAt,detail:'private_qa_support_defense_earned'});
      }
    }
    if(actual>0&&direct&&source.definition.team==='players'){
      resource(source,'effective_heal',now,abilityId);
      if(!abilityId.startsWith('V2_'))runCapstone(source,'heal',now,target,{amount:actual,healedAlly:source!==target});
    }
    events.push({atMs:now,type:eventType,actorId:source.definition.id,targetId:target.definition.id,abilityId,amount:Number(actual.toFixed(2))});
    if(direct&&!mixedTalentGem)talentMitigation?.healed(now,source,target,abilityId,amount,actual,events);
    // Only original effective direct ally class-heals can trigger these
    // secondary effects. Apply them outside applyHeal to avoid recursive
    // gem, class passive, resource, or other equipment trait hooks.
    if(equipmentTraitRuntime&&direct&&actual>0&&source!==target&&
      source.definition.team==='players'&&target.definition.team==='players'&&
      !abilityId.startsWith('V2_')&&!abilityId.startsWith('GEM_')){
      const other=players.filter(x=>x.alive&&x!==source&&x!==target&&
        x.definition.stats.maxHp>x.hp)
        .sort((a,b)=>a.hp/a.definition.stats.maxHp-b.hp/b.definition.stats.maxHp||
          a.definition.id.localeCompare(b.definition.id))[0];
      if(other){
        const actions=equipmentTraitRuntime.afterDirectAllyHeal(now,source.definition.id,
          target.definition.id,other.definition.id,actual,other.definition.stats.maxHp-other.hp);
        for(const action of actions){
          if(action.effect==='secondary_heal'){
            const healed=Math.min(action.amount,other.definition.stats.maxHp-other.hp);
            if(healed>0){other.hp+=healed;source.healingDone+=healed;
              events.push({atMs:now,type:'equipment_trait_trigger',actorId:source.definition.id,
                targetId:other.definition.id,abilityId:'V2_EQUIPMENT_TRAIT:mending_echo',
                amount:Number(healed.toFixed(2)),detail:'secondary_heal_no_recursive_trigger'});}
          }else if(action.effect==='secondary_hot'){
            const total=action.amount;
            other.periodic=other.periodic.filter(e=>!(e.kind==='hot'&&
              e.sourceId===source.definition.id&&e.effectId==='V2_EQUIPMENT_TRAIT:restorative_bloom'));
            other.periodic.push({sourceId:source.definition.id,
              effectId:'V2_EQUIPMENT_TRAIT:restorative_bloom',kind:'hot',
              coeff:0,flat:total/4,nextTickAt:now+1000,expiresAt:now+4000,tickMs:1000});
            events.push({atMs:now,type:'equipment_trait_trigger',actorId:source.definition.id,
              targetId:other.definition.id,abilityId:'V2_EQUIPMENT_TRAIT:restorative_bloom',
              amount:Number(total.toFixed(2)),detail:'nonstacking_hot_no_recursive_trigger'});
          }
        }
      }
    }
    if(direct&&privateDamageGem){
      privateDamageGem.markSupportOutput(now,source,target,abilityId,'heal',amount);
      const post=privateDamageGem.afterHeal(now,source,target,abilityId,amount,actual);
      if(post.mercy>0){target.shield+=post.mercy;
        events.push({atMs:now,type:'shield',actorId:source.definition.id,targetId:target.definition.id,abilityId:'V2_QA_GEM_MERCY',amount:post.mercy,detail:'private_qa_lifecycle_mercy'});
        if(mixedTalentGem)talentMitigation?.reconcileBarrierCapacity(now,target,events);}
      if(post.renewal>0)events.push({atMs:now,type:'gem_state',actorId:source.definition.id,targetId:target.definition.id,abilityId,amount:post.renewal,detail:'private_qa_lifecycle_renewal_grant'});
    }
    if(direct&&mixedTalentGem)talentMitigation?.healed(now,source,target,abilityId,amount,actual,events);
    if(direct){const post=gemOnDirectHealV1(now,source,target,amount,actual);if(post.mercyBarrier>0){const before=target.shield;target.shield+=post.mercyBarrier;if(protectionTrace)protectionTrace.push({kind:'grant',atMs:now,ownerId:source.definition.id,targetId:target.definition.id,amount:post.mercyBarrier,before,after:target.shield});events.push({atMs:now,type:'shield',actorId:source.definition.id,targetId:target.definition.id,abilityId:'GEM_MERCY',amount:Number(post.mercyBarrier.toFixed(2))});}if(post.renewalTotal>0){const existing=target.periodic.filter(p=>p.effectId==='GEM_RENEWAL'&&p.sourceId===source.definition.id).sort((a,b)=>a.expiresAt-b.expiresAt);while(existing.length>=post.renewalMax){const remove=existing.shift();if(remove)target.periodic=target.periodic.filter(p=>p!==remove);}const tickMs=2000,ticks=Math.max(1,Math.floor(post.renewalDuration/tickMs));target.periodic.push({sourceId:source.definition.id,effectId:'GEM_RENEWAL',kind:'hot',coeff:0,flat:post.renewalTotal/ticks,nextTickAt:now+tickMs,expiresAt:now+post.renewalDuration,tickMs});}gemConsumeSupportChargeV1(now,source);emitGemState(now);}
    enemies.forEach(e=>{if(e.alive)addThreat(e,source,actual*.5*(effect.threatMultiplier??1));}); };
  // Forge Tenacity modifies only ordinary hostile abilities on Combat 2.0
  // actors; boss-exclusive status locks, authored phases, buffs and HoTs
  // remain immune until a distinct approved mechanic tag exists.
  const forgeStatusDuration=(source:CombatantState,target:CombatantState,
      abilityId:string,baseDurationMs:number)=>{
    if(!v2Encounter||source.definition.team!=='enemies'||source.definition.boss||
      target.definition.team!=='players'||!target.definition.combatV2||
      !source.definition.abilities.some(a=>a.id===abilityId))
      return baseDurationMs;
    const tenacity=clamp(target.definition.combatV2.equipmentEffects?.tenacityPp??0,0,1);
    return Math.max(1,Math.round(baseDurationMs*(1-tenacity)));
  };
  const applyEffect=(now:number, source:CombatantState,target:CombatantState,effect:AbilityEffect,abilityId:string)=>{
    if(effect.kind==='damage')return applyDamage(now,source,target,effect,abilityId);
    if(effect.kind==='heal')return applyHeal(now,source,target,effect,abilityId);
    if(effect.kind==='shield'){if(v2Encounter&&!target.alive)return;if(worldBossGuardReview&&source===target&&target.definition.id===worldBossGuardReview.bossId&&abilityId.startsWith('WB2_')){worldBossGuardReview.restore(now,abilityId,Math.max(0,effect.flat??0));return;}const requested=Math.max(0,1+modifier(target,'shield_received',now))*Math.max(0,(source.definition.stats.healingPower*(effect.coeff??0)+(effect.flat??0))*gemShieldMultiplierV1(source,now)*(source.definition.alchemyModifiers?.shielding??1)*alchemyAbilityMultiplier(source.definition,abilityId)*
      thresholdSupportMultiplier(source,target,abilityId,effect.shieldBelowHpPct,effect.shieldBonus)*
      (source.combatV2?reactiveShieldMultiplierV2(source,target,now):1)*
      (v2Encounter?(source.definition.tags?.includes('combat-v2-core-unified-output-v1')?
        (source.definition.team==='players'&&source.definition.combatV2&&source.definition.abilities.some(a=>a.id===abilityId&&a.effects.some(e=>e.kind==='shield'))?
          1+clamp(source.definition.combatV2.equipmentEffects?.forgeHealingPowerPct??0,0,1):1):
        1+clamp(source.definition.combatV2?.equipmentEffects?.shieldStrengthPct??0,0,1)):1)*
      (1+sync(source,'shield_strength_pct'))*(privateDamageGem?.supportMultiplier(now,source,target,abilityId,'shield')??1));
      const gemOwnedBefore=mixedTalentEffects?(privateDamageGem?.masteryOwnedShieldHp(now,target)??0):0;
      const privateAegis=privateDamageGem?.aegisBarrier(now,source,target,abilityId,requested,effect);
      const amt=privateAegis?.amount??(enemyV2Effects&&target.definition.team==='enemies'
        ?enemyV2AllowedShieldAmount(target.definition.stats.maxHp,target.shield,requested):requested);
      const shieldGrantBefore=target.shield;
      target.shield+=amt;
      if(!mixedTalentEffects||!privateAegis?.owned)talentMitigation?.nativeGrant(source,target,abilityId,
        mixedTalentEffects&&privateAegis?Math.min(requested,amt):amt,
        mixedTalentEffects?Math.max(0,shieldGrantBefore-gemOwnedBefore):shieldGrantBefore);
      if(protectionTrace&&amt>0)protectionTrace.push({kind:'grant',atMs:now,ownerId:source.definition.id,targetId:target.definition.id,amount:amt,before:shieldGrantBefore,after:target.shield});
      if(privateAegis&&privateAegis.amount>0)events.push({atMs:now,type:'gem_state',actorId:source.definition.id,targetId:target.definition.id,abilityId,
        amount:privateAegis.amount,detail:privateAegis.owned?'private_qa_lifecycle_aegis_grant':'private_qa_lifecycle_aegis_magnitude_only'});
      privateDamageGem?.markSupportOutput(now,source,target,abilityId,'shield',amt);
      emitPrivateAllySupport(now,source,target,abilityId,'shield',amt);
      if(privateDamageGem)for(const row of privateDamageGem.onBarrier(now,source,target,abilityId,amt))
        events.push({atMs:now,type:'gem_state',actorId:source.definition.id,targetId:row.recipientId,
          abilityId,amount:row.fraction,expiresAtMs:row.expiresAt,detail:'private_qa_defense_earned:'+row.familyId});
      if(effect.shieldReflectPct&&amt>0)(target.reflectiveShields??=[]).push({remaining:amt,rate:clamp(effect.shieldReflectPct,0,.5),sourceId:source.definition.id});gemOnShieldAppliedV1(now,source,target);gemConsumeSupportChargeV1(now,source);emitGemState(now);events.push({atMs:now,type:'shield',actorId:source.definition.id,targetId:target.definition.id,abilityId,amount:Number(amt.toFixed(2))});if(amt>0&&source.definition.team==='players'){
      resource(source,'shield_granted',now,abilityId);
      if(!abilityId.startsWith('V2_CAPSTONE')){
        const ability=source.definition.abilities.find(a=>a.id===abilityId);
        const isPartyShield=effect.target==='all_allies'||ability?.target==='all_allies';
        runCapstone(source,'shield',now,target,{amount:amt,isPartyShield});
      }
    }return;}
    if(effect.kind==='dot'||effect.kind==='hot'){
      const isHex=effect.kind==='dot'&&
        (effect.damageType==='shadow'||effect.damageType==='arcane'||effect.damageType==='nature');
      const unifiedOutput=source.definition.tags?.includes('combat-v2-core-unified-output-v1');
      const periodicDamageBonus=unifiedOutput?
        (v2Encounter&&effect.kind==='dot'&&source.definition.team==='players'&&source.definition.combatV2&&
         !abilityId.startsWith('V2_')&&source.definition.abilities.some(a=>a.id===abilityId&&a.effects.some(e=>e.kind==='dot'))?
          clamp(source.definition.combatV2.equipmentEffects?.abilityDamagePct??0,0,1):0):
        (isHex&&v2Encounter?clamp(source.definition.combatV2?.equipmentEffects?.hexPotencyPct??0,0,1):0);
      const expiresAt=now+(effect.kind==='dot'?
        forgeStatusDuration(source,target,abilityId,effect.durationMs??3000):
        effect.durationMs??3000);
      const harmfulResist=effect.kind==='dot'&&source.definition.team==='enemies'&&target.definition.team==='players'
        ?sync(target,'harmful_effect_resist_pct'):0;
      const periodic:CombatantState['periodic'][number]={sourceId:source.definition.id,effectId:abilityId,kind:effect.kind,
        coeff:(effect.coeff??0)*(1+periodicDamageBonus)*(1-harmfulResist),flat:((effect.flat??0)+(effect.kind==='dot'&&source.definition.team==='enemies'?target.definition.stats.maxHp*clamp(effect.targetMaxHpPct??0,0,.05):0))*(1+periodicDamageBonus)*(1-harmfulResist),
        damageType:effect.damageType,tag:effect.tag??effect.damageType??effect.kind,
        nextTickAt:now+(effect.tickMs??1000),expiresAt,tickMs:effect.tickMs??1000,
        ...(source.combatV2&&abilityId.includes(':v2:')?{v2AppliedAtMs:now}:{})};
      if(enemyV2Effects&&source.definition.team==='enemies')
        target.periodic=applyEnemyV2Periodic(target.periodic,periodic).entries;
      else {
        // A V2 class skill refreshes its own previously cast DoT/HoT instead
        // of multiplying periodic instances indefinitely. Preserve distinct
        // sources and any separately authored same-cast ticks.
        if(source.combatV2&&abilityId.includes(':v2:')){
          target.periodic=target.periodic.filter(p=>
            p.sourceId!==source.definition.id||p.effectId!==abilityId||
            p.kind!==periodic.kind||p.tag!==periodic.tag||
            p.v2AppliedAtMs===now);
        }
        target.periodic.push(periodic);
      }
      if(effect.kind==='dot'&&target.periodic.includes(periodic))talentMitigation?.registerPeriodic(source,target,periodic);
      events.push({atMs:now,type:'status_apply',actorId:source.definition.id,targetId:target.definition.id,abilityId,statusKind:effect.kind,statusTag:effect.tag??effect.damageType??effect.kind,expiresAtMs:expiresAt});return;}
    if(effect.kind==='cleanse'){
      // Legacy cleanse removes DoTs only. A server-compiled V2 class cleanse
      // additionally removes active debuffs; beneficial buffs/HoTs, gems,
      // shields and boss phase state must survive. Never change legacy replay.
      const removed=target.periodic.filter(p=>p.kind==='dot');
      target.periodic=target.periodic.filter(p=>p.kind!=='dot');
      const removedDebuffs=source.combatV2
        ?target.modifiers.filter(m=>m.kind==='debuff'&&m.expiresAt>now):[];
      if(source.combatV2)
        target.modifiers=target.modifiers.filter(m=>m.kind!=='debuff');
      for(const p of removed)events.push({atMs:now,type:'status_remove',actorId:source.definition.id,targetId:target.definition.id,abilityId,statusKind:'dot',statusTag:p.tag??'dot'});
      for(const m of removedDebuffs)events.push({atMs:now,type:'status_remove',actorId:source.definition.id,targetId:target.definition.id,abilityId,statusKind:'debuff',statusTag:m.tag,detail:'combat_v2_cleanse'});
      if((removed.length||removedDebuffs.length)&&source.combatV2&&!abilityId.startsWith('V2_'))
        runReactive(source,'cleanse',now,target);
      return;
    }
    if(effect.kind==='interrupt'){ if(target.casting){ const interruptedAbilityId=target.casting.abilityId,def=target.definition.abilities.find(a=>a.id===interruptedAbilityId);
      if(def?.interruptible){target.casting=undefined;
      const recovery=sync(source,'interrupt_recovery_pct');
      if(recovery>0)target.cooldownReadyAt[interruptedAbilityId]=Math.max(target.cooldownReadyAt[interruptedAbilityId]??now,now)+Math.round(def.cooldownMs*recovery);
      source.interrupts++;events.push({atMs:now,type:'interrupt',actorId:source.definition.id,targetId:target.definition.id,abilityId,interruptedAbilityId});if(source.definition.team==='players'){
        resource(source,'interrupt',now,abilityId);
        if(!abilityId.startsWith('V2_')){
          runCapstone(source,'interrupt',now,target);
          runReactive(source,'interrupt',now,target);
        }
      }}} return; }
    if(effect.kind==='taunt'){ if(target.definition.team==='enemies'){const top=Math.max(1,...Object.values(target.threat));target.threat[source.definition.id]=top+Math.max(100,effect.value??100);if(source.definition.team==='players'){
        resource(source,'taunt',now,abilityId);
        if(!abilityId.startsWith('V2_'))runReactive(source,'taunt',now,target);
      }}return;}
    if(effect.kind==='buff'||effect.kind==='debuff'){const tag=effect.tag??'generic',
      expiresAt=now+(effect.kind==='debuff'?
        forgeStatusDuration(source,target,abilityId,effect.durationMs??5000):
        effect.durationMs??5000);const capstoneId=abilityId.startsWith('V2_CAPSTONE:')||abilityId.startsWith('V2_PASSIVE:')?abilityId:undefined;
      if(capstoneId&&effect.kind==='buff')target.modifiers=target.modifiers.filter(m=>m.v2CapstoneId!==capstoneId||m.tag!==tag);
      const classSkillId=source.combatV2&&abilityId.includes(':v2:')?abilityId:undefined;
      const privateFreshDebuff=privateDamageGem&&effect.kind==='debuff'&&!target.modifiers.some(m=>
        m.kind==='debuff'&&m.sourceId===source.definition.id&&m.tag===tag&&m.expiresAt>now);
      if(classSkillId){
        // Refresh only an older copy of this exact authored buff/debuff.
        // Distinct abilities, party sources and separate effects in one cast
        // remain independent. Legacy status stacking stays unchanged.
        target.modifiers=target.modifiers.filter(m=>
          m.v2SourceAbilityId!==classSkillId||m.sourceId!==source.definition.id||
          m.kind!==effect.kind||m.tag!==tag||m.createdAt===now);
      }
      const harmfulResist=effect.kind==='debuff'&&source.definition.team==='enemies'&&target.definition.team==='players'
        ?sync(target,'harmful_effect_resist_pct'):0;
      const modifierEntry:CombatantState['modifiers'][number]={sourceId:source.definition.id,tag,value:(effect.value??0)*(1-harmfulResist),expiresAt,createdAt:now,kind:effect.kind,
        ...(capstoneId?{v2CapstoneId:capstoneId}:{}),
        ...(classSkillId?{v2SourceAbilityId:classSkillId}:{})};
      if(enemyV2Effects&&source.definition.team==='enemies')
        target.modifiers=applyEnemyV2Modifier(target.modifiers,modifierEntry).entries;
      else target.modifiers.push(modifierEntry);
      if(effect.kind==='buff'&&target.modifiers.includes(modifierEntry))
        emitPrivateAllySupport(now,source,target,abilityId,'buff',Math.abs(modifierEntry.value));
      if(effect.kind==='debuff'&&target.modifiers.includes(modifierEntry)&&modifierEntry.value!==0&&modifierEntry.expiresAt>now)talentMitigation?.debuff(now,source,target,abilityId,events);
      if(privateDamageGem&&effect.kind==='debuff')privateDamageGem.onDebuff(now,source,target,abilityId,modifierEntry,!!privateFreshDebuff);
      events.push({atMs:now,type:'status_apply',actorId:source.definition.id,targetId:target.definition.id,abilityId,statusKind:effect.kind,statusTag:tag,expiresAtMs:expiresAt});if(effect.kind==='debuff')gemOnDebuffAppliedV1(now,source,target);else gemOnBuffAppliedV1(now,source,target);emitGemState(now);return;}
  };

  runCapstone=(actor,kind,now,target,ctx={})=>{
    if(!v2Encounter||!actor.alive||!actor.combatV2)return;
    const result=triggerCapstoneV2(actor,kind,now,ctx);
    if(!result.event&&!result.actions.length)return;
    if(result.event)events.push(result.event);
    for(const action of result.actions){
      let targets:CombatantState[]=[];
      switch(action.target){
        case 'self':targets=[actor];break;
        case 'target':targets=target?[target]:[actor];break;
        case 'enemy':targets=living(actor.definition.team==='players'?enemies:players).slice(0,1);break;
        case 'tank':targets=living(players).filter(p=>p.definition.role==='tank').slice(0,1);break;
        case 'lowest_hp_ally':{
          const allies=living(actor.definition.team==='players'?players:enemies);
          if(allies.length)targets=[allies.reduce((a,b)=>hpPct(a)<hpPct(b)?a:b)];
          break;
        }
        case 'all_allies':targets=living(actor.definition.team==='players'?players:enemies);break;
      }
      for(const destination of targets){
        if(destination.alive)applyEffect(now,actor,destination,action.effect,'V2_CAPSTONE:'+actor.definition.combatV2?.capstoneId);
      }
    }
  };

  runReactive=(actor,kind,now,target,ctx={})=>{
    if(!actor.alive||!actor.combatV2||!v2Encounter)return;
    const actions=triggerReactivePassiveV2(actor,kind,now,ctx);
    if(kind==='damage_taken')actions.push(...defensiveReactiveTriggerV2(actor,now));
    for(const action of actions){
      events.push({atMs:now,type:'passive_trigger',actorId:actor.definition.id,
        targetId:target?.definition.id,abilityId:'V2_PASSIVE:'+action.node,detail:kind});
      const affected=action.target==='all_allies'?living(players):
        action.target==='self'?[actor]:target?.alive?[target]:[];
      for(const recipient of affected){
        if(recipient.alive)applyEffect(now,actor,recipient,action.effect,'V2_PASSIVE:'+action.node);
      }
    }
  };

  const eq2Haste=(actor:CombatantState,now:number)=>{
    const active=eq2PrivateHit?.timedStat(actor.definition.id,now,'haste');
    if(!active?.pct)return 0;
    events.push({atMs:now,type:'equipment_trait_trigger',actorId:actor.definition.id,
      abilityId:'V2_QA_TIMED:'+active.ids.join('+'),amount:active.pct,detail:'private_qa_timed_haste_used'});
    return active.pct/100;
  };
  const cadence=(actor:CombatantState,now:number,abilityId:string)=>{
    const gemHaste=gemEffectiveHasteV1(actor,now),setHaste=eq2Haste(actor,now),privateHaste=privateGemHaste(now,actor,abilityId),status=statusHaste(actor,now);
    const raw=nominalSpeed(actor);
    // Preserve historical arithmetic and existing source log order exactly.
    const talentSpeed=mixedSpeed(talentMitigation?.speed(actor,now)??0,privateHaste);
    const multiplier=raw===undefined?1+gemHaste+setHaste+privateHaste+status+talentSpeed:
      1+actor.definition.stats.haste+temporarySpeedProjectionQA(raw,gemHaste-actor.definition.stats.haste+setHaste+privateHaste+status+sync(actor,'speed_pct')+talentSpeed).hasteDelta;
    return Math.max(.25,multiplier)*(1+sync(actor,'haste_pct'));
  };
  for(let now=0; now<=maxMs; now+=tick){
    if(wardlight.size)expireWardlight(now);
    talentMitigation?.tick(now,players[0],events);
    if(privateDamageGem){
      const life=privateDamageGem.tickLifecycle(now);
      for(const row of life.expired){
        const recipient=players.find(p=>p.definition.id===row.recipientId);
        if(!recipient||recipient.shield+1e-7<row.remaining)throw Error('private_gem_barrier_expiry_pool');
        recipient.shield=Math.max(0,recipient.shield-row.remaining);
        events.push({atMs:now,type:'gem_state',actorId:row.casterId,targetId:row.recipientId,amount:row.remaining,
          detail:'private_qa_lifecycle_barrier_expired:'+row.id});
      }
      const terminal=(casterId:string,targetId:string,requested:number,abilityId:string)=>{
        const src=players.find(p=>p.definition.id===casterId),dest=players.find(p=>p.definition.id===targetId);
        if(!src?.alive||!dest?.alive||dest.hp<=0)return;
        const actual=Math.min(requested,Math.max(0,dest.definition.stats.maxHp-dest.hp));
        if(actual<=0)return;
        dest.hp+=actual;src.healingDone+=actual;
        events.push({atMs:now,type:'heal',actorId:casterId,targetId,abilityId,amount:actual,detail:'private_qa_lifecycle_terminal'});
      };
      for(const row of life.expiryHeals)terminal(row.casterId,row.recipientId,row.amount,'V2_QA_GEM_AEGIS_EXPIRY');
      for(const row of life.renewalHeals)terminal(row.casterId,row.targetId,row.amount,'V2_QA_GEM_RENEWAL_TICK');
    }
    for(let expired=eq2PrivateHit?.expireShield(now);expired;expired=eq2PrivateHit?.expireShield(now))
      events.push({atMs:now,type:'equipment_trait_trigger',actorId:expired.ownerId,
        abilityId:'V2_QA_SHIELD:'+expired.id,amount:expired.remaining,detail:'private_qa_shield_expired'});
    if(v2Encounter)for(const actor of players){
      const v2=actor.combatV2;if(!actor.alive||!v2)continue;
      // Catch up to three pulses on coarser deterministic tick settings.
      // Totem pulses are periodic nature damage: no direct-hit gem or combo proc.
      let resolved=0;
      while(v2.activeTotem&&now>=v2.activeTotem.nextPulseAtMs&&resolved++<3){
        const totem=v2.activeTotem;
        const target=living(enemies)[0];
        if(target)applyDamage(now,actor,target,{
          kind:'damage',coeff:totem.pulseCoeff,damageType:'nature',
        },'V2_TOTEM:'+totem.abilityId,'dot_tick');
        totem.pulsesRemaining--;
        totem.nextPulseAtMs+=2000;
        if(totem.pulsesRemaining<=0)v2.activeTotem=undefined;
      }
      const due=v2.scheduledTotemAt.filter(at=>at<=now);
      v2.scheduledTotemAt=v2.scheduledTotemAt.filter(at=>at>now);
      for(const at of due)runCapstone(actor,'totem_expires',now);
    }
    for(const state of all){ if(!state.alive)continue; state.modifiers=state.modifiers.filter(m=>m.expiresAt>now);
      for(const p of [...state.periodic]){
        if(!state.alive)break;
        if(p.nextTickAt<=now&&p.expiresAt>=now){
          const src=all.find(x=>x.definition.id===p.sourceId);
          if(src?.alive){
            if(dungeonRewards&&p.effectId.startsWith('V2_DUNGEON_REWARD:')&&
               p.sourceId===dungeonRewards.actorId&&p.kind==='dot'){
              // Authorized Bleed is an HP tick, not a second direct hit.
              // No new accuracy/crit RNG, ward, gem, class resource or trait proc.
              const actual=Math.min(state.hp,Math.max(0,p.flat));
              if(actual>0){
                state.hp-=actual;state.damageTaken+=actual;src.damageDone+=actual;
                events.push({atMs:now,type:'dot_tick',actorId:src.definition.id,
                  targetId:state.definition.id,abilityId:p.effectId,
                  amount:Number(actual.toFixed(2)),detail:'no_recursive_reward_trigger'});
                if(state.hp<=0){
                  state.alive=false;state.downed=state.definition.team==='players';
                  events.push({atMs:now,type:state.downed?'down':'death',
                    actorId:src.definition.id,targetId:state.definition.id,abilityId:p.effectId});
                }
              }
            }else{
              const fx:AbilityEffect={kind:p.kind,coeff:p.coeff,flat:p.flat,
                damageType:p.damageType,tag:p.tag};
              p.kind==='dot'?applyDamage(now,src,state,fx,p.effectId,'dot_tick',talentMitigation?p:undefined):
                applyHeal(now,src,state,fx,p.effectId,'hot_tick');
            }
          }
          p.nextTickAt+=p.tickMs;
        }
      }
      state.periodic=state.periodic.filter(p=>p.expiresAt>now);
    }
    if(!living(enemies).length){captureVisual(now,true);events.push({atMs:now,type:'combat_end',detail:'victory'});return{victory:true,durationMs:now,reason:'victory',events,players,enemies};}
    if(!living(players).length){captureVisual(now,true);events.push({atMs:now,type:'combat_end',detail:'wipe'});return{victory:false,durationMs:now,reason:'wipe',events,players,enemies};}

    // Generic HP-threshold boss phases. Data declares the phase; engine applies it once.
    for(const boss of bosses){
      if(!boss.alive)continue;
      for(const phase of phasesByBoss.get(boss)??[]){
        if(hpPct(boss)<=phase.hpPct && !boss.triggeredPhases.includes(phase.id)){
          boss.triggeredPhases.push(phase.id); events.push({atMs:now,type:'phase',actorId:boss.definition.id,abilityId:phase.id,detail:`hp<=${phase.hpPct}`});gemOnBossPhaseV1(now,players);emitGemState(now);privateDamageGem?.onBossPhase(now);
          for(const fx of phase.effects){ for(const t of targetsFor(fx.target??phase.target,boss,enemies,players,rng,`${now}:${phase.id}:phase`)) applyEffect(now,boss,t,fx,phase.id); }
        }
      }
    }

    // Read-only, time-aware private talent protection; ordinary callers retain the default native shield projection.
    const shieldRead=talentMitigation?.hasTalentEffects?(actor:CombatantState,through=now)=>Math.max(0,actor.shield-(mixedTalentEffects?Math.max(0,(privateDamageGem?.masteryOwnedShieldHp(now,actor)??0)-(privateDamageGem?.masteryOwnedShieldHp(now,actor,through)??0)):0))+talentMitigation.availableShield(now,actor,through):undefined;
    for(const actor of all){ if(!actor.alive)continue; const allies=actor.definition.team==='players'?players:enemies, foes=actor.definition.team==='players'?enemies:players;
      if(actor.casting && actor.casting.completesAt<=now){ const ab=actor.definition.abilities.find(a=>a.id===actor.casting!.abilityId); const target=all.find(x=>x.definition.id===actor.casting!.targetId); actor.casting=undefined; const emergencyReplacement=tacticalAi&&ab&&!target?.alive&&emergencySupportRankV2(ab,actor,allies,foes,shieldRead)>0
        ?supportTargetsV2(ab.target,actor,allies,foes,rng,`${now}:${ab.id}:emergency_retarget`,ab,undefined,shieldRead)[0]:undefined;
        const resolvedTarget=target?.alive?target:emergencyReplacement;
        if(ab&&resolvedTarget?.alive){events.push({atMs:now,type:'cast_complete',actorId:actor.definition.id,targetId:resolvedTarget.definition.id,abilityId:ab.id});gemOnAbilityUsedV1(now,actor,ab);emitGemState(now); const executed=spend(actor,ab,now);for(const fx of executed.effects){ for(const t of (tacticalAi&&pureSingleHealV2(actor,ab)&&resolvedTarget.hp<resolvedTarget.definition.stats.maxHp&&
          (hpPct(resolvedTarget)<CRITICAL_SUPPORT_HP_V2||!allies.some(a=>a.alive&&hpPct(a)<CRITICAL_SUPPORT_HP_V2))
          ?[resolvedTarget]:tacticalAi?supportTargetsV2(fx.target??ab.target,actor,allies,foes,rng,`${now}:${ab.id}:target`,ab,fx,shieldRead):formationTargets(fx.target??ab.target,actor,allies,foes,rng,`${now}:${ab.id}:target`)))applyEffect(now,actor,t,fx,ab.id); }finishPrivateGemAction(now,actor,ab.id); } }
      if(actor.casting)continue;
      const wardPulse=wardlightAbility(actor);
      if(wardPulse&&actor.definition.team==='players'&&(actor.cooldownReadyAt[wardPulse.id]??0)<=now){
       const target=wardlightTarget(allies),fx=wardPulse.effects[0];
       if(wardPulse.effects.length!==1||fx.kind!=='shield'||fx.tag!==WARDLIGHT_TAG_V1||fx.durationMs!==WARDLIGHT_DURATION_MS_V1||wardPulse.cooldownMs!==WARDLIGHT_COOLDOWN_MS_V1||!Number.isFinite(fx.flat)||fx.flat!<=0)throw Error('invalid_wardlight_ability');
       // If the weakest ally already has Wardlight, wait. Multiple Wardlings
       // cannot stack or replace a still-active barrier on the same target.
       if(target&&!wardlight.has(target.definition.id)){
        const amount=Math.min(fx.flat!,actor.definition.stats.maxHp*WARDLIGHT_CAP_V1);
        actor.cooldownReadyAt[wardPulse.id]=now+WARDLIGHT_COOLDOWN_MS_V1;
        wardlight.set(target.definition.id,{remaining:amount,until:now+WARDLIGHT_DURATION_MS_V1,sourceId:actor.definition.id,abilityId:wardPulse.id});
        if(protectionTrace)protectionTrace.push({kind:'wardlight_grant',atMs:now,ownerId:actor.definition.id,targetId:target.definition.id,amount});
        events.push({atMs:now,type:'shield',actorId:actor.definition.id,targetId:target.definition.id,abilityId:wardPulse.id,amount:Number(amount.toFixed(2)),expiresAtMs:now+WARDLIGHT_DURATION_MS_V1,detail:'wardlight_pulse_v1'});
        continue;
       }
      }

      // A summoned V2 Thunder Totem must finish its 2/4/6s pulse train.
      // Otherwise base haste shortens its 6s cooldown to ~5.6s, AI
      // recasts at ~5.7s and silently erases the third scheduled pulse.
      // Manual/other source recasts still use the existing refresh-not-stack rule.
      // Cast completion has already settled. Cache only this actor's read-only
      // selection; never reuse after an effect or for another actor on the same tick.
      let pressureMemo:CombatantState[]|undefined;
      const pressureFor=()=>pressureMemo??=incomingBossPressureV2(now,allies,foes,mitigationConstant,shieldRead);
      const uncachedHealPlan=(a:AbilityDefinition)=>tacticalAi?coordinatedHealV2(actor,a,allies,foes,now,mitigationConstant,pressureFor):undefined;
      const healPlanFor=tacticalAi&&supportV2(actor)?memoizeCombatQuery(uncachedHealPlan):uncachedHealPlan;
      const uncachedAvailable=(a:AbilityDefinition)=>{
        if(a.tags?.includes(WARDLIGHT_TAG_V1)||(actor.cooldownReadyAt[a.id]??0)>now||!conditionOk(a,actor,allies,foes))return false;
        const healPlan=healPlanFor(a);
        return !(tacticalAi&&actor.combatV2&&a.id.includes(':v2:')&&a.target==='interruptible_casting_enemy'&&
          !foes.some(e=>e.alive&&e.casting&&e.definition.abilities.some(b=>b.id===e.casting!.abilityId&&b.interruptible)))&&
        !(healPlan&&!healPlan.target)&&
        (!tacticalAi||!redundantPureShieldV2(actor,a,allies,foes,now,mitigationConstant,pressureFor,shieldRead))&&
        !(actor.combatV2?.activeTotem&&
          actor.definition.combatV2?.resource==='resonance'&&
          a.name==='Thunder Totem'&&a.id.includes(':v2:'));
      };
      const available=tacticalAi&&actor.combatV2?memoizeCombatQuery(uncachedAvailable):uncachedAvailable;
      const ordered=abilitiesByActor.get(actor)??[];
      let ab=ordered.find(available);
      let emergencyRank=0;
      let predictiveTargets:CombatantState[]|undefined;
      if(tacticalAi&&supportV2(actor)){
        const critical=allies.filter(a=>a.alive&&hpPct(a)<CRITICAL_SUPPORT_HP_V2);
        if(critical.length){
          // Already sorted by authored priority: ties preserve that order.
          for(const candidate of ordered){
            if(!available(candidate))continue;
            const rank=emergencySupportRankV2(candidate,actor,allies,foes,shieldRead);
            if(rank>emergencyRank){emergencyRank=rank;ab=candidate;}
            if(emergencyRank===2)break;
          }
          if(emergencyRank===2&&ab?.target==='all_allies'&&critical.length===1&&
            living(allies).filter(a=>hpPct(a)<.50).length===1){
            const ordinary=ordered.find(a=>available(a)&&a.castTimeMs<=ab!.castTimeMs&&
              ordinaryHealSufficientV2(a,actor,critical[0],allies,foes,now));
            if(ordinary)ab=ordinary;
          }
        }
        if(!emergencyRank){
          const pressure=pressureFor();
          if(pressure.length){
            let coverage=0;
            for(const candidate of ordered){
              if((actor.cooldownReadyAt[candidate.id]??0)>now||
                (!available(candidate)&&candidate.aiCondition!=='ally_below_80_or_targeted'))continue;
              const targets=predictiveShieldTargetsV2(candidate,actor,pressure,allies);
              const count=targets.filter(t=>pressure.includes(t)).length;
              if(count>coverage){coverage=count;ab=candidate;predictiveTargets=targets;}
            }
          }
        }
      }
      if(tacticalAi&&tankV2(actor)){
        const decision=tankProtectionDecisionV2(actor,ordered,allies,foes,now,mitigationConstant,pressureFor,shieldRead);
        if(decision){ab=decision.ability;predictiveTargets=decision.targets;}
      }
      if(tacticalAi&&damageV2(actor)){
        const decision=damageTacticsV2(actor,ordered,allies,foes,now,mitigationConstant,shieldRead);
        if(decision){ab=decision.ability;predictiveTargets=decision.targets;}
        else if(ab)ab=sequenceDamageActionV2(actor,ab,ordered,foes,now,available,sequenceHoldsV2);
      }
      if(ab){ const coordinated=healPlanFor(ab);
        const ts=predictiveTargets??(coordinated?.target?[coordinated.target]:tacticalAi?supportTargetsV2(ab.target,actor,allies,foes,rng,`${now}:${ab.id}:select`,ab,undefined,shieldRead):formationTargets(ab.target,actor,allies,foes,rng,`${now}:${ab.id}:select`)); const t=ts[0]; if(t){ sequenceHoldsV2.delete(actor.definition.id+':'+ab.id); actor.cooldownReadyAt[ab.id]=now+Math.round(ab.cooldownMs/cadence(actor,now,ab.id)); if(ab.castTimeMs>0){actor.casting={abilityId:ab.id,completesAt:now+ab.castTimeMs,targetId:t.definition.id};events.push({atMs:now,type:'cast_start',actorId:actor.definition.id,targetId:t.definition.id,abilityId:ab.id});}else{gemOnAbilityUsedV1(now,actor,ab);emitGemState(now);const executed=spend(actor,ab,now);for(const fx of executed.effects){for(const x of (fx.target&&!(((tacticalAi&&(tankV2(actor)||damageV2(actor)))&&predictiveTargets||coordinated?.target)&&fx.target===ab.target)?(tacticalAi?supportTargetsV2(fx.target,actor,allies,foes,rng,`${now}:${ab.id}:effect`,ab,fx,shieldRead):formationTargets(fx.target,actor,allies,foes,rng,`${now}:${ab.id}:effect`)):ts)){if(x.alive)applyEffect(now,actor,x,fx,ab.id);}}finishPrivateGemAction(now,actor,ab.id);} continue; } }
      if(actor.nextBasicAt<=now){ const t=chooseFormationEnemy(actor,foes,rng,`${now}:${actor.definition.id}:basic`); if(t){talentMitigation?.begin(now,actor,'BASIC',events);beginPrivateGemAction(now,actor,'BASIC');applyDamage(now,actor,t,{kind:'damage',coeff:actor.definition.basicAttackCoeff,damageType:'physical',threatMultiplier:actor.definition.role==='tank'?2.5:1},'BASIC');finishPrivateGemAction(now,actor,'BASIC');actor.nextBasicAt=now+Math.round(actor.definition.basicAttackMs/cadence(actor,now,'BASIC'));} }
    }
    talentMitigation?.tick(now,players[0],events);
    captureVisual(now);
  }
  captureVisual(maxMs,true);
  // Hidden action-stream QA checks terminal kills on the final action tick.
  if(actionRng&&!living(enemies).length){events.push({atMs:maxMs,type:'combat_end',detail:'victory'});return{victory:true,durationMs:maxMs,reason:'victory',events,players,enemies};}
  if(actionRng&&!living(players).length){events.push({atMs:maxMs,type:'combat_end',detail:'wipe'});return{victory:false,durationMs:maxMs,reason:'wipe',events,players,enemies};}
  events.push({atMs:maxMs,type:'combat_end',detail:'timeout'}); return {victory:false,durationMs:maxMs,reason:'timeout',events,players,enemies};
}

export function persistentPlayerState(result:CombatResult):Record<string,PersistentActorState>{
  return Object.fromEntries(result.players.map(player=>[player.definition.id,{
    hp:player.hp,
    downed:player.downed,
    cooldownRemainingMs:Object.fromEntries(Object.entries(player.cooldownReadyAt).map(([abilityId,readyAt])=>[abilityId,Math.max(0,readyAt-result.durationMs)])),
    basicAttackRemainingMs:Math.max(0,player.nextBasicAt-result.durationMs),
  }]));
}
