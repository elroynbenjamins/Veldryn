/** Private matched-review projection of the candidate constellation.
 * No live stat-tree version, saved-build mutation, client claims, gem copies,
 * or equipment compilation. Inputs are already compiled QA skill snapshots.
 * Uses the existing simplified tree units (Bps = 1/10000) and reuses the
 * engine's existing choice-channel damage/retaliation lane in review only.
 * The current compact gameplay projection must be reconciled before release.
 */
import type {CombatantDefinition} from '../types';
import type {authorizeChoiceEngineV2} from './choice-progression-engine-authority';
import {SIMPLIFIED_STAT_TAG_V2,simplifiedSpeedProjectionQA} from './simplified-speed-policy';
export type MasteryStaticProfilesDraft=ReturnType<typeof authorizeChoiceEngineV2>;
const channels=['physical','fire','ice','shadow','arcane','nature'] as const;
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));
export function projectMasteryStaticReviewDraft(actor:CombatantDefinition,nodes:Readonly<Record<string,number>>){
 const meta=actor.combatV2;
 if(process.env.NODE_ENV==='production'||!meta||actor.team!=='players'||actor.effectGems?.length||actor.alchemyModifiers)throw Error('mastery_static_review_scope');
 const stat=actor.stats,get=(k:string)=>nodes[k]??0,bps=(k:string)=>get(k)/10000;
 const existing=meta.equipmentEffects??{accuracyPp:0,evasionPp:0,penetrationPp:0,wardPp:0,shieldStrengthPct:0,hexPotencyPct:0};
 // Candidate conversion of the already compiled baseline: treat its haste
 // as nominal Speed when no simplified snapshot was supplied. Preserve
 // ordinary evasion rating and unrelated authored ability coefficients.
 const oldSpeed=meta.simplifiedStatTotalsQA?.speed??clamp(stat.haste,0,1);
 const oldAbilityPower=meta.simplifiedStatTotalsQA?.abilityPower??existing.abilityDamagePct??0;
 const prior=simplifiedSpeedProjectionQA(oldSpeed);
 const speed=clamp(oldSpeed+bps('hasteBps')+bps('evasionBps')+get('evasionFlat')/1400,0,1);
 const abilityPower=clamp(oldAbilityPower+bps('healingPowerBps')+bps('shieldStrengthBps'),0,1);
 const projected=simplifiedSpeedProjectionQA(speed);
 const round=(n:number)=>Math.round(n*1e6)/1e6;
 const alreadySimplified=actor.tags?.includes(SIMPLIFIED_STAT_TAG_V2)&&meta.simplifiedStatTotalsQA!==undefined;
 const baseHaste=alreadySimplified?stat.haste-prior.haste:stat.haste-oldSpeed;
 const evasion=existing.evasionPp-(alreadySimplified?prior.evasionPp:0)+projected.evasionPp;
 const outputDelta=abilityPower-oldAbilityPower;
 const next:CombatantDefinition={...actor,
  tags:[...new Set([...(actor.tags??[]),SIMPLIFIED_STAT_TAG_V2,'combat-v2-core-unified-output-v1'])],
  stats:{...stat,maxHp:Math.max(1,round((stat.maxHp+get('maxHpFlat'))*(1+bps('maxHpBps')))),
   attackPower:Math.max(0,stat.attackPower+get('attackFlat')),
   defense:Math.max(0,round((stat.defense+get('defenseFlat'))*(1+bps('defenseBps')))),
   healingPower:Math.max(0,stat.healingPower+get('healingPowerFlat')),
   critChance:clamp(stat.critChance+bps('critChanceBps'),0,.75),
   critMultiplier:Math.max(1,stat.critMultiplier+bps('critDamageBps')),
   haste:round(baseHaste+projected.haste)},
  combatV2:{...meta,simplifiedStatTotalsQA:{speed,abilityPower},
   equipmentEffects:{...existing,accuracyPp:clamp(existing.accuracyPp+bps('accuracyBps')+get('accuracyFlat')/1400,0,1),
    evasionPp:clamp(evasion,0,1),penetrationPp:clamp(existing.penetrationPp+bps('penetrationBps'),0,1),
    wardPp:clamp(existing.wardPp+bps('wardBps'),0,1),
    abilityDamagePct:clamp((existing.abilityDamagePct??0)+outputDelta,0,1),
    forgeHealingPowerPct:clamp((existing.forgeHealingPowerPct??0)+outputDelta,0,1)}}};
 const outgoing=Object.fromEntries(channels.map(ch=>[ch,clamp(get(ch+'DamageBps'),0,1500)]));
 const resistance=Object.fromEntries(channels.filter(ch=>ch!=='physical').map(ch=>[ch,clamp(get(ch+'ResistanceBps'),0,1200)]));
 const profile={outgoing,resistance,damageReductionBps:Math.max(0,get('damageReductionBps')),
  retaliationBps:clamp(get('retaliationBps'),0,1200),ordinaryIds:['BASIC',...actor.abilities.map(a=>a.id)]};
 return {actor:next,profile};
}
