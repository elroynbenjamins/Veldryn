/** Explicit private solo-story balance probe, not an inventory or gameplay authority.
 * Use the owner-selected 2.0 story boss cap (3) and shared authored potion fractions.
 * Each run has its own equipped stock. No revival, free heals or class modifiers.
 */
import {healingPotionFraction,type HealingPotionId} from '../../../shared/healing-potion-catalog';
import type {CombatInput,CombatantState,CombatEvent} from '../types';
export type SoloPotionReviewV2=Readonly<{itemId:HealingPotionId;quantity:number;thresholdPct:number}>;
export const SOLO_POTION_REVIEW_CAP=3;
export const SOLO_POTION_REVIEW_EVENT='QA_STORY_HEALING_POTION:';
export function soloPotionReviewPlanV2(input:CombatInput,config:SoloPotionReviewV2|undefined,choiceAuthorized:boolean){
 if(config===undefined)return undefined;
 const actor=input.players[0],boss=input.enemies[0];
 if(!choiceAuthorized||input.players.length!==1||input.enemies.length!==1||
    !actor.id.startsWith('QA_PLAYER_')||!input.seed.startsWith('choice-matrix-')||
    !boss.boss||!['BOSS_002','BOSS_003'].includes(boss.id)||
    !actor.combatV2||input.initialPlayerState!==undefined||actor.alchemyModifiers!==undefined)
  throw Error('solo_potion_review_scope');
 const {itemId,quantity,thresholdPct}=config;
 const fraction=healingPotionFraction(itemId);
 if(fraction===undefined||!Number.isSafeInteger(quantity)||quantity<1||quantity>SOLO_POTION_REVIEW_CAP||
    !Number.isSafeInteger(thresholdPct)||thresholdPct<10||thresholdPct>90)
  throw Error('solo_potion_review_invalid_stock');
 let remaining=quantity;
 return {afterIncomingHit(now:number,source:CombatantState,target:CombatantState,hpDamage:number,events:CombatEvent[]){
  if(remaining<=0||source.definition.id!==boss.id||target.definition.id!==actor.id||
     !target.alive||target.downed||target.hp<=0||hpDamage<=0||
     target.hp/target.definition.stats.maxHp>thresholdPct/100)return;
  const amount=Math.min(target.definition.stats.maxHp-target.hp,Math.ceil(target.definition.stats.maxHp*fraction));
  if(amount<=0)return;
  target.hp+=amount;remaining--;
  events.push({atMs:now,type:'heal',actorId:actor.id,targetId:actor.id,abilityId:SOLO_POTION_REVIEW_EVENT+itemId,
    amount:Number(amount.toFixed(2)),detail:'private_review_consumed_one_equipped_potion'});
 }};
}
