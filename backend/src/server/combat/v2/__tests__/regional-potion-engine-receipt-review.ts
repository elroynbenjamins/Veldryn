/** Private actual-engine terminal issuer. No gameplay route or persisted writer. */
import type {CombatInput,CombatResult} from '../../types';
import {simulateCombatWithServerAuthoritiesV2} from '../../engine-v2-review';
import {prepareChoiceEncounterV2,type ChoicePlayerSource,type ChoiceEnemySource} from '../choice-progression-engine-authority';
import {enemyV2SnapshotDigest as digest,issueEnemyV2EngineAuthority} from '../enemy-engine-authority';
import {ENEMY_V2_RULESET} from '../../enemy-v2-prototype';
import {SOLO_POTION_REVIEW_CAP,SOLO_POTION_REVIEW_EVENT,type SoloPotionReviewV2} from '../solo-potion-review';
import {healingPotionFraction,type HealingPotionId} from '../../../../shared/healing-potion-catalog';
import {completionEventDigestReviewV2} from './regional-completion-engine-receipt-review';
import {completionReviewProfile,completionQuestBindingValid,LAUNCH_COMPLETION_RULESET} from './regional-completion-launch-policy';
type Stock=Readonly<{itemId:HealingPotionId;quantity:number;thresholdPct:number}>;
export type PotionEngineReservation=Readonly<{
 accountId:string;characterId:string;actorId:string;attemptId:string;receiptId:string;
 bossId:'BOSS_002'|'BOSS_003';revision:number;startedAtMs:number;
 ruleset:typeof LAUNCH_COMPLETION_RULESET;prerequisiteQuestId:string;prerequisiteReceiptId:string;
 sourceDigest:string;inputDigest:string;effectDigest:string;stock:Stock;
}>;
const marker='private_review_consumed_one_equipped_potion';
const validId=(x:string)=>typeof x==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(x);
export function countPotionEventsReviewV2(result:CombatResult,actorId:string,stock:Stock){
 let used=0;
 for(const e of result.events){
  if(!e.abilityId?.startsWith(SOLO_POTION_REVIEW_EVENT)&&e.detail!==marker)continue;
  if(e.type!=='heal'||e.actorId!==actorId||e.targetId!==actorId||
   e.abilityId!==SOLO_POTION_REVIEW_EVENT+stock.itemId||e.detail!==marker||
   !Number.isFinite(e.amount)||e.amount!<=0||!Number.isFinite(e.atMs)||e.atMs<0||e.atMs>result.durationMs)
   throw Error('potion_engine_event_mismatch');
  if(++used>stock.quantity)throw Error('potion_engine_overuse');
 }
 return used;
}
export function replayPotionTerminalReviewV2(r:PotionEngineReservation,input:CombatInput,
 player:ChoicePlayerSource,enemy:ChoiceEnemySource,verify:(r:PotionEngineReservation)=>boolean){
 const frozen=Object.freeze({...r,stock:Object.freeze({...r.stock})});
 const fingerprint=digest(frozen);
 const actor=input.players[0],boss=input.enemies[0],p=completionReviewProfile(frozen.bossId,LAUNCH_COMPLETION_RULESET);
 const stock=frozen.stock;
 if(!p||!['BOSS_002','BOSS_003'].includes(frozen.bossId)||frozen.ruleset!==LAUNCH_COMPLETION_RULESET||
  ![frozen.accountId,frozen.characterId,frozen.actorId,frozen.attemptId,frozen.receiptId].every(validId)||
  !Number.isSafeInteger(frozen.revision)||frozen.revision<1||!Number.isSafeInteger(frozen.startedAtMs)||frozen.startedAtMs<1||
  !completionQuestBindingValid(p.requiredQuest,frozen.prerequisiteQuestId,frozen.prerequisiteReceiptId)||
  input.players.length!==1||input.enemies.length!==1||!actor||!boss||actor.id!==frozen.actorId||
  !Number.isSafeInteger(actor.level)||actor.level<p.level||actor.level>p.cap||boss.id!==frozen.bossId||boss.level!==p.level||boss.boss!==true||
  !actor.id.startsWith('QA_PLAYER_')||!input.seed.startsWith('choice-matrix-')||input.initialPlayerState!==undefined||input.enemyDamageProfile!==undefined||actor.alchemyModifiers!==undefined||
  player.accountId!==frozen.accountId||player.characterId!==frozen.characterId||player.actorId!==actor.id||player.revision!==frozen.revision||
  enemy.actorId!==boss.id||enemy.revision!==frozen.revision||
  healingPotionFraction(stock.itemId)===undefined||!Number.isSafeInteger(stock.quantity)||stock.quantity<0||stock.quantity>SOLO_POTION_REVIEW_CAP||
  !Number.isSafeInteger(stock.thresholdPct)||stock.thresholdPct<10||stock.thresholdPct>90||
  [...actor.abilities,...boss.abilities,...(actor.phases??[]),...(boss.phases??[])].some(a=>a.id.startsWith(SOLO_POTION_REVIEW_EVENT))||
  digest({input,player,enemy})!==frozen.sourceDigest)throw Error('potion_engine_reservation_mismatch');
 if(verify(frozen)!==true||digest(r)!==fingerprint||digest({input,player,enemy})!==frozen.sourceDigest)
  throw Error('potion_engine_reservation_unverified');
 const compiled=prepareChoiceEncounterV2(input,[player],[enemy],(_original,_players,_enemies,compiledDigest,_gear,effectDigest)=>
  compiledDigest===frozen.inputDigest&&effectDigest===frozen.effectDigest&&digest({input,player,enemy})===frozen.sourceDigest);
 const authority=issueEnemyV2EngineAuthority({source:'server-persisted-v2',version:2,ruleset:ENEMY_V2_RULESET,mode:'solo',
  encounterId:frozen.attemptId,revision:frozen.revision,seed:compiled.input.seed,playerIds:[actor.id],enemyIds:[boss.id],bossIds:[boss.id]},compiled.input,
  (_scope,inputDigest)=>inputDigest===frozen.inputDigest);
 const config:SoloPotionReviewV2|undefined=stock.quantity?stock:undefined;
 const result=simulateCombatWithServerAuthoritiesV2(compiled.input,{enemy:authority,choice:compiled.authority,soloPotionReview:config});
 const playerEnd=result.players[0],enemyEnd=result.enemies[0],completedAtMs=frozen.startedAtMs+result.durationMs;
 if(result.players.length!==1||result.enemies.length!==1||playerEnd.definition.id!==actor.id||enemyEnd.definition.id!==boss.id||
  !Number.isSafeInteger(completedAtMs)||!Number.isFinite(playerEnd.hp)||!Number.isFinite(enemyEnd.hp)||
  (result.reason==='victory')!==result.victory||
  (result.reason==='victory'&&(enemyEnd.hp!==0||playerEnd.hp<=0||!playerEnd.alive||playerEnd.downed))||
  (result.reason==='wipe'&&(playerEnd.hp>0||enemyEnd.hp<=0||playerEnd.alive))||
  (result.reason==='timeout'&&(playerEnd.hp<=0||enemyEnd.hp<=0||!playerEnd.alive||!enemyEnd.alive))||
  digest(compiled.input)!==frozen.inputDigest||digest(r)!==fingerprint)throw Error('potion_engine_terminal_mismatch');
 const used=countPotionEventsReviewV2(result,actor.id,stock),eventDigest=completionEventDigestReviewV2(result);
 return Object.freeze({
  terminal:Object.freeze({accountId:frozen.accountId,characterId:frozen.characterId,receiptId:frozen.receiptId,bossId:frozen.bossId,
   levelAtStart:actor.level,inputDigest:frozen.inputDigest,eventDigest,kind:'regional_completion' as const,ruleset:frozen.ruleset,
   prerequisiteQuestId:frozen.prerequisiteQuestId,prerequisiteReceiptId:frozen.prerequisiteReceiptId,reason:result.reason,victory:result.victory,
   enemyHp:Math.max(0,enemyEnd.hp),playerHp:Math.max(0,playerEnd.hp),completedAtMs}),
  usage:Object.freeze({attemptId:frozen.attemptId,receiptId:frozen.receiptId,eventDigest,itemId:stock.itemId,used}),
  reservationDigest:fingerprint,releaseEnabled:false as const,
 });
}
