/** Review-only ordinary monster reward policy. Uses authored drop and XP
 * values, the existing permanent modifiers and captured weather. A trusted
 * encounter compiler supplies the exact enemy digest; no reward for an
 * arbitrary actor with the same name. Freeze completion-time XP and event
 * rewards with the reservation; consume reviewed XP supply charges at credit. */
import {MONSTERS} from '../../apps/mobile/src/content/monsters';
import {itemDef} from '../../apps/mobile/src/content/items';
import {characterCombatXpScale} from '../../apps/mobile/src/core/combat-progression-pacing';
import {characterPermanentMultipliers} from '../../apps/mobile/src/core/permanent-boosts';
import {captureActivityEnvironment,environmentEffectForActivity} from '../../apps/mobile/src/core/world-weather';
import {monsterMasteryCombatBonuses,recordMonsterMastery} from '../../apps/mobile/src/core/monster-mastery';
import {eventCandyWindow,timedEventRewards,applyEventDrops,applyEventDiscoveries} from '../../apps/mobile/src/core/live-events';
import {seasonalActionXpFactor,candyXpAtCompletion} from '../../apps/mobile/src/core/seasonal-action-xp';
import {activeDailySupplyBoosts,previewDailySupplyTimedReward,commitDailySupplyTimedBoost,migrateLegacyDailySupplies} from '../../apps/mobile/src/core/daily-supplies';
import {random01} from '../../apps/mobile/src/core/rng';
import type {GameState,ItemStack,RewardBundle} from '../../apps/mobile/src/core/types';
import type {CombatantDefinition} from '../src/server/combat/types';
import type {ChoiceEnemySource} from '../src/server/combat/v2/choice-progression-engine-authority';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
import type {RewardPolicy} from './choice-loadout-encounter-ledger';
import type {FrozenChoiceRewardQuoteV2} from './choice-loadout-reward-commit';
const fail=(s:string):never=>{throw Error('choice_catalog_reward_'+s);};
export const CATALOG_CHOICE_REWARD_POLICY_V2='ordinary_monster_catalog_review_v1';
export type CatalogChoiceEvidenceV2={monsterId:string;catalogDigest:string;reservedAtMs:number;
 rawCharacterXp:number;rawClassXp:number;rawGold:number;materialBonus:number;
 completedAtMs:number;durationMs:number;supplyXpBase:number;combatSupplyDigest:string|null;
 eventDrops:NonNullable<RewardBundle['eventDrops']>;eventDiscoveries:NonNullable<RewardBundle['eventDiscoveries']>};
const bounded=(x:unknown,max:number):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max;
// Only XP supplies are supported here. Other types remain unchanged. A
// replacement or consumption of the pinned XP charge requires reconciliation,
// never credit the old charge and spend the replacement.
const supplyDigest=(state:GameState)=>{
 const canonical=migrateLegacyDailySupplies(state),track=canonical.account.dailySupplies;
 const active=activeDailySupplyBoosts(canonical).combat_xp;
 return active?digest({active,queued:track?.queued?.combat_xp??[]}):null;
};
export function validateCatalogChoiceEvidenceV2(q:FrozenChoiceRewardQuoteV2){
 const c=q.catalog,m=MONSTERS.find(x=>x.id===c?.monsterId&&!x.boss);
 if(!c||!m||q.policyId!==CATALOG_CHOICE_REWARD_POLICY_V2||!Number.isSafeInteger(c.reservedAtMs)||c.reservedAtMs<0||c.catalogDigest!==digest(m)||
 !bounded(c.rawCharacterXp,1e6)||!bounded(c.rawClassXp,1e6)||!bounded(c.rawGold,1e6)||!bounded(c.materialBonus,1)||
 !Number.isSafeInteger(c.durationMs)||!bounded(c.durationMs,180000)||c.completedAtMs!==c.reservedAtMs+c.durationMs||
 !bounded(c.supplyXpBase,1e6)||(c.combatSupplyDigest!==null&&!/^[a-f0-9]{64}$/.test(c.combatSupplyDigest))||
 !Array.isArray(c.eventDrops)||c.eventDrops.length>4||!Array.isArray(c.eventDiscoveries)||c.eventDiscoveries.length>32||
 c.eventDrops.some(x=>x.source!=='combat'||x.units!==1||x.recordedAtMs!==c.completedAtMs||!Number.isSafeInteger(x.quantity)||!bounded(x.quantity,10000))||
 c.eventDiscoveries.some(x=>!Number.isSafeInteger(x.quantity)||!bounded(x.quantity,1000)||x.quantity===0)||
 q.characterXp!==Math.floor(c.rawCharacterXp)||q.classXp!==Math.floor(c.rawClassXp)||q.gold!==Math.floor(c.rawGold)||
 q.items.some(x=>!m.drops.some(d=>d.itemId===x.itemId&&x.quantity>=d.min&&x.quantity<=d.max)))return fail('evidence');
 return c;
}
function hasBlueprint(state:GameState,itemId:string){
 const key=itemDef(itemId).knowledgeUnlockId;if(!key)return false;
 return (state.account.unlockedKnowledgeIds??[]).includes(key)||
 [state.inventory.stacks,state.bank.stacks,state.overflow.stacks,...(state.otherCharacters??[]).flatMap(row=>[row.inventory.stacks,row.overflow.stacks])].some(stacks=>stacks.some(s=>s.itemId===itemId&&s.quantity>0));
}
/** The selected monster and matching enemy definition must be pinned by the
 * server catalog adapter. This factory is private; it is not an HTTP API. */
export function createCatalogChoiceRewardPolicyV2(monsterId:string,enemy:CombatantDefinition,enemySource:ChoiceEnemySource):RewardPolicy{
 const m=MONSTERS.find(x=>x.id===monsterId&&!x.boss);if(!m)return fail('monster');
 if(enemy.id!==monsterId||enemySource.actorId!==monsterId||enemy.team!=='enemies'||enemySource.kitId!==monsterId)return fail('enemy_identity');
 const enemyDigest=digest(enemy),sourceDigest=digest(enemySource);
 return {policyId:CATALOG_CHOICE_REWARD_POLICY_V2,approvedReview:true,quote:(choice,input,sources,game,nowMs,durationMs=0)=>{
  if(input.enemies.length!==1||sources.length!==1||digest(input.enemies[0])!==enemyDigest||digest(sources[0])!==sourceDigest)return fail('enemy_mismatch');
  const state=game.state as GameState,c=state.character;
  if(!c||c.id!==choice.characterId||!state.unlockedMonsterIds.includes(monsterId)||m.unlockLevel>c.level)return fail('monster_locked');
  const env=captureActivityEnvironment(monsterId,nowMs);
  const effect=environmentEffectForActivity({kind:'combat',targetId:monsterId,startedAtMs:nowMs,lastClaimAtMs:nowMs,environment:env}).effect;
  if(!Number.isSafeInteger(durationMs)||!bounded(durationMs,180000))return fail('duration');
  const completedAtMs=nowMs+durationMs;
  // Dungeon candy uses a real-time expiry. Account event candy is evaluated
  // at completion (including the existing inclusive expiry boundary).
  const multipliers=characterPermanentMultipliers(state,completedAtMs);
  const candy=candyXpAtCompletion(eventCandyWindow(state,'combat'),completedAtMs);
  const baseCharacterXp=m.xp*characterCombatXpScale(m.level,false)*effect.xpMultiplier*multipliers.characterXpMultiplier;
  const rawCharacterXp=baseCharacterXp*seasonalActionXpFactor(state,completedAtMs,'combat',candy);
  const supplyXpBase=baseCharacterXp*seasonalActionXpFactor(state,completedAtMs,'combat',1);
  const rawClassXp=m.xp*effect.xpMultiplier*multipliers.skillXpMultiplier*candy;
  const event=timedEventRewards(state,'combat',[completedAtMs],m.level);
  const rawGold=m.gold*effect.goldMultiplier*multipliers.goldMultiplier;
  const materialBonus=monsterMasteryCombatBonuses(state,m.id).materialBonus;
  const items:ItemStack[]=[];
  for(const drop of m.drops){
   const def=itemDef(drop.itemId);
   if(def.knowledgeUnlockId&&hasBlueprint(state,drop.itemId))continue;
   const seed=input.seed+':'+choice.reservationId+':'+m.id+':'+drop.itemId;
   if(random01(seed,0)>=Math.min(1,drop.chance*effect.dropChanceMultiplier*multipliers.dropChanceMultiplier))continue;
   if(!['material','food','gem','quest'].includes(def.type))return fail('unsupported_drop');
   const quantity=def.knowledgeUnlockId?1:drop.min+Math.floor(random01(seed,50000)*(drop.max-drop.min+1));
   items.push({itemId:drop.itemId,quantity});
  }
  return {policyId:CATALOG_CHOICE_REWARD_POLICY_V2,characterXp:Math.floor(rawCharacterXp),classXp:Math.floor(rawClassXp),gold:Math.floor(rawGold),items,
   catalog:{monsterId:m.id,catalogDigest:digest(m),reservedAtMs:nowMs,rawCharacterXp,rawClassXp,rawGold,materialBonus,completedAtMs,durationMs,supplyXpBase,combatSupplyDigest:supplyDigest(state),eventDrops:event.eventDrops??[],eventDiscoveries:event.eventDiscoveries??[]}};
 }};
}
/** Rebase fractional earned rewards onto the CURRENT save under the settlement
 * lock. This prevents lost fractions and duplicate blueprints when a player
 * made other progress after reservation. No reroll or new reward calculation. */
export function applyCatalogChoiceRewardV2(state:GameState,quote:FrozenChoiceRewardQuoteV2){
 const c=validateCatalogChoiceEvidenceV2(quote),remainders={...(state.rewardRemainders??{})},materials={...(state.account.masteryMaterialRemainders??{})};
 const take=(raw:number,key:string,store:Record<string,number>)=>{
  const prior=store[key]??0;if(!bounded(prior,0.999999999999))return fail('remainder');
  const total=raw+prior,whole=Math.floor(total+1e-9);store[key]=Math.max(0,Math.min(.999999999,total-whole));return whole;
 };
 let characterXp=take(c.rawCharacterXp,'combat:base-xp-fraction',remainders);const gold=take(c.rawGold,'combat:base-gold-fraction',remainders);
 const items=quote.items.flatMap(x=>{
  const def=itemDef(x.itemId);
  if(def.knowledgeUnlockId)return hasBlueprint(state,x.itemId)?[]:[{...x,quantity:1}];
  const extra=def.type==='material'?take(x.quantity*c.materialBonus,x.itemId,materials):0;
  return [{...x,quantity:x.quantity+extra}];
 });
 let next=recordMonsterMastery({...state,rewardRemainders:remainders,account:{...state.account,masteryMaterialRemainders:materials}},c.monsterId,1);
 let supplyConsumedSeconds=0;
 if(c.combatSupplyDigest!==null&&c.durationMs>0){
  if(supplyDigest(state)!==c.combatSupplyDigest)return fail('supply_changed');
  // Do not accidentally spend an unbound Combat Speed charge. The shared
  // engine must integrate speed timing before that charge can be consumed.
  const canonical=migrateLegacyDailySupplies(next),track=canonical.account.dailySupplies!;
  const preview=previewDailySupplyTimedReward(canonical,{xp:characterXp,supplyXpBase:c.supplyXpBase,gold,items,kills:1,elapsedSeconds:c.durationMs/1000,qualifyingActivitySeconds:c.durationMs/1000},'combat');
  const update=preview.updates?.combat_xp;
  if(update){
   supplyConsumedSeconds=update.consumedSeconds;
   next=commitDailySupplyTimedBoost(canonical,{consumedSeconds:update.consumedSeconds,nextRemainders:update.nextRemainders,updates:{combat_xp:update}});
   characterXp=preview.reward.xp;
  }else next={...canonical,account:{...canonical.account,dailySupplies:track}};
 }
 next=applyEventDiscoveries(applyEventDrops(next,c.eventDrops),c.eventDiscoveries);
 return {state:next,characterXp,gold,classXp:c.rawClassXp,items,eventDrops:c.eventDrops,eventDiscoveries:c.eventDiscoveries,supplyConsumedSeconds};
}
